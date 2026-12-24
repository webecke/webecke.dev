/**
 * The webecke.dev user token: a short-lived JWT, signed by the account service
 * with Ed25519 and scoped to one app (`aud` = the app's slug).
 *
 * Apps and the gate only *verify* (with the public keys from the account
 * service's JWKS). Only the account service holds a private key and signs.
 */
import {
  SignJWT,
  createLocalJWKSet,
  errors,
  exportJWK,
  generateKeyPair,
  importJWK,
  jwtVerify,
  type JWK,
  type JWTPayload,
  type JWTVerifyGetKey,
} from 'jose';
import type { Role, WebeckeUser } from './types';

export const TOKEN_ALG = 'Ed25519';
/** JWT `typ` header, so no other kind of JWT the account key signs can pass as a user token. */
export const TOKEN_TYP = 'webecke-user+jwt';
/**
 * How long an app's pass lasts. The gate re-checks it with Account much sooner (see
 * TOKEN_RECHECK_SECONDS); this is how long apps keep working if Account is down.
 */
export const TOKEN_TTL_SECONDS = 30 * 60;
/**
 * How old a pass gets before the gate asks Account whether the sign-in behind it is
 * still on and the person still has access, and swaps in a fresh one. Signing out,
 * group changes and removals reach apps within about this long.
 */
export const TOKEN_RECHECK_SECONDS = 60;
/** JWT `typ` of a renewal, so it can never pass as a user token, nor a user token as it. */
export const RENEWAL_TYP = 'webecke-renewal+jwt';
/** How long after its last renewal an app's pass can still be renewed without a trip through Account. */
export const RENEWAL_TTL_SECONDS = 7 * 24 * 60 * 60;
export const CLOCK_TOLERANCE_SECONDS = 60;
export const JWKS_PATH = '/.well-known/jwks.json';

export type KeySource = JWTVerifyGetKey;

export type VerifyResult =
  | {
      ok: true;
      user: WebeckeUser;
      expiresAt: number;
      /** When Account issued it, seconds since the epoch. */
      issuedAt: number;
      /** The webecke.dev sign-in (Account session) it came from; null on old passes. */
      sessionId: string | null;
    }
  | { ok: false; reason: string };

export interface VerifyOptions {
  /** The account service's origin, e.g. "https://account.webecke.dev". */
  issuer: string;
  /** The app's slug. */
  audience: string;
  keys: KeySource;
  /** For tests. */
  now?: Date;
}

/** Strip a trailing slash so "https://account.webecke.dev/" and "…dev" match. */
export function normalizeIssuer(issuer: string): string {
  return issuer.replace(/\/+$/, '');
}

/** How long fetched keys are trusted before refetching. */
export const JWKS_MAX_AGE_MS = 60 * 60 * 1000;
/** With keys cached, an unknown key id refetches at most this often. */
export const JWKS_REFETCH_COOLDOWN_MS = 30_000;
/** After a failed fetch, wait this long before trying again. */
export const JWKS_FAILURE_BACKOFF_MS = 5_000;
const JWKS_TIMEOUT_MS = 5_000;

/**
 * Check that an issuer is an origin we'll fetch keys from: https, no path.
 * Plain http is allowed only for localhost (local testing).
 */
export function checkIssuer(issuer: string): string {
  const iss = normalizeIssuer(issuer);
  let url: URL;
  try {
    url = new URL(iss);
  } catch {
    throw new Error(`account URL ${JSON.stringify(issuer)} is not a valid URL`);
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new Error(`account URL ${JSON.stringify(issuer)} must use https`);
  }
  if (url.origin !== iss) throw new Error(`account URL ${JSON.stringify(issuer)} must be just an origin, like https://account.webecke.dev`);
  return iss;
}

/** If the account service is down, keep using old keys for up to this long. */
export const JWKS_STALE_LIMIT_MS = 24 * 60 * 60 * 1000;
const WAIT_POLL_MS = 10;
/** A fetch counts as running for at most this long, even if it never settles. */
const FETCH_LEASE_MS = JWKS_TIMEOUT_MS + 1_000;

/** The account service's keys couldn't be loaded. */
export class JwksUnavailable extends errors.JOSEError {
  static code = 'ERR_JWKS_UNAVAILABLE';
  code = 'ERR_JWKS_UNAVAILABLE';
}

