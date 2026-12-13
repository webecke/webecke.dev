/**
 * Server side of the SDK: wrap an app's Worker so it gets the signed-in user.
 *
 *   import { webeckeApp } from '@webecke/sdk/worker';
 *   import app from '../app.json';
 *
 *   export default webeckeApp({
 *     app,
 *     async fetch(request, env, { user }) { ... },
 *   });
 */
import { isPublicApp, isPublicPath, needsHumanCheck, safeReturnPath, skipsHumanCheck, validateAppConfig } from './access';
import { checkIssuer, remoteKeys, verifyUserToken, type KeySource } from './token';
import {
  HUMAN_CHECK_FAILED,
  HUMAN_HEADER,
  PEOPLE_MAX_IDS,
  PEOPLE_MAX_QUERY,
  PEOPLE_MAX_RESULTS,
  PEOPLE_MIN_QUERY,
  PEOPLE_PATH,
  RESERVED_PATH_PREFIX,
  USER_HEADER,
  type AppConfig,
  type WebeckePerson,
  type WebeckeUser,
} from './types';

/** Cloudflare's published test site key: the widget always passes, on any host. */
export const DEV_TURNSTILE_SITE_KEY = '1x00000000000000000000AA';

export const DEFAULT_ACCOUNT_URL = 'https://account.webecke.dev';

/** Variables the SDK reads from the app's Worker env. */
export interface WebeckeEnv {
  /** The account service's origin. Defaults to https://account.webecke.dev. */
  WEBECKE_ACCOUNT_URL?: string;
  /**
   * Local development only (put it in .dev.vars, never in wrangler config).
   * A JSON object with any WebeckeUser fields, or just an email address.
   * Only honoured when the request is for localhost.
   */
  WEBECKE_DEV_USER?: string;
  /**
   * Local development only, like WEBECKE_DEV_USER: the people `usePeopleSearch()` and
   * `usePeople()` find, as a JSON list of { id?, name, email?, picture? }. Without it,
   * dev mode has a few example people (DEV_PEOPLE).
   */
  WEBECKE_DEV_PEOPLE?: string;
}

/** Dev mode's stand-in people, when WEBECKE_DEV_PEOPLE isn't set. */
export const DEV_PEOPLE: readonly (WebeckePerson & { email: string })[] = [
  { id: 'dev:alex', name: 'Alex Example', email: 'alex@example.com', picture: `${DEFAULT_ACCOUNT_URL}/avatars/gardener.webp` },
  { id: 'dev:jordan', name: 'Jordan Example', email: 'jordan@example.com', picture: `${DEFAULT_ACCOUNT_URL}/avatars/astronaut.webp` },
  { id: 'dev:riley', name: 'Riley Example', email: 'riley@example.com', picture: `${DEFAULT_ACCOUNT_URL}/avatars/wizard.webp` },
  { id: 'dev:taylor', name: 'Taylor Example', email: 'taylor@example.com', picture: `${DEFAULT_ACCOUNT_URL}/avatars/musician.webp` },
];

function devPeople(env: WebeckeEnv): (WebeckePerson & { email?: string })[] {
  const raw = env.WEBECKE_DEV_PEOPLE?.trim();
  if (!raw) return [...DEV_PEOPLE];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    throw new Error('WEBECKE_DEV_PEOPLE is not valid JSON');
  }
  if (!Array.isArray(list)) throw new Error('WEBECKE_DEV_PEOPLE must be a JSON list');
  return list.map((p: Partial<WebeckePerson & { email: string }>, i) => {
    if (!p || typeof p.name !== 'string') throw new Error('each WEBECKE_DEV_PEOPLE entry needs a "name"');
    return { id: p.id ?? `dev:person-${i + 1}`, name: p.name, picture: p.picture ?? null, ...(p.email ? { email: p.email } : {}) };
  });
}

