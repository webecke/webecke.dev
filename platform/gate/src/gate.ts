/**
 * The gate: every <app>.webecke.dev request comes here first.
 * See docs/platform-spec.md ("Login flow", "Gate").
 */
import type { AccountRpcApi, ExchangeResult } from '@webecke/account/rpc';
import type { AppConfig, WebeckeUser } from '@webecke/sdk';
import { isPublicApp, isPublicPath, needsHumanCheck, safeReturnPath, skipsHumanCheck } from '@webecke/sdk/access';
import { TOKEN_RECHECK_SECONDS, verifyUserToken, type KeySource } from '@webecke/sdk/token';
import { HUMAN_CHECK_FAILED, HUMAN_HEADER, PEOPLE_PATH, USER_HEADER } from '@webecke/sdk';
import { appOrigin } from './bindings';
import { MAX_ANSWER_LENGTH, type HumanVerifier } from './human';
import { handlePush, isPushPath } from './push';
import { allowedAppSetCookie, clearCookie, cookieNames, cookieValues, HINT_COOKIE, parseCookies, setCookie, stripGateCookies } from './cookies';

export const STATE_TTL_SECONDS = 10 * 60;
export const SILENT_TTL_SECONDS = 60 * 60;
const STATE_RE = /^[A-Za-z0-9_-]{32,128}$/;
/** Longer return paths fall back to "/" (the state cookie must stay well under 4 KB). */
const MAX_RETURN_LENGTH = 1024;

export interface Registry {
  apps: AppConfig[];
}

export interface GateEnv {
  ACCOUNT_ORIGIN: string;
  APP_URL_TEMPLATE: string;
  /** Turnstile's public site key, for the human check's widget. */
  TURNSTILE_SITE_KEY?: string;
  /** The public push key, for apps' notifications (Notify holds the private half). */
  PUSH_PUBLIC_KEY?: string;
}

export interface GateDeps {
  env: GateEnv;
  registry: Registry;
  account: Pick<AccountRpcApi, 'exchangeCode' | 'renewPass' | 'createLogoutTicket' | 'findPeople' | 'pushOn' | 'pushOff' | 'pushStatus'>;
  keys: KeySource;
  /** The app's Worker (service binding), or null if it isn't deployed. */
  app(slug: string): Fetcher | null;
  /** Checks a Turnstile answer, or null if the secret isn't set (human-checked writes then get 503). */
  human: HumanVerifier | null;
  /** Rate limit on human-checked writes (wrangler "ratelimits": HUMAN_LIMIT), or null for none. */
  humanLimit?: Pick<RateLimit, 'limit'> | null;
  now?: () => number;
}

// ---------- small helpers ----------

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const PAGE_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
};