interface KeyCache {
  keys: KeySource | null;
  fetchedAt: number;
  lastAttemptAt: number;
  lastFailedAt: number;
  /**
   * The fetch currently running, as a time-limited lease. Workers can't share an
   * in-flight promise between requests, but plain values are fine: other requests
   * see the lease and wait or use stale keys instead of starting their own fetch.
   * It's a lease (not a counter) because a cancelled request may never settle its
   * fetch; the lease simply expires.
   */
  leaseId: number;
  leaseSince: number;
  nextLeaseId: number;
}

export interface RemoteKeysOptions {
  /** Clock, for tests. */
  now?: () => number;
  /** Keep the JWKS fetch alive after the response is sent (pass ctx.waitUntil). */
  waitUntil?: (promise: Promise<unknown>) => void;
  /**
   * How to fetch the JWKS URL. Defaults to the global fetch; the gate passes its
   * service binding to the account service instead.
   */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}

const keyCaches = new Map<string, KeyCache>();

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function fetchJwks(url: string, fetcher: RemoteKeysOptions['fetch'] = (u, i) => fetch(u, i)): Promise<KeySource> {
  const res = await fetcher(url, {
    redirect: 'manual',
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(JWKS_TIMEOUT_MS),
  });
  if (res.status !== 200) throw new Error(`JWKS fetch returned ${res.status}`);
  const body = (await res.json()) as { keys?: unknown };
  if (!Array.isArray(body.keys)) throw new Error('JWKS has no keys');
  return createLocalJWKSet({ keys: body.keys as JWK[] });
}

/**
 * The account service's public keys, fetched from its JWKS and cached per isolate:
 * - keys are refetched after an hour;
 * - while one fetch is running, other requests wait for it (or use the old keys)
 *   instead of starting their own;
 * - with keys cached, an unknown key id refetches at most every 30 s;
 * - after a failed fetch, requests don't retry for 5 s;
 * - if refetching fails, the old keys keep working for up to 24 h.
 * A flood of forged tokens therefore can't turn into a flood of fetches, and an
 * account-service outage doesn't lock out people with valid tokens.
 */
