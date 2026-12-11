/**
 * account.webecke.dev request handling and the gate's RPC methods.
 * See docs/platform-spec.md ("Login flow", "Account").
 */
import type { AppConfig, WebeckeUser } from '@webecke/sdk';
import { canAccess, isPublicApp, safeReturnPath } from '@webecke/sdk/access';
import { TOKEN_TTL_SECONDS, signUserToken } from '@webecke/sdk/token';
import { handleAdmin } from './admin';
import { createAuth, PUBLIC_AUTH_PATHS, SESSION_DAYS, type Auth } from './auth';
import { cleanupTickets, consumeTicket, createTicket, loadSubject, loadUser, type AccountUser } from './data';
import { appUrl, type Env } from './env';
import { publicJwks, signingKey } from './keys';
import { esc, page, SECURITY_HEADERS, signOutForm } from './pages';
import { findApp, type Registry } from './registry';
import type { ExchangeResult } from './rpc-types';

export const CODE_TTL_MS = 60_000;
export const LOGOUT_TICKET_TTL_MS = 60_000;
/** The gate's `state` value: opaque, URL-safe, 16–128 chars. */
const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const HINT_COOKIE = 'webecke_signed_in';

export interface Deps {
  env: Env;
  registry: Registry;
  ctx?: Pick<ExecutionContext, 'waitUntil'>;
  /** Injected in tests. */
  auth?: Auth;
  now?: () => number;
}

const nowOf = (deps: Deps) => (deps.now ?? Date.now)();
const authOf = (deps: Deps) => deps.auth ?? createAuth(deps.env, deps.ctx);

// ---------- helpers ----------