function page(status: number, title: string, body: string): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem}</style></head><body><h1>${esc(title)}</h1>${body}</body></html>`;
  return new Response(html, { status, headers: PAGE_HEADERS });
}

const tryAgain = (ret: string) =>
  `<p><a href="/_webecke/login?return=${esc(encodeURIComponent(ret))}">Try again</a></p>`;

function redirect(location: string, status = 302): Response {
  return new Response(null, { status, headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

/** A response with extra Set-Cookie headers (responses we build are mutable). */
function withCookies(res: Response, cookies: string[]): Response {
  for (const c of cookies) res.headers.append('set-cookie', c);
  return res;
}

function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** A top-level page load (as opposed to fetch(), images, scripts, …). */
function isNavigation(request: Request): boolean {
  if (request.method !== 'GET' && request.method !== 'HEAD') return false;
  const mode = request.headers.get('sec-fetch-mode');
  if (mode) return mode === 'navigate';
  return (request.headers.get('accept') ?? '').includes('text/html');
}

/**
 * A form POST from this app's own pages. Browsers send `Origin: null` for forms on
 * pages with a strict referrer policy, so then Sec-Fetch-Site decides.
 */
function isSameOrigin(request: Request, origin: string): boolean {
  const o = request.headers.get('origin');
  if (o && o !== 'null') return o === origin;
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

function findApp(deps: GateDeps, host: string): { app: AppConfig; origin: string } | null {
  for (const app of deps.registry.apps) {
    const origin = appOrigin(deps.env.APP_URL_TEMPLATE, app.slug);
    if (new URL(origin).host === host) return { app, origin };
  }
  return null;
}

/**
 * Whether this request may act as the signed-in person. Every *.webecke.dev site is
 * "same-site" to every other, so SameSite cookies alone don't stop a sibling site
 * (say, an XSS in another app) from sending writes or opening WebSockets with the
 * user's cookie. Only same-origin requests and top-level GET navigations get the
 * user; everything else reaches the app anonymously.
 */
function mayActAsUser(request: Request, origin: string): boolean {
  const site = request.headers.get('sec-fetch-site');
  const safe = request.method === 'GET' || request.method === 'HEAD';
  const upgrade = (request.headers.get('upgrade') ?? '').toLowerCase() === 'websocket';
  if (site === 'same-site' || site === 'cross-site') {
    return safe && !upgrade && request.headers.get('sec-fetch-mode') === 'navigate';
  }
  if (site === 'same-origin' || site === 'none') return true;
  // No fetch metadata (older browsers, non-browser clients): decide by Origin for
  // anything that could change something.
  if (safe && !upgrade) return true;
  const o = request.headers.get('origin');
  return !o || o === origin;
}

/** Signed-in responses must not be cached for the next person on a shared computer. */
function keepPrivate(headers: Headers): void {
  const cc = headers.get('cache-control');
  if (!cc) {
    headers.set('cache-control', 'private, no-cache');
  } else if (!/\b(private|no-store)\b/i.test(cc)) {
    const rest = cc
      .split(',')
      .map((d) => d.trim())
      .filter((d) => d && !/^(public|s-maxage=.*)$/i.test(d));
    headers.set('cache-control', ['private', ...rest].join(', '));
  }
  const vary = headers.get('vary');
  if (!vary) headers.set('vary', 'Cookie');
  else if (!/(^|,)\s*(cookie|\*)\s*(,|$)/i.test(vary)) headers.set('vary', `${vary}, Cookie`);
}

// ---------- the request ----------

interface Ctx {
  request: Request;
  url: URL;
  /** This app's origin, e.g. https://recipes.webecke.dev */
  origin: string;
  deps: GateDeps;
  app: AppConfig;
  secure: boolean;
  names: ReturnType<typeof cookieNames>;
  cookies: Map<string, string>;
  /** Valid token for this app, and who it's for. */
  token: string | null;
  user: WebeckeUser | null;
  /** The Account sign-in behind the pass (its `sid`), if it names one. */
  sessionId: string | null;
  /** Account couldn't be reached (its keys, or to renew a pass), so who this is isn't known. */
  unavailable: boolean;
  /** Cookies to set on whatever response goes out. */
  out: string[];
}

const nowSeconds = (deps: GateDeps) => Math.floor((deps.now ?? Date.now)() / 1000);

/** Keep a pass from Account in the browser, with what renews it. */
function keepPass(c: Ctx, result: ExchangeResult): void {
  const maxAge = (expiresAt: number) => ({ secure: c.secure, maxAge: expiresAt - nowSeconds(c.deps) });
  c.out.push(setCookie(c.names.token, result.token, maxAge(result.expiresAt)));
  c.out.push(
    result.renewal
      ? setCookie(c.names.renewal, result.renewal.token, maxAge(result.renewal.expiresAt))
      : clearCookie(c.names.renewal, c.secure),
  );
}

/**
 * Ask Account whether the sign-in behind this browser's renewal is still on and the
 * person still has access, and swap in a fresh pass with their current groups. Runs once
 * the pass is TOKEN_RECHECK_SECONDS old, so signing out and group changes reach apps that
 * fast, and when it has run out (a phone that slept), so nobody has to tap Sign in.
 * Account says no → drop both. Account can't answer → keep both: a pass that's still good
 * works until it expires, and without one nobody is signed in.
 *
 * It takes the renewal, never the pass alone: apps see the pass, so a copy of one that
 * leaked must not be able to get another.
 */
async function renewPass(c: Ctx): Promise<void> {
  const holder = c.user;
  const drop = () => {
    c.token = null;
    c.user = null;
    c.sessionId = null;
    c.out.push(clearCookie(c.names.token, c.secure), clearCookie(c.names.renewal, c.secure));
  };
  const renewal = c.cookies.get(c.names.renewal);
  if (!renewal) return drop();
  let result: ExchangeResult | null;
  try {
    result = await c.deps.account.renewPass(renewal, c.app.slug);
  } catch (err) {
    console.error('gate: renewPass failed; keeping what the browser has', err);
    if (!holder) c.unavailable = true;
    return;
  }
  // They're always set together, so a renewal for someone else is a mix-up: sign in again.
  if (!result || (holder && result.user.id !== holder.id)) return drop();
  c.token = result.token;
  c.user = result.user;
  c.sessionId = result.sessionId;
  keepPass(c, result);
}

/** A public app's page load from someone probably signed in at Account: check once, silently. */
function silentCheckDue(c: Ctx): boolean {
  return (
    isPublicApp(c.app) &&
    isNavigation(c.request) &&
    c.cookies.get(HINT_COOKIE) === '1' &&
    !c.cookies.has(c.names.silent) &&
    !c.unavailable
  );
}

/**
 * Whether this request, signed out, is about to go through Account anyway (or is on its
 * way back, or signing out). Those don't renew: the trip gives a fresh pass, and it's
 * what keeps the Account sign-in itself from running out.
 */
function visitsAccount(c: Ctx): boolean {
  const path = c.url.pathname;
  if (path === '/_webecke/login' || path === '/_webecke/callback' || path === '/_webecke/logout') return true;
  if (path.startsWith('/_webecke/')) return false;
  return silentCheckDue(c) || (!isOpen(c) && isNavigation(c.request));
}

/** Send the browser to Account to sign in (or, silently, to check whether it already is). */
function startLogin(c: Ctx, returnTo: string, silent: boolean): Response {
  const state = randomState();
  const ret = returnTo.length > MAX_RETURN_LENGTH ? '/' : returnTo;
  // state and mode never contain "."; the return path (after the second ".") may.
  const value = `${state}.${silent ? 's' : 'i'}.${encodeURIComponent(ret)}`;
  c.out.push(setCookie(c.names.state, value, { secure: c.secure, maxAge: STATE_TTL_SECONDS }));
  // Don't loop: one silent check per hour, whatever its outcome.
  if (silent) c.out.push(setCookie(c.names.silent, '1', { secure: c.secure, maxAge: SILENT_TTL_SECONDS }));
  const params = new URLSearchParams({ app: c.app.slug, state });
  if (silent) params.set('prompt', 'none');
  return redirect(`${c.deps.env.ACCOUNT_ORIGIN}/authorize?${params}`);
}

function parseState(raw: string): { state: string; mode: string; ret: string } {
  const a = raw.indexOf('.');
  const b = a < 0 ? -1 : raw.indexOf('.', a + 1);
  if (b < 0) return { state: '', mode: '', ret: '/' };
  let ret = '/';
  try {
    ret = safeReturnPath(decodeURIComponent(raw.slice(b + 1)));
  } catch {
    /* keep "/" */
  }
  return { state: raw.slice(0, a), mode: raw.slice(a + 1, b), ret };
}

async function callback(c: Ctx): Promise<Response> {
  const q = c.url.searchParams;
  c.out.push(clearCookie(c.names.state, c.secure));
  const { state, mode, ret } = parseState(c.cookies.get(c.names.state) ?? '');
  const silent = mode === 's';
  /** A silent check never shows an error: carry on anonymously and don't retry for a while. */
  const quietly = (to: string) => {
    c.out.push(setCookie(c.names.silent, '1', { secure: c.secure, maxAge: SILENT_TTL_SECONDS }));
    return redirect(to);
  };

  const qState = q.get('state') ?? '';
  if (!STATE_RE.test(state) || !sameString(state, qState)) {
    if (silent || q.has('error')) return quietly(silent ? ret : '/');
    // Another tab may have finished signing in already.
    if (c.user) return redirect('/');
    return page(400, 'That sign-in didn’t finish', `<p>It may have taken too long, or been opened in another tab.</p>${tryAgain('/')}`);
  }

  if (q.has('error')) {
    if (silent) return quietly(ret); // not signed in at Account (or no access): carry on anonymously
    return page(403, 'Couldn’t sign you in', tryAgain(ret));
  }

  const code = q.get('code') ?? '';
  let result: Awaited<ReturnType<AccountRpcApi['exchangeCode']>> = null;
  try {
    result = await c.deps.account.exchangeCode(code, c.app.slug);
  } catch (err) {
    console.error('gate: exchangeCode failed', err);
    if (silent) return quietly(ret);
    return page(503, 'Sign-in is unavailable', `<p>Please try again in a minute.</p>${tryAgain(ret)}`);
  }
  if (!result) return silent ? quietly(ret) : page(403, 'Couldn’t sign you in', tryAgain(ret));

  keepPass(c, result);
  c.out.push(clearCookie(c.names.silent, c.secure));
  return redirect(ret);
}

async function logout(c: Ctx): Promise<Response> {
  if (c.request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { allow: 'POST' } });
  if (!isSameOrigin(c.request, c.origin)) return new Response('Forbidden', { status: 403 });
  const ret = safeReturnPath(c.url.searchParams.get('return'));
  c.out.push(clearCookie(c.names.token, c.secure), clearCookie(c.names.renewal, c.secure));
  // Until Account clears its hint cookie, don't silently sign back in on public apps.
  c.out.push(setCookie(c.names.silent, '1', { secure: c.secure, maxAge: SILENT_TTL_SECONDS }));
  let ticket: string | null = null;
  try {
    ticket = await c.deps.account.createLogoutTicket(c.app.slug, ret);
  } catch (err) {
    console.error('gate: createLogoutTicket failed', err);
  }
  if (!ticket) {
    // Signed out of this app, but the webecke.dev session is still there: say so, or
    // the next visit would quietly sign them back in.
    const res = page(
      200,
      'Signed out of this app',
      `<p>We couldn’t reach webecke.dev to sign you out everywhere.</p><p><a href="${esc(c.deps.env.ACCOUNT_ORIGIN)}/logout">Sign out of webecke.dev</a> · <a href="${esc(ret)}">Back</a></p>`,
    );
    res.headers.set('clear-site-data', '"cache"');
    return res;
  }
  const res = redirect(`${c.deps.env.ACCOUNT_ORIGIN}/logout?${new URLSearchParams({ ticket })}`, 303);
  // Don't leave this person's pages in the browser cache for the next one.
  res.headers.set('clear-site-data', '"cache"');
  return res;
}

/**
 * GET /_webecke/people?q=… (search by name, or an exact email) or ?ids=a,b (lookup):
 * signed-in people only, from this app's own pages (like everything that acts as them).
 * Account decides who they may see (platform/account/src/people.ts).
 */
async function people(c: Ctx): Promise<Response> {
  if (c.unavailable) return json({ error: 'unavailable' }, 503);
  if (!c.user || !c.sessionId) return json({ error: 'login_required', login: '/_webecke/login' }, 401);
  const q = c.url.searchParams;
  const query = q.get('q');
  const ids = q.get('ids');
  if ((query === null) === (ids === null)) return json({ error: 'bad_request' }, 400);
  let result: Awaited<ReturnType<AccountRpcApi['findPeople']>>;
  try {
    result = await c.deps.account.findPeople(c.sessionId, c.user.id, c.app.slug, query !== null ? { query } : { ids: ids!.split(',') });
  } catch (err) {
    console.error('gate: findPeople failed', err);
    return json({ error: 'unavailable' }, 503);
  }
  if (result.ok) return json({ people: result.people });
  if (result.error === 'signed_out') return json({ error: 'login_required', login: '/_webecke/login' }, 401);
  if (result.error === 'rate_limited') {
    const res = json({ error: 'rate_limited' }, 429);
    res.headers.set('retry-after', '60');
    return res;
  }
  return json({ error: 'bad_request' }, 400);
}

async function reserved(c: Ctx): Promise<Response> {
  const path = c.url.pathname;
  const method = c.request.method;
  if (path === '/_webecke/logout') return logout(c);
  if (isPushPath(path)) {
    return handlePush({
      request: c.request,
      path,
      app: c.app,
      origin: c.origin,
      user: c.user,
      sessionId: c.sessionId,
      unavailable: c.unavailable,
      account: c.deps.account,
      publicKey: c.deps.env.PUSH_PUBLIC_KEY,
    });
  }
  if (method !== 'GET' && method !== 'HEAD') {
    return path === '/_webecke/login' || path === '/_webecke/callback' || path === '/_webecke/me' || path === '/_webecke/human-check' || path === PEOPLE_PATH
      ? new Response('Method not allowed', { status: 405, headers: { allow: 'GET' } })
      : new Response('Not found', { status: 404 });
  }
  if (path === '/_webecke/me') {
    return c.unavailable ? json({ error: 'unavailable' }, 503) : json({ user: c.user });
  }
  if (path === '/_webecke/login') {
    const ret = safeReturnPath(c.url.searchParams.get('return'));
    return c.user ? redirect(ret) : startLogin(c, ret, false);
  }
  if (path === '/_webecke/callback') return callback(c);
  if (path === '/_webecke/human-check') return json({ siteKey: c.deps.env.TURNSTILE_SITE_KEY || null });
  if (path === PEOPLE_PATH) return people(c);
  return new Response('Not found', { status: 404 });
}

/** Pass the request to the app, with the user token (if any) and without gate cookies. */
async function forward(c: Ctx): Promise<Response> {
  const target = c.deps.app(c.app.slug);
  if (!target) return page(502, 'This app isn’t running', '<p>It may still be deploying. Try again in a minute.</p>');

  const headers = new Headers(c.request.headers);
  for (const name of [...headers.keys()]) if (name.startsWith('x-webecke-')) headers.delete(name);
  const cookie = stripGateCookies(headers.get('cookie'));
  if (cookie) headers.set('cookie', cookie);
  else headers.delete('cookie');
  if (c.token) headers.set(USER_HEADER, c.token);

  let res: Response;
  try {
    res = await target.fetch(new Request(c.request, { headers, redirect: 'manual' }));
  } catch (err) {
    console.error(`gate: ${c.app.slug} failed`, err);
    return page(502, 'This app had a problem', '<p>Try again in a minute.</p>');
  }
  const outHeaders = new Headers(res.headers);
  const appCookies = outHeaders.getSetCookie();
  outHeaders.delete('set-cookie');
  for (const sc of appCookies) {
    if (allowedAppSetCookie(sc)) outHeaders.append('set-cookie', sc);
    else console.warn(`gate: dropped a Set-Cookie from ${c.app.slug} (gate cookie name or Domain attribute)`);
  }
  if (c.token || !isOpen(c)) keepPrivate(outHeaders);
  if (res.status === 101 || res.webSocket) {
    return new Response(null, { status: 101, statusText: res.statusText, headers: outHeaders, webSocket: res.webSocket });
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: outHeaders });
}

const humanFailed = () =>
  json({ error: HUMAN_CHECK_FAILED, message: 'We couldn’t confirm you’re a person. Please try again.' }, 403);
const humanUnavailable = () =>
  json({ error: 'human_check_unavailable', message: 'This form can’t take submissions right now. Please try again later.' }, 503);

/**
 * The human check, for a write to one of the app's humanCheck paths from anyone who
 * doesn't skip it (see skipsHumanCheck): the browser's Turnstile answer (HUMAN_HEADER)
 * must be genuine and from this app's own pages. Returns the refusal, or null to carry
 * on. The header never reaches the app.
 */
async function checkHuman(c: Ctx): Promise<Response | null> {
  if (!c.deps.human) {
    console.error(`gate: TURNSTILE_SECRET_KEY isn't set; refusing human-checked writes to ${c.app.slug}`);
    return humanUnavailable();
  }
  const answer = c.request.headers.get(HUMAN_HEADER) ?? '';
  if (!answer || answer.length > MAX_ANSWER_LENGTH) return humanFailed();
  let result: Awaited<ReturnType<HumanVerifier>>;
  try {
    result = await c.deps.human(answer, c.request.headers.get('cf-connecting-ip'));
  } catch (err) {
    console.error('gate: human check failed to run', err);
    return humanUnavailable();
  }
  if (!result.ok) {
    if (result.unavailable) {
      console.error(`gate: human check unavailable: ${result.codes.join(', ')}`);
      return humanUnavailable();
    }
    return humanFailed();
  }
  // One Turnstile widget covers every app, so an answer from another app's page
  // (say, one that let someone script it) must not work here.
  if (result.hostname !== null && result.hostname !== new URL(c.origin).hostname) return humanFailed();
  return null;
}