export function remoteKeys(issuer: string, options: RemoteKeysOptions = {}): KeySource {
  const iss = checkIssuer(issuer);
  const url = `${iss}${JWKS_PATH}`;
  const nowFn = options.now ?? Date.now;
  let cache = keyCaches.get(iss);
  if (!cache) {
    cache = { keys: null, fetchedAt: 0, lastAttemptAt: 0, lastFailedAt: 0, leaseId: 0, leaseSince: 0, nextLeaseId: 1 };
    keyCaches.set(iss, cache);
  }
  const c = cache;

  const fetchRunning = (now: number) => c.leaseId !== 0 && now - c.leaseSince < FETCH_LEASE_MS;

  // Runs synchronously up to the fetch, so lastAttemptAt and the lease are set
  // before any other request can look at them.
  const load = (): Promise<KeySource> => {
    const id = c.nextLeaseId++;
    c.leaseId = id;
    c.leaseSince = c.lastAttemptAt = nowFn();
    const done = (async () => {
      try {
        const keys = await fetchJwks(url, options.fetch);
        c.keys = keys;
        c.fetchedAt = nowFn();
        return keys;
      } catch (err) {
        c.lastFailedAt = nowFn();
        throw new JwksUnavailable(`could not load JWKS: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        if (c.leaseId === id) c.leaseId = 0; // a late finisher doesn't clear a newer lease
      }
    })();
    options.waitUntil?.(done.catch(() => {}));
    return done;
  };

  /** Wait for another request's fetch to finish; returns fresh keys or null. */
  const waitForLoad = async (): Promise<KeySource | null> => {
    const realDeadline = Date.now() + FETCH_LEASE_MS;
    while (fetchRunning(nowFn()) && Date.now() < realDeadline) await sleep(WAIT_POLL_MS);
    return c.keys && nowFn() - c.fetchedAt < JWKS_MAX_AGE_MS ? c.keys : null;
  };

  const backingOff = (now: number) => now - c.lastFailedAt < JWKS_FAILURE_BACKOFF_MS;

  return async (header, token) => {
    const now = nowFn();
    const age = now - c.fetchedAt;

    if (!c.keys || age >= JWKS_MAX_AGE_MS) {
      const stale = c.keys && age < JWKS_STALE_LIMIT_MS ? c.keys : null;
      if (stale && (fetchRunning(now) || backingOff(now))) return stale(header, token);
      if (!stale && fetchRunning(now)) {
        const keys = await waitForLoad();
        if (keys) return keys(header, token);
        throw new JwksUnavailable('JWKS unavailable');
      }
      if (!stale && backingOff(now)) throw new JwksUnavailable('JWKS unavailable (backing off)');
      if (stale) {
        if (options.waitUntil) {
          // Refresh in the background (load() hands it to waitUntil) and answer from
          // the old keys now, so a slow account service never delays anyone.
          load().catch(() => {});
          return stale(header, token);
        }
        // Without waitUntil a background fetch would be cancelled with the
        // response, so refresh in the foreground and fall back to the old keys.
        try {
          return (await load())(header, token);
        } catch {
          return stale(header, token);
        }
      }
      return (await load())(header, token);
    }

    try {
      return await c.keys(header, token);
    } catch (err) {
      const unknownKid = err instanceof errors.JWKSNoMatchingKey;
      const mayRefetch = now - c.lastAttemptAt >= JWKS_REFETCH_COOLDOWN_MS && !fetchRunning(now) && !backingOff(now);
      if (!unknownKid || !mayRefetch) throw err;
      return (await load())(header, token);
    }
  };
}

/** Keys from a JWKS you already have (tests, or keys bundled at deploy). */
export function localKeys(jwks: { keys: JWK[] }): KeySource {
  return createLocalJWKSet(jwks);
}

/** For tests: forget cached remote key sets. */
export function resetKeyCache(): void {
  keyCaches.clear();
}

const isString = (v: unknown): v is string => typeof v === 'string';
const ROLES: readonly Role[] = ['member', 'admin'];

/** Turn verified claims into a WebeckeUser, or null if any claim is missing or the wrong shape. */
export function claimsToUser(payload: JWTPayload): WebeckeUser | null {
  const { sub, email, name, picture, groups, role } = payload as Record<string, unknown>;
  if (!isString(sub) || sub === '') return null;
  if (!isString(email) || email === '') return null;
  if (!isString(name)) return null;
  if (picture !== undefined && picture !== null && !isString(picture)) return null;
  if (!Array.isArray(groups) || !groups.every(isString)) return null;
  if (!isString(role) || !ROLES.includes(role as Role)) return null;
  return {
    id: sub,
    email,
    name,
    picture: picture ?? null,
    groups: [...groups],
    role: role as Role,
  };
}

/** Verify a user token for one app. Never throws. */
export async function verifyUserToken(token: string | null | undefined, opts: VerifyOptions): Promise<VerifyResult> {
  if (!token) return { ok: false, reason: 'missing token' };
  try {
    const { payload } = await jwtVerify(token, opts.keys, {
      issuer: normalizeIssuer(opts.issuer),
      audience: opts.audience,
      algorithms: [TOKEN_ALG],
      typ: TOKEN_TYP,
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      currentDate: opts.now,
      requiredClaims: ['exp', 'iat', 'sub'],
      maxTokenAge: TOKEN_TTL_SECONDS + CLOCK_TOLERANCE_SECONDS,
    });
    const user = claimsToUser(payload);
    if (!user) return { ok: false, reason: 'bad claims' };
    const sid = (payload as Record<string, unknown>).sid;
    const sessionId = isString(sid) && sid !== '' && sid.length <= 128 ? sid : null;
    return { ok: true, user, expiresAt: payload.exp!, issuedAt: payload.iat!, sessionId };
  } catch (err) {
    if (err instanceof errors.JOSEError) return { ok: false, reason: err.code };
    return { ok: false, reason: 'invalid token' };
  }
}

export interface SignOptions {
  issuer: string;
  audience: string;
  /** Private Ed25519 JWK, with a `kid`. */
  privateKey: JWK;
  ttlSeconds?: number;
  now?: Date;
  /** The Account session this pass comes from (the `sid` claim), so the gate can re-check it. */
  sessionId?: string;
}

/** Sign a user token. Only the account service (and tests) should ever call this. */
export async function signUserToken(user: WebeckeUser, opts: SignOptions): Promise<string> {
  if (!opts.privateKey.kid) throw new Error('signing key needs a kid');
  if (!opts.privateKey.d) throw new Error('signing key must be a private key');
  const key = await importJWK(opts.privateKey, TOKEN_ALG);
  const now = Math.floor((opts.now ?? new Date()).getTime() / 1000);
  const ttl = Math.min(opts.ttlSeconds ?? TOKEN_TTL_SECONDS, TOKEN_TTL_SECONDS);
  return new SignJWT({
    email: user.email,
    name: user.name,
    picture: user.picture,
    groups: user.groups,
    role: user.role,
    ...(opts.sessionId ? { sid: opts.sessionId } : {}),
  })
    .setProtectedHeader({ alg: TOKEN_ALG, kid: opts.privateKey.kid, typ: TOKEN_TYP })
    .setIssuer(normalizeIssuer(opts.issuer))
    .setAudience(opts.audience)
    .setSubject(user.id)
    .setIssuedAt(now)
    .setExpirationTime(now + ttl)
    .sign(key);
}

/** What a renewal names: a person, and the Account sign-in it came from. */
export interface Renewal {
  userId: string;
  sessionId: string;
}

/**
 * Sign a renewal: what the gate shows Account to get a fresh pass for one app. It's kept
 * apart from the pass because apps see the pass: one that leaks from an app can't be
 * renewed. It grants nothing alone; Account still checks the sign-in and access each time.
 * Only the account service (and tests) should ever call this.
 */
export async function signRenewal(renewal: Renewal, opts: Omit<SignOptions, 'ttlSeconds' | 'sessionId'>): Promise<string> {
  if (!opts.privateKey.kid) throw new Error('signing key needs a kid');
  if (!opts.privateKey.d) throw new Error('signing key must be a private key');
  const key = await importJWK(opts.privateKey, TOKEN_ALG);
  const now = Math.floor((opts.now ?? new Date()).getTime() / 1000);
  return new SignJWT({ sid: renewal.sessionId })
    .setProtectedHeader({ alg: TOKEN_ALG, kid: opts.privateKey.kid, typ: RENEWAL_TYP })
    .setIssuer(normalizeIssuer(opts.issuer))
    .setAudience(opts.audience)
    .setSubject(renewal.userId)
    .setIssuedAt(now)
    .setExpirationTime(now + RENEWAL_TTL_SECONDS)
    .sign(key);
}

/** Check a renewal for one app (the account service only). Null if it's no good. Never throws. */
export async function verifyRenewal(token: string, opts: VerifyOptions): Promise<Renewal | null> {
  try {
    const { payload } = await jwtVerify(token, opts.keys, {
      issuer: normalizeIssuer(opts.issuer),
      audience: opts.audience,
      algorithms: [TOKEN_ALG],
      typ: RENEWAL_TYP,
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      currentDate: opts.now,
      requiredClaims: ['exp', 'iat', 'sub'],
      maxTokenAge: RENEWAL_TTL_SECONDS + CLOCK_TOLERANCE_SECONDS,
    });
    const { sub, sid } = payload as Record<string, unknown>;
    if (!isString(sub) || sub === '' || !isString(sid) || sid === '') return null;
    return { userId: sub, sessionId: sid };
  } catch {
    return null;
  }
}

/** Make a new signing key pair (for account-service setup and tests). */
export async function generateSigningKey(kid: string = crypto.randomUUID()): Promise<{ privateJwk: JWK; publicJwk: JWK }> {
  const { privateKey, publicKey } = await generateKeyPair(TOKEN_ALG, { extractable: true });
  const privateJwk = { ...(await exportJWK(privateKey)), kid, alg: TOKEN_ALG, use: 'sig' };
  const publicJwk = { ...(await exportJWK(publicKey)), kid, alg: TOKEN_ALG, use: 'sig' };
  return { privateJwk, publicJwk };
}

/** The public half of a JWK: drops the private `d`. */
export function publicJwkOf(jwk: JWK): JWK {
  const { d: _d, ...pub } = jwk;
  return pub;
}