function redirect(location: string, cookies: (string | null)[] = [], status = 302): Response {
  const headers = new Headers({ location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
  for (const c of cookies) if (c) headers.append('set-cookie', c);
  return new Response(null, { status, headers });
}

/** Lets apps' gates skip the silent sign-in check for people who aren't signed in anywhere. */
function hintCookie(env: Env, signedIn: boolean): string | null {
  if (!env.HINT_COOKIE_DOMAIN) return null;
  const base = `Domain=${env.HINT_COOKIE_DOMAIN}; Path=/; Secure; HttpOnly; SameSite=Lax`;
  return signedIn
    ? `${HINT_COOKIE}=1; ${base}; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`
    : `${HINT_COOKIE}=; ${base}; Max-Age=0`;
}

function json(body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
}

/**
 * A form POST from one of our own pages. Browsers send `Origin: null` for forms on
 * pages with a strict referrer policy, so then Sec-Fetch-Site decides.
 */
export function isSameOrigin(request: Request, env: Env): boolean {
  const origin = request.headers.get('origin');
  if (origin && origin !== 'null') return origin === new URL(env.ACCOUNT_ORIGIN).origin;
  return request.headers.get('sec-fetch-site') === 'same-origin';
}

/** Per-request state: cookies to add to whatever response we send. */
interface Req {
  request: Request;
  deps: Deps;
  cookies: string[];
}

/**
 * The signed-in user, if any. Better Auth may roll the session forward while
 * checking it; its refreshed cookie is kept so the browser's copy moves forward too.
 */
async function currentUser(auth: Auth, r: Req): Promise<AccountUser | null> {
  const { headers, response: session } = await auth.api.getSession({ headers: r.request.headers, returnHeaders: true });
  r.cookies.push(...headers.getSetCookie());
  if (!session) return null;
  return loadUser(r.deps.env.DB, session.user.id);
}

/** Start Google sign-in, coming back to `callbackURL` (a path on this site). */
async function startGoogleSignIn(auth: Auth, request: Request, callbackURL: string): Promise<Response> {
  const res = await auth.api.signInSocial({
    body: { provider: 'google', callbackURL, errorCallbackURL: '/?error=signin' },
    headers: request.headers,
    asResponse: true,
  });
  const body = res.ok ? ((await res.json()) as { url?: string }) : {};
  if (!body.url || !body.url.startsWith('https://accounts.google.com/')) {
    return page('Sign-in unavailable', '<h1>Sign-in isn’t working right now</h1><p>Please try again in a minute.</p>', 502);
  }
  return redirect(body.url, res.headers.getSetCookie());
}

async function endSession(auth: Auth, request: Request): Promise<string[]> {
  try {
    const res = await auth.api.signOut({ headers: request.headers, asResponse: true });
    return res.headers.getSetCookie();
  } catch {
    return [];
  }
}

/** Only short https picture URLs go into tokens (they end up in cookies and <img> tags). */
function safePicture(url: string | null): string | null {
  if (!url || url.length > 500) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function appName(app: AppConfig): string {
  return app.name ?? app.slug;
}

// ---------- routes ----------

async function authorize(r: Req): Promise<Response> {
  const { request, deps } = r;
  const { env } = deps;
  const url = new URL(request.url);
  const app = findApp(deps.registry, url.searchParams.get('app'));
  const state = url.searchParams.get('state') ?? '';
  const prompt = url.searchParams.get('prompt');
  if (!app || !STATE_RE.test(state) || (prompt !== null && prompt !== 'none')) {
    return page('Bad request', '<h1>That sign-in link isn’t valid</h1><p>Go back to the app and try again.</p>', 400);
  }
  const callback = (params: Record<string, string>) =>
    `${appUrl(env, app.slug)}/_webecke/callback?${new URLSearchParams(params)}`;

  const auth = authOf(deps);
  const user = await currentUser(auth, r);
  if (!user) {
    if (prompt === 'none') return redirect(callback({ error: 'login_required', state }), [hintCookie(env, false)]);
    return startGoogleSignIn(auth, request, `/authorize?${url.searchParams}`);
  }

  const subject = await loadSubject(env.DB, user);
  if (!canAccess(subject, app)) {
    if (prompt === 'none') return redirect(callback({ error: 'access_denied', state }), [hintCookie(env, true)]);
    return page(
      'No access',
      `<h1>You don’t have access to ${esc(appName(app))} yet</h1>
       <p>You’re signed in as <strong>${esc(user.email)}</strong>. Ask Dallin to add you, or sign in with a different Google account.</p>
       ${signOutForm('Use a different account')}`,
      403,
      { 'set-cookie': hintCookie(env, true) ?? '' },
    );
  }

  const code = await createTicket(env.DB, { kind: 'code', app: app.slug, userId: user.id, ttlMs: CODE_TTL_MS, now: nowOf(deps) });
  deps.ctx?.waitUntil(cleanupTickets(env.DB, nowOf(deps)).catch(() => {}));
  return redirect(callback({ code, state }), [hintCookie(env, true)]);
}

async function login(r: Req): Promise<Response> {
  const { request, deps } = r;
  const back = safeReturnPath(new URL(request.url).searchParams.get('return'));
  const auth = authOf(deps);
  if (await currentUser(auth, r)) return redirect(back);
  return startGoogleSignIn(auth, request, back);
}

async function logout(r: Req): Promise<Response> {
  const { request, deps } = r;
  const { env } = deps;
  const auth = authOf(deps);
  if (request.method === 'POST') {
    if (!isSameOrigin(request, env)) return page('Forbidden', '<h1>Forbidden</h1>', 403);
    return redirect('/', [...(await endSession(auth, request)), hintCookie(env, false)], 303);
  }
  const ticket = new URL(request.url).searchParams.get('ticket');
  // Tickets come from the gate's same-site logout redirect. A link from another site
  // (someone minted a ticket and sent it to you) only gets the confirm page.
  if (ticket && request.headers.get('sec-fetch-site') !== 'cross-site') {
    const t = await consumeTicket(env.DB, 'logout', ticket, null, nowOf(deps));
    const app = t && findApp(deps.registry, t.app);
    if (app) {
      const target = `${appUrl(env, app.slug)}${safeReturnPath(t.returnTo)}`;
      return redirect(target, [...(await endSession(auth, request)), hintCookie(env, false)]);
    }
  }
  return page('Sign out', `<h1>Sign out of webecke.dev?</h1><p>This signs you out of every webecke.dev app.</p>${signOutForm()}`);
}

async function home(r: Req): Promise<Response> {
  const { request, deps } = r;
  const { env } = deps;
  const auth = authOf(deps);
  const user = await currentUser(auth, r);
  const error = new URL(request.url).searchParams.get('error');
  const notice = error ? '<p>Sign-in didn’t finish. Please try again.</p>' : '';
  if (!user) {
    return page(
      'Sign in',
      `<h1>webecke.dev</h1>${notice}<p>Sign in with your Google account to use webecke.dev apps.</p>
       <a class="btn" href="/login">Sign in with Google</a>`,
      200,
      { 'set-cookie': hintCookie(env, false) ?? '' },
    );
  }
  const subject = await loadSubject(env.DB, user);
  const apps = deps.registry.apps
    .filter((app) => canAccess(subject, app))
    .sort((a, b) => Number(isPublicApp(a)) - Number(isPublicApp(b)) || appName(a).localeCompare(appName(b)));
  const list = apps.length
    ? `<ul>${apps.map((a) => `<li><a href="${esc(appUrl(env, a.slug))}/">${esc(appName(a))}</a></li>`).join('')}</ul>`
    : '<p>No apps yet.</p>';
  const avatar = user.image && user.image.startsWith('https://') ? `<img src="${esc(user.image)}" alt="">` : '';
  const groups = subject.groups.length ? `<p>Groups: ${esc(subject.groups.join(', '))}</p>` : '';
  const adminLink = user.isAdmin ? '<p class="links"><a class="btn secondary" href="/admin">Admin</a></p>' : '';
  return page(
    'Your apps',
    `<div class="who">${avatar}<div><h1>${esc(user.name || user.email)}</h1><p>${esc(user.email)}</p></div></div>
     <div class="card"><h2>Your apps</h2>${list}${groups}</div>${adminLink}${signOutForm()}`,
    200,
    { 'set-cookie': hintCookie(env, true) ?? '' },
  );
}

/** /admin and below: signed-in admins only; changes only from our own pages. */
async function admin(r: Req): Promise<Response> {
  const { request, deps } = r;
  const url = new URL(request.url);
  const user = await currentUser(authOf(deps), r);
  if (!user) {
    if (request.method === 'GET') return redirect(`/login?${new URLSearchParams({ return: url.pathname + url.search })}`);
    return page('Sign in', '<h1>Please sign in</h1><p><a href="/login?return=/admin">Sign in</a> and try again.</p>', 401);
  }
  if (!user.isAdmin) return page('Admins only', '<h1>Admins only</h1><p><a href="/">Back to your apps</a></p>', 403);
  if (request.method !== 'GET' && request.method !== 'HEAD' && !isSameOrigin(request, deps.env)) {
    return page('Forbidden', '<h1>Forbidden</h1>', 403);
  }
  return handleAdmin(request, { env: deps.env, registry: deps.registry, now: deps.now }, user);
}

export async function handleRequest(request: Request, deps: Deps): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path.startsWith('/api/auth/')) {
    if (!PUBLIC_AUTH_PATHS.has(path)) return page('Not found', '<h1>Not found</h1>', 404);
    const res = await authOf(deps).handler(request);
    // Better Auth's own responses get the same headers as our pages (CSP, no framing, no caching).
    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v);
    return out;
  }
  if (path === '/.well-known/jwks.json') {
    return json(publicJwks(deps.env), { 'cache-control': 'public, max-age=300', 'access-control-allow-origin': '*' });
  }
  const method = request.method;
  const route =
    path === '/authorize' && method === 'GET' ? authorize
    : path === '/login' && method === 'GET' ? login
    : path === '/logout' && (method === 'GET' || method === 'POST') ? logout
    : path === '/' && method === 'GET' ? home
    : path === '/admin' || path.startsWith('/admin/') ? admin
    : null;
  if (route) {
    const r: Req = { request, deps, cookies: [] };
    const res = await route(r);
    // Refreshed session cookie first, so a logout's clearing cookie (later) wins.
    if (r.cookies.length) {
      const later = res.headers.getSetCookie();
      res.headers.delete('set-cookie');
      for (const c of [...r.cookies, ...later]) res.headers.append('set-cookie', c);
    }
    return res;
  }
  if (['/authorize', '/login', '/logout', '/'].includes(path)) {
    return new Response('Method not allowed', { status: 405, headers: SECURITY_HEADERS });
  }
  return page('Not found', '<h1>Not found</h1>', 404);
}