/**
 * At most HUMAN_LIMIT human-checked writes a minute per app and person (or, anonymous,
 * per IP), counted before asking Turnstile. Returns the refusal, or null to carry on.
 * If the limit can't be checked, the human check still runs.
 */
async function overHumanLimit(c: Ctx): Promise<Response | null> {
  if (!c.deps.humanLimit) return null;
  const who = c.user ? `user:${c.user.id}` : `ip:${c.request.headers.get('cf-connecting-ip') ?? 'unknown'}`;
  try {
    if ((await c.deps.humanLimit.limit({ key: `${c.app.slug}:${who}` })).success) return null;
  } catch (err) {
    console.error('gate: human-check rate limit failed to run; carrying on', err);
    return null;
  }
  const res = json({ error: 'rate_limited', message: 'Too many tries. Please wait a minute and try again.' }, 429);
  res.headers.set('retry-after', '60');
  return res;
}

/** Reachable without signing in: a public app, or one of a group-only app's publicPaths. */
function isOpen(c: Ctx): boolean {
  return isPublicApp(c.app) || isPublicPath(c.url.pathname, c.app.publicPaths);
}

async function route(c: Ctx): Promise<Response> {
  const path = c.url.pathname;
  if (path === '/_webecke' || path.startsWith('/_webecke/')) return reserved(c);

  if (!c.user) {
    if (!isOpen(c)) {
      if (c.unavailable) return page(503, 'Sign-in is unavailable', '<p>Please try again in a minute.</p>');
      if (isNavigation(c.request)) return startLogin(c, safeReturnPath(path + c.url.search), false);
      return json({ error: 'login_required', login: '/_webecke/login' }, 401);
    }
    // Public app: if they're probably signed in at Account, check once, silently.
    if (silentCheckDue(c)) {
      return startLogin(c, safeReturnPath(path + c.url.search), true);
    }
  }
  // Anyone can sign up, so only people in a group, or the app's admins, skip the human
  // check; everyone else proves they're a person, signed in or not.
  if (!skipsHumanCheck(c.user) && needsHumanCheck(c.request.method, path, c.app.humanCheck)) {
    const refused = (await overHumanLimit(c)) ?? (await checkHuman(c));
    if (refused) return refused;
  }
  return forward(c);
}

