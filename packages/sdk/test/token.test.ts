import { SignJWT, importJWK } from 'jose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TOKEN_TTL_SECONDS,
  TOKEN_TYP,
  checkIssuer,
  claimsToUser,
  generateSigningKey,
  localKeys,
  publicJwkOf,
  remoteKeys,
  resetKeyCache,
  signUserToken,
  verifyUserToken,
  RENEWAL_TTL_SECONDS,
  signRenewal,
  verifyRenewal,
} from '../src/token';
import { ISSUER, basePayload, mom, rawToken, setupKeys } from './helpers';

describe('verifyUserToken', () => {
  it('accepts a token it signed and returns the user', async () => {
    const k = await setupKeys();
    const res = await verifyUserToken(await k.sign(), { issuer: ISSUER, audience: 'recipes', keys: k.keys });
    expect(res).toMatchObject({ ok: true, user: mom });
  });

  it('accepts an issuer with a trailing slash', async () => {
    const k = await setupKeys();
    const token = await k.sign(mom, { issuer: `${ISSUER}/` });
    const res = await verifyUserToken(token, { issuer: `${ISSUER}/`, audience: 'recipes', keys: k.keys });
    expect(res.ok).toBe(true);
  });

  it('rejects a missing token', async () => {
    const k = await setupKeys();
    for (const t of [null, undefined, '']) {
      expect(await verifyUserToken(t, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).toEqual({ ok: false, reason: 'missing token' });
    }
  });

  it('rejects a token for another app', async () => {
    const k = await setupKeys();
    const res = await verifyUserToken(await k.sign(mom, { audience: 'budget' }), { issuer: ISSUER, audience: 'recipes', keys: k.keys });
    expect(res.ok).toBe(false);
  });

  it('rejects a token from another issuer', async () => {
    const k = await setupKeys();
    const res = await verifyUserToken(await k.sign(mom, { issuer: 'https://evil.test' }), { issuer: ISSUER, audience: 'recipes', keys: k.keys });
    expect(res.ok).toBe(false);
  });

  it('rejects a token signed by a different key with the same kid', async () => {
    const real = await setupKeys('k1');
    const attacker = await setupKeys('k1');
    const res = await verifyUserToken(await attacker.sign(), { issuer: ISSUER, audience: 'recipes', keys: real.keys });
    expect(res.ok).toBe(false);
  });

  it('rejects expired tokens, allowing 60 s of clock skew', async () => {
    const k = await setupKeys();
    const issued = new Date('2026-01-01T00:00:00Z');
    const token = await k.sign(mom, { now: issued });
    const at = (s: number) => new Date(issued.getTime() + s * 1000);
    const opts = { issuer: ISSUER, audience: 'recipes', keys: k.keys };
    expect((await verifyUserToken(token, { ...opts, now: at(TOKEN_TTL_SECONDS + 30) })).ok).toBe(true);
    expect(await verifyUserToken(token, { ...opts, now: at(TOKEN_TTL_SECONDS + 120) })).toMatchObject({ ok: false, reason: 'ERR_JWT_EXPIRED' });
  });

  it('rejects tokens issued in the future', async () => {
    const k = await setupKeys();
    const token = await k.sign(mom, { now: new Date(Date.now() + 10 * 60 * 1000) });
    expect((await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok).toBe(false);
  });

  it('rejects a token whose lifetime is longer than allowed, even if signed', async () => {
    const k = await setupKeys();
    const key = await importJWK(k.privateJwk, 'Ed25519');
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT(basePayload({ iat: now - 2 * 3600, exp: now + 3600 }))
      .setProtectedHeader({ alg: 'Ed25519', kid: 'k1', typ: TOKEN_TYP })
      .sign(key);
    expect((await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok).toBe(false);
  });

  it('rejects alg "none"', async () => {
    const k = await setupKeys();
    const token = rawToken({ alg: 'none', kid: 'k1' }, basePayload());
    expect((await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok).toBe(false);
  });

  it('rejects HS256 tokens "signed" with the public key (key confusion)', async () => {
    const k = await setupKeys();
    const secret = new TextEncoder().encode(JSON.stringify(k.publicJwk));
    const token = await new SignJWT(basePayload()).setProtectedHeader({ alg: 'HS256', kid: 'k1' }).sign(secret);
    expect((await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok).toBe(false);
  });

  it('rejects a tampered payload', async () => {
    const k = await setupKeys();
    const [h, , s] = (await k.sign()).split('.');
    const forged = `${h}.${Buffer.from(JSON.stringify(basePayload({ role: 'admin' }))).toString('base64url')}.${s}`;
    expect((await verifyUserToken(forged, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok).toBe(false);
  });

  it('rejects garbage without throwing', async () => {
    const k = await setupKeys();
    for (const t of ['x', 'a.b.c', '{"email":"me@x"}', '...', 'ey.ey.ey']) {
      expect((await verifyUserToken(t, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok).toBe(false);
    }
  });

  it('rejects validly signed tokens with malformed user claims', async () => {
    const k = await setupKeys();
    const key = await importJWK(k.privateJwk, 'Ed25519');
    const bad = [
      { groups: 'family' },
      { groups: [1] },
      { role: 'owner' },
      { email: 42 },
      { email: '' },
      { name: undefined },
      { picture: 5 },
    ];
    for (const o of bad) {
      const token = await new SignJWT(basePayload(o)).setProtectedHeader({ alg: 'Ed25519', kid: 'k1', typ: TOKEN_TYP }).sign(key);
      expect((await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok, JSON.stringify(o)).toBe(false);
    }
  });
});

describe('the sign-in behind a pass', () => {
  it('carries the session id and issue time when signed with one', async () => {
    const k = await setupKeys();
    const now = new Date('2026-12-13T10:00:00Z');
    const token = await k.sign(mom, { sessionId: 'sess_abc', now });
    const res = await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys, now });
    expect(res).toEqual({
      ok: true,
      user: mom,
      expiresAt: now.getTime() / 1000 + TOKEN_TTL_SECONDS,
      issuedAt: now.getTime() / 1000,
      sessionId: 'sess_abc',
    });
  });

  it('says null for passes without one, or with a malformed one', async () => {
    const k = await setupKeys();
    const key = await importJWK(k.privateJwk, 'Ed25519');
    const signed = (sid: unknown) =>
      new SignJWT(basePayload(sid === undefined ? {} : { sid }))
        .setProtectedHeader({ alg: 'Ed25519', kid: 'k1', typ: TOKEN_TYP })
        .sign(key);
    for (const sid of [undefined, '', 42, 'x'.repeat(129), ['a']]) {
      const res = await verifyUserToken(await signed(sid), { issuer: ISSUER, audience: 'recipes', keys: k.keys });
      expect(res).toMatchObject({ ok: true, sessionId: null });
    }
  });
});

describe('claimsToUser', () => {
  it('fills picture with null when absent', () => {
    expect(claimsToUser({ ...basePayload(), picture: undefined })?.picture).toBeNull();
  });
});

describe('signUserToken', () => {
  it('refuses keys without a kid or without the private part', async () => {
    const { privateJwk } = await generateSigningKey('k1');
    await expect(signUserToken(mom, { issuer: ISSUER, audience: 'recipes', privateKey: { ...privateJwk, kid: undefined } })).rejects.toThrow(/kid/);
    await expect(signUserToken(mom, { issuer: ISSUER, audience: 'recipes', privateKey: publicJwkOf(privateJwk) })).rejects.toThrow(/private/);
  });

  it('caps the lifetime at 30 minutes', async () => {
    expect(TOKEN_TTL_SECONDS).toBe(30 * 60);
    const k = await setupKeys();
    const token = await k.sign(mom, { ttlSeconds: 24 * 3600 });
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(TOKEN_TTL_SECONDS);
  });

  it('never puts the private key in the token header', async () => {
    const k = await setupKeys();
    const header = JSON.parse(Buffer.from((await k.sign()).split('.')[0], 'base64url').toString());
    expect(header).toEqual({ alg: 'Ed25519', kid: 'k1', typ: TOKEN_TYP });
  });
});

describe('token type', () => {
  it('rejects a correctly signed token with another typ', async () => {
    const k = await setupKeys();
    const key = await importJWK(k.privateJwk, 'Ed25519');
    for (const typ of ['JWT', 'at+jwt', undefined]) {
      const token = await new SignJWT(basePayload()).setProtectedHeader({ alg: 'Ed25519', kid: 'k1', ...(typ ? { typ } : {}) }).sign(key);
      expect((await verifyUserToken(token, { issuer: ISSUER, audience: 'recipes', keys: k.keys })).ok, String(typ)).toBe(false);
    }
  });
});

describe('checkIssuer', () => {
  it('accepts https origins and local http', () => {
    expect(checkIssuer('https://account.webecke.dev/')).toBe('https://account.webecke.dev');
    expect(checkIssuer('http://127.0.0.1:8799')).toBe('http://127.0.0.1:8799');
  });
  it.each(['', 'account.webecke.dev', 'http://account.webecke.dev', 'https://account.webecke.dev/sub', 'ftp://x'])('rejects %j', (v) => {
    expect(() => checkIssuer(v)).toThrow();
  });
});

describe('remoteKeys', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetKeyCache();
  });

  const opts = (keys: ReturnType<typeof remoteKeys>) => ({ issuer: ISSUER, audience: 'recipes', keys });

  it('fetches the JWKS once and caches it, shared across calls', async () => {
    const k = await setupKeys();
    const fetchMock = vi.fn(async () => Response.json(k.jwks));
    vi.stubGlobal('fetch', fetchMock);
    const token = await k.sign();
    for (let i = 0; i < 3; i++) {
      expect((await verifyUserToken(token, opts(remoteKeys(i % 2 ? `${ISSUER}/` : ISSUER)))).ok).toBe(true);
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${ISSUER}/.well-known/jwks.json`);
    expect(init.redirect).toBe('manual');
  });

  it('can fetch through a custom fetcher (e.g. a service binding)', async () => {
    const k = await setupKeys();
    const globalFetch = vi.fn(async () => new Response('no', { status: 500 }));
    vi.stubGlobal('fetch', globalFetch);
    const binding = vi.fn(async (_url: string, _init: RequestInit) => Response.json(k.jwks));
    const token = await k.sign();
    expect((await verifyUserToken(token, opts(remoteKeys(ISSUER, { fetch: binding })))).ok).toBe(true);
    expect(binding).toHaveBeenCalledTimes(1);
    expect(binding.mock.calls[0]![0]).toBe(`${ISSUER}/.well-known/jwks.json`);
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it('refetches unknown key ids at most every 30 s, even under concurrency', async () => {
    let now = 1_000_000;
    const k = await setupKeys('k1');
    const fetchMock = vi.fn(async () => Response.json(k.jwks));
    vi.stubGlobal('fetch', fetchMock);
    const keys = remoteKeys(ISSUER, { now: () => now });
    await verifyUserToken(await k.sign(), opts(keys));
    const stranger = await setupKeys('unknown');
    const forged = await stranger.sign();
    const burst = () => Promise.all(Array.from({ length: 50 }, () => verifyUserToken(forged, opts(keys))));
    expect((await burst()).every((r) => !r.ok)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    now += 31_000;
    await verifyUserToken(forged, opts(keys));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await burst();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('picks up a rotated key after the cooldown', async () => {
    let now = 1_000_000;
    const oldKey = await setupKeys('old');
    const newKey = await setupKeys('new');
    let jwks = oldKey.jwks;
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(jwks)));
    const keys = remoteKeys(ISSUER, { now: () => now });
    expect((await verifyUserToken(await oldKey.sign(), opts(keys))).ok).toBe(true);
    jwks = { keys: [...oldKey.jwks.keys, ...newKey.jwks.keys] };
    now += 31_000;
    expect((await verifyUserToken(await newKey.sign(), opts(keys))).ok).toBe(true);
  });

  it('backs off after a failed fetch instead of retrying every request', async () => {
    let now = 1_000_000;
    const k = await setupKeys();
    let up = false;
    const fetchMock = vi.fn(async () => (up ? Response.json(k.jwks) : new Response('down', { status: 500 })));
    vi.stubGlobal('fetch', fetchMock);
    const keys = remoteKeys(ISSUER, { now: () => now });
    const token = await k.sign();
    for (let i = 0; i < 20; i++) expect((await verifyUserToken(token, opts(keys))).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    up = true;
    now += 6_000;
    expect((await verifyUserToken(token, opts(keys))).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps using stale keys while the JWKS is down', async () => {
    let now = 1_000_000;
    const k = await setupKeys();
    let up = true;
    vi.stubGlobal('fetch', vi.fn(async () => (up ? Response.json(k.jwks) : new Response('down', { status: 503 }))));
    const keys = remoteKeys(ISSUER, { now: () => now });
    const sign = () => k.sign(mom, { now: new Date(now) });
    expect((await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    up = false;
    now += 61 * 60 * 1000; // keys are now stale and the refetch fails: old keys still work
    expect((await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    now += 1_000; // within the backoff
    expect((await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    now += 10_000; // after the backoff, the refetch fails again: still fine
    expect((await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    now += 24 * 60 * 60 * 1000; // past the 24 h stale limit: fail closed
    expect(await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).toMatchObject({ ok: false, reason: 'ERR_JWKS_UNAVAILABLE' });
  });

  it('cold start: a burst of requests shares one fetch', async () => {
    const k = await setupKeys();
    const fetchMock = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return Response.json(k.jwks);
    });
    vi.stubGlobal('fetch', fetchMock);
    const token = await k.sign();
    const forged = await (await setupKeys('forged')).sign();
    const results = await Promise.all(Array.from({ length: 100 }, (_, i) => verifyUserToken(i % 2 ? token : forged, opts(remoteKeys(ISSUER)))));
    expect(results.filter((r) => r.ok)).toHaveLength(50);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a fetch that never settles (cancelled request) does not freeze the cache', async () => {
    let now = 1_000_000;
    const k = await setupKeys('k1');
    let hang = false;
    const fetchMock = vi.fn(async () => (hang ? new Promise<Response>(() => {}) : Response.json(k.jwks)));
    vi.stubGlobal('fetch', fetchMock);
    const keys = remoteKeys(ISSUER, { now: () => now });
    expect((await verifyUserToken(await k.sign(), opts(keys))).ok).toBe(true);

    // A forged kid after the cooldown starts a fetch that never finishes.
    now += 31_000;
    hang = true;
    void verifyUserToken(await (await setupKeys('forged')).sign(), opts(keys));
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Once the lease expires, a real key rotation is still picked up.
    hang = false;
    const rotated = await setupKeys('k2');
    k.jwks.keys.push(...rotated.jwks.keys);
    now += 31_000;
    expect((await verifyUserToken(await rotated.sign(), opts(keys))).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('stale keys without waitUntil: refreshes in the foreground and uses the new keys', async () => {
    let now = 1_000_000;
    const oldKey = await setupKeys('old');
    const newKey = await setupKeys('new');
    let jwks = oldKey.jwks;
    const fetchMock = vi.fn(async () => Response.json(jwks));
    vi.stubGlobal('fetch', fetchMock);
    const keys = remoteKeys(ISSUER, { now: () => now });
    expect((await verifyUserToken(await oldKey.sign(mom, { now: new Date(now) }), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    now += 61 * 60 * 1000;
    jwks = newKey.jwks; // rotated while stale: only a real refresh can verify this
    expect((await verifyUserToken(await newKey.sign(mom, { now: new Date(now) }), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('stale keys with waitUntil: a hanging account service does not slow anyone down', async () => {
    let now = 1_000_000;
    const k = await setupKeys();
    let hang = false;
    const fetchMock = vi.fn(async () => (hang ? new Promise<Response>(() => {}) : Response.json(k.jwks)));
    vi.stubGlobal('fetch', fetchMock);
    const waitUntil = vi.fn();
    const keys = remoteKeys(ISSUER, { now: () => now, waitUntil });
    const sign = () => k.sign(mom, { now: new Date(now) });
    expect((await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    now += 61 * 60 * 1000;
    hang = true;
    const started = Date.now();
    const results = await Promise.all(Array.from({ length: 10 }, async () => verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(Date.now() - started).toBeLessThan(500);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(waitUntil).toHaveBeenCalledTimes(2);
  });

  it('hands the fetch to waitUntil so it survives a disconnect', async () => {
    const k = await setupKeys();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(k.jwks)));
    const waitUntil = vi.fn();
    expect((await verifyUserToken(await k.sign(), opts(remoteKeys(ISSUER, { waitUntil })))).ok).toBe(true);
    expect(waitUntil).toHaveBeenCalledTimes(1);
  });

  it('cold start with the account service down: one fetch, everyone denied', async () => {
    const k = await setupKeys();
    const fetchMock = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return new Response('down', { status: 503 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const token = await k.sign();
    const results = await Promise.all(Array.from({ length: 50 }, () => verifyUserToken(token, opts(remoteKeys(ISSUER)))));
    expect(results.every((r) => !r.ok && r.reason === 'ERR_JWKS_UNAVAILABLE')).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('stale keys: requests during a refresh use the old keys instead of fetching too', async () => {
    let now = 1_000_000;
    const k = await setupKeys();
    const fetchMock = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return Response.json(k.jwks);
    });
    vi.stubGlobal('fetch', fetchMock);
    const keys = remoteKeys(ISSUER, { now: () => now });
    const sign = () => k.sign(mom, { now: new Date(now) });
    expect((await verifyUserToken(await sign(), { ...opts(keys), now: new Date(now) })).ok).toBe(true);
    now += 61 * 60 * 1000;
    const token = await sign();
    const results = await Promise.all(Array.from({ length: 50 }, () => verifyUserToken(token, { ...opts(keys), now: new Date(now) })));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fails closed when the JWKS cannot be fetched or is malformed', async () => {
    const k = await setupKeys();
    for (const res of [new Response('nope', { status: 500 }), new Response('{}'), new Response('not json'), new Response(null, { status: 302, headers: { location: 'https://evil.test' } })]) {
      resetKeyCache();
      vi.stubGlobal('fetch', vi.fn(async () => res));
      expect((await verifyUserToken(await k.sign(), opts(remoteKeys(ISSUER)))).ok).toBe(false);
    }
  });

  it('refuses a JWKS that contains private keys', async () => {
    const k = await setupKeys();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ keys: [k.privateJwk] })));
    expect((await verifyUserToken(await k.sign(), opts(remoteKeys(ISSUER)))).ok).toBe(false);
  });
});

describe('renewals', () => {
  const who = { userId: 'u1', sessionId: 's1' };
  async function renewals() {
    const k = await generateSigningKey('k1');
    const signing = { issuer: ISSUER, audience: 'recipes', privateKey: k.privateJwk };
    return { signing, checking: { issuer: ISSUER, audience: 'recipes', keys: localKeys({ keys: [k.publicJwk] }) } };
  }

  it('name the person and their sign-in, for one app, for 7 days', async () => {
    const { signing, checking } = await renewals();
    const token = await signRenewal(who, signing);
    const at = (s: number) => new Date(Date.now() + s * 1000);
    expect(await verifyRenewal(token, checking)).toEqual(who);
    expect(await verifyRenewal(token, { ...checking, now: at(RENEWAL_TTL_SECONDS - 60) })).toEqual(who);
    expect(await verifyRenewal(token, { ...checking, now: at(RENEWAL_TTL_SECONDS + 120) })).toBeNull();
    expect(await verifyRenewal(token, { ...checking, audience: 'budget' })).toBeNull();
    expect(await verifyRenewal(token, { ...checking, issuer: 'https://evil.test' })).toBeNull();
  });

  it('can’t be used as a user token, nor a user token as a renewal', async () => {
    const { signing, checking } = await renewals();
    expect((await verifyUserToken(await signRenewal(who, signing), checking)).ok).toBe(false);
    expect(await verifyRenewal(await signUserToken(mom, { ...signing, sessionId: 's1' }), checking)).toBeNull();
  });

  it('signed by another key, or junk, are refused without throwing', async () => {
    const { checking } = await renewals();
    const { signing: attacker } = await renewals();
    expect(await verifyRenewal(await signRenewal(who, attacker), checking)).toBeNull();
    for (const junk of ['', 'x', 'a.b.c']) expect(await verifyRenewal(junk, checking)).toBeNull();
  });
});