// ---------- RPC (gate only) ----------

export async function exchangeCode(deps: Deps, code: unknown, slug: unknown): Promise<ExchangeResult | null> {
  if (typeof code !== 'string' || typeof slug !== 'string') return null;
  const app = findApp(deps.registry, slug);
  if (!app) return null;
  const now = nowOf(deps);
  const ticket = await consumeTicket(deps.env.DB, 'code', code, app.slug, now);
  if (!ticket?.userId) return null;
  const user = await loadUser(deps.env.DB, ticket.userId);
  if (!user) return null;
  const subject = await loadSubject(deps.env.DB, user);
  if (!canAccess(subject, app)) return null;
  const webeckeUser: WebeckeUser = {
    id: user.id,
    email: user.email,
    name: (user.name || user.email).slice(0, 100),
    picture: safePicture(user.image),
    groups: subject.groups,
    role: subject.isAdmin || subject.adminGrants.includes(app.slug) ? 'admin' : 'member',
  };
  const token = await signUserToken(webeckeUser, {
    issuer: deps.env.ACCOUNT_ORIGIN,
    audience: app.slug,
    privateKey: signingKey(deps.env),
    now: new Date(now),
  });
  return { token, expiresAt: Math.floor(now / 1000) + TOKEN_TTL_SECONDS, user: webeckeUser };
}

export async function createLogoutTicket(deps: Deps, slug: unknown, returnPath: unknown): Promise<string | null> {
  if (typeof slug !== 'string') return null;
  const app = findApp(deps.registry, slug);
  if (!app) return null;
  return createTicket(deps.env.DB, {
    kind: 'logout',
    app: app.slug,
    returnTo: safeReturnPath(typeof returnPath === 'string' ? returnPath : '/'),
    ttlMs: LOGOUT_TICKET_TTL_MS,
    now: nowOf(deps),
  });
}