export async function handleGate(request: Request, deps: GateDeps): Promise<Response> {
  const url = new URL(request.url);
  const found = findApp(deps, url.host);
  if (!found) return new Response('Not found', { status: 404 });
  const { app, origin } = found;
  if (url.origin !== origin) {
    // Same host, wrong scheme: http → https. (Cookie names and Secure follow the app's
    // configured origin, never the request.)
    if (url.protocol === 'http:' && origin.startsWith('https:') && request.method === 'GET') {
      return redirect(`${origin}${url.pathname}${url.search}`, 308);
    }
    return new Response('Not found', { status: 404 });
  }

  const secure = origin.startsWith('https:');
  const names = cookieNames(secure);
  const cookies = parseCookies(request.headers.get('cookie'));
  const c: Ctx = { request, url, origin, deps, app, secure, names, cookies, token: null, user: null, sessionId: null, unavailable: false, out: [] };

  // A browser can end up with more than one copy of the token cookie (one planted by
  // a quirk elsewhere); use the first that checks out, and only clear a lone bad one.
  const copies = cookieValues(request.headers.get('cookie'), names.token);
  let bad = 0;
  let issuedAt = 0;
  for (const raw of copies) {
    const result = await verifyUserToken(raw, { issuer: deps.env.ACCOUNT_ORIGIN, audience: app.slug, keys: deps.keys });
    if (result.ok) {
      c.token = raw;
      c.user = result.user;
      c.sessionId = result.sessionId;
      issuedAt = result.issuedAt;
      break;
    }
    if (result.reason === 'ERR_JWKS_UNAVAILABLE') c.unavailable = true; // keep the cookie; it may be fine once Account is back
    else bad++;
  }
  if (!c.user && !c.unavailable && copies.length === 1 && bad === 1) c.out.push(clearCookie(names.token, secure));

  // Requests from other sites (including sibling *.webecke.dev apps) get no identity.
  if (!mayActAsUser(request, origin)) {
    c.token = null;
    c.user = null;
    c.sessionId = null;
  } else if (c.user) {
    if (nowSeconds(deps) - issuedAt >= TOKEN_RECHECK_SECONDS) await renewPass(c);
  } else if (cookies.has(names.renewal) && !c.unavailable && !visitsAccount(c)) {
    await renewPass(c); // the pass ran out, but the sign-in behind it may still be on
  }

  const res = await route(c);
  if (!c.out.length) return res;
  if (res.status === 101 || res.webSocket) {
    const headers = new Headers(res.headers);
    for (const sc of c.out) headers.append('set-cookie', sc);
    return new Response(null, { status: 101, statusText: res.statusText, headers, webSocket: res.webSocket });
  }
  return withCookies(res, c.out);
}