/** Local stand-in for the gate's people search and lookup, over the dev people. */
function devPeopleRoute(url: URL, user: WebeckeUser | null, env: WebeckeEnv): Response {
  const json = (body: unknown, status = 200) =>
    noStore(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });
  if (!user) return json({ error: 'login_required', login: '/_webecke/login' }, 401);
  const q = url.searchParams.get('q');
  const ids = url.searchParams.get('ids');
  if ((q === null) === (ids === null)) return json({ error: 'bad_request' }, 400);
  const everyone = devPeople(env);
  const show = ({ id, name, picture }: WebeckePerson): WebeckePerson => ({ id, name, picture });
  if (ids !== null) {
    const wanted = new Set(ids.split(','));
    if (wanted.size === 0 || wanted.size > PEOPLE_MAX_IDS) return json({ error: 'bad_request' }, 400);
    const me: WebeckePerson = { id: user.id, name: user.name, picture: user.picture };
    return json({ people: [me, ...everyone].filter((p) => wanted.has(p.id)).map(show) });
  }
  const query = q!.replace(/\s+/g, ' ').trim();
  if (query.length > PEOPLE_MAX_QUERY || (!query.includes('@') && query.length < PEOPLE_MIN_QUERY)) return json({ error: 'bad_request' }, 400);
  const lower = query.toLowerCase();
  const found = everyone
    .filter((p) => p.id !== user.id)
    .filter((p) => (query.includes('@') ? p.email?.toLowerCase() === lower : p.name.toLowerCase().includes(lower)))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, PEOPLE_MAX_RESULTS);
  return json({ people: found.map(show) });
}

export interface WebeckeContext {
  /** The signed-in person, or null on a public app/page when nobody is signed in. */
  user: WebeckeUser | null;
  ctx: ExecutionContext;
}

export interface WebeckeAppOptions<E> {
  /** The app's app.json. */
  app: AppConfig;
  fetch(request: Request, env: E, context: WebeckeContext): Response | Promise<Response>;
  /** For tests: where to get the account service's public keys. */
  keys?: KeySource;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const DEV_ANON_COOKIE = 'webecke_dev_signed_out';

function isLocalRequest(request: Request): boolean {
  return LOCAL_HOSTS.has(new URL(request.url).hostname);
}

/**
 * A request another website made to your local dev server (the browser sends
 * these too). Dev mode treats them as anonymous so a random page can't act as
 * your dev user.
 */
function isCrossSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') return true;
  // Browsers send `Origin: null` on same-origin form posts from pages with a strict
  // referrer policy; Sec-Fetch-Site still says same-origin then.
  if (site === 'same-origin') return false;
  const origin = request.headers.get('origin');
  if (!origin || origin === 'null') return origin === 'null';
  try {
    return !LOCAL_HOSTS.has(new URL(origin).hostname);
  } catch {
    return true;
  }
}

/** The dev user from WEBECKE_DEV_USER, if dev mode applies to this request. */
export function devUser(request: Request, env: WebeckeEnv): WebeckeUser | null | undefined {
  const raw = env.WEBECKE_DEV_USER;
  if (raw === undefined || !isLocalRequest(request)) return undefined; // not in dev mode
  if (isCrossSite(request) || hasCookie(request, DEV_ANON_COOKIE)) return null;
  const base: WebeckeUser = {
    id: 'dev-user',
    email: 'dev@localhost',
    name: 'Dev User',
    picture: null,
    groups: ['family'],
    role: 'member',
  };
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === 'anonymous') return null;
  if (!trimmed.startsWith('{')) return { ...base, email: trimmed, id: `dev:${trimmed}` };
  try {
    const parsed = JSON.parse(trimmed) as Partial<WebeckeUser>;
    return { ...base, ...parsed };
  } catch {
    throw new Error('WEBECKE_DEV_USER is not valid JSON');
  }
}

function hasCookie(request: Request, name: string): boolean {
  const cookie = request.headers.get('cookie') ?? '';
  return cookie.split(';').some((c) => c.trim().startsWith(`${name}=`));
}

function checkApp(app: AppConfig): void {
  const errors = validateAppConfig(app);
  if (errors.length) throw new Error(`webeckeApp: bad app config: ${errors.join('; ')}`);
}

/** Users the wrapper already verified, keyed by the request it handed the app. */
const verified = new WeakMap<Request, { slug: string; user: WebeckeUser | null }>();

/**
 * The signed-in user for this request, or null. Checks the gate's signed token
 * (signature, issuer, expiry, and that it was issued for this app). Inside a
 * webeckeApp handler, prefer `context.user`; calling this with the handler's
 * request returns the same user. Outside the wrapper, pass `ctx` so key
 * refreshes can finish in the background.
 */
export async function getUser(
  request: Request,
  env: WebeckeEnv,
  app: AppConfig,
  keys?: KeySource,
  ctx?: Pick<ExecutionContext, 'waitUntil'>,
): Promise<WebeckeUser | null> {
  return (await resolveUser(request, env, app, keys, ctx)).user;
}

/** The user, plus whether a token was present but couldn't be checked (account keys unavailable). */
async function resolveUser(
  request: Request,
  env: WebeckeEnv,
  app: AppConfig,
  keys?: KeySource,
  ctx?: Pick<ExecutionContext, 'waitUntil'>,
): Promise<{ user: WebeckeUser | null; keysDown: boolean }> {
  const cached = verified.get(request);
  if (cached && cached.slug === app.slug) return { user: cached.user, keysDown: false };
  const dev = devUser(request, env);
  if (dev !== undefined) return { user: dev, keysDown: false };
  const issuer = checkIssuer(env.WEBECKE_ACCOUNT_URL ?? DEFAULT_ACCOUNT_URL);
  const result = await verifyUserToken(request.headers.get(USER_HEADER), {
    issuer,
    audience: app.slug,
    keys: keys ?? remoteKeys(issuer, { waitUntil: ctx && ((p) => ctx.waitUntil(p)) }),
  });
  if (result.ok) return { user: result.user, keysDown: false };
  return { user: null, keysDown: result.reason === 'ERR_JWKS_UNAVAILABLE' };
}

function noStore(body: BodyInit | null, init: ResponseInit & { headers?: Record<string, string> }): Response {
  return new Response(body, { ...init, headers: { 'cache-control': 'no-store', ...init.headers } });
}

/** Local stand-ins for the gate's /_webecke/* routes, so `useUser()` works in dev. */
function devRoute(request: Request, user: WebeckeUser | null, env: WebeckeEnv): Response {
  const url = new URL(request.url);
  const path = url.pathname;
  const back = safeReturnPath(url.searchParams.get('return'));
  if (path === '/_webecke/me') {
    return noStore(JSON.stringify({ user }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
  }
  if (path === '/_webecke/login') {
    return noStore(null, { status: 302, headers: { location: back, 'set-cookie': `${DEV_ANON_COOKIE}=; Path=/; Max-Age=0` } });
  }
  if (path === '/_webecke/human-check') {
    return noStore(JSON.stringify({ siteKey: DEV_TURNSTILE_SITE_KEY }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
  }
  if (path === PEOPLE_PATH) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return noStore('Method not allowed', { status: 405, headers: { allow: 'GET' } });
    return devPeopleRoute(url, user, env);
  }
  if (path === '/_webecke/logout') {
    // POST from this site only, like the gate, so other sites can't sign you out.
    if (request.method !== 'POST') return noStore('Method not allowed', { status: 405, headers: { allow: 'POST' } });
    if (isCrossSite(request)) return noStore('Forbidden', { status: 403 });
    return noStore(null, { status: 303, headers: { location: back, 'set-cookie': `${DEV_ANON_COOKIE}=1; Path=/` } });
  }
  return noStore('Not found', { status: 404 });
}

/** Wrap an app's Worker: verifies who's signed in and enforces group-only access. */
export function webeckeApp<E extends WebeckeEnv = WebeckeEnv>(opts: WebeckeAppOptions<E>): ExportedHandler<E> {
  checkApp(opts.app);
  const app = opts.app;
  return {
    async fetch(request, env, ctx) {
      const url = new URL(request.url);
      const dev = devUser(request, env);

      if (url.pathname.startsWith(RESERVED_PATH_PREFIX)) {
        // In production the gate answers these; they never reach the app.
        return dev !== undefined ? devRoute(request, dev, env) : noStore('Not found', { status: 404 });
      }

      const { user, keysDown } = await resolveUser(request, env, app, opts.keys, ctx);
      // Locally there's no gate, so stand in for its human check: a write to a humanCheck
      // path from anyone it doesn't skip (anonymous, or no groups and not an admin) needs
      // an answer. (Test keys can't be verified; any answer does.)
      if (dev !== undefined && !skipsHumanCheck(user) && needsHumanCheck(request.method, url.pathname, app.humanCheck) && !request.headers.get(HUMAN_HEADER)) {
        return noStore(JSON.stringify({ error: HUMAN_CHECK_FAILED, message: 'No human check answer: send the headers from useHumanCheck().' }), {
          status: 403,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        });
      }
      if (!user && !isPublicApp(app) && !isPublicPath(url.pathname, app.publicPaths)) {
        // Signed in, but the account service's keys can't be loaded right now: say so
        // (like the gate does) instead of claiming they're signed out.
        if (keysDown) return noStore('Sign-in is unavailable right now. Try again in a minute.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '30' } });
        return noStore('Sign in required', { status: 401, headers: { 'content-type': 'text/plain; charset=utf-8' } });
      }

      // Apps read the user from `context.user`, never from the raw header.
      const headers = new Headers(request.headers);
      headers.delete(USER_HEADER);
      headers.delete(HUMAN_HEADER);
      const clean = new Request(request, { headers });
      verified.set(clean, { slug: app.slug, user });
      return opts.fetch(clean, env, { user, ctx });
    },
  } satisfies ExportedHandler<E>;
}
