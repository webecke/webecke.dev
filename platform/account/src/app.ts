/**
 * account.webecke.dev request handling and the gate's RPC methods.
 * See docs/platform-spec.md ("Login flow", "Account").
 */
import { avatarUrl } from './avatars';
import type { AppConfig, WebeckeUser } from '@webecke/sdk';
import { canAccess, isPublicApp, safeReturnPath } from '@webecke/sdk/access';
import { localKeys, RENEWAL_TTL_SECONDS, signRenewal, signUserToken, TOKEN_TTL_SECONDS, verifyRenewal } from '@webecke/sdk/token';
import { form, handleAdmin } from './admin';
import { createAuth, PUBLIC_AUTH_PATHS, SESSION_DAYS, type Auth } from './auth';
import { canUseDbReader, DB_READER, DB_READER_SLUG } from './dbreader';
import { cleanupTickets, consumeTicket, createTicket, loadSubject, loadUser, sessionIsLive, setAvatar, type AccountUser } from './data';
import { appUrl, type Env } from './env';
import { publicJwks, signingKey } from './keys';
import {
  adminsOnlyPage,
  badRequestPage,
  badSignInLinkPage,
  forbiddenPage,
  homePage,
  type Saved,
  noAccessPage,
  notFoundPage,
  notificationsPage,
  picturePage,
  pleaseSignInPage,
  SECURITY_HEADERS,
  signInPage,
  signInUnavailablePage,
  signOutConfirmPage,
} from './pages';
import { cleanDisplayName, findPeople as findVisiblePeople, isVisibility, parsePeopleRequest, saveProfile, type Visibility } from './people';
import { notificationsOf, notifyApp, turnOffApp } from './push';
import { findApp, type Registry } from './registry';
import type { ExchangeResult, FindPeopleResult } from './rpc-types';

export const CODE_TTL_MS = 60_000;
export const LOGOUT_TICKET_TTL_MS = 60_000;
/** Longer than any renewal we sign. */
const MAX_RENEWAL_LENGTH = 2048;
/** The gate's `state` value: opaque, URL-safe, 16–128 chars. */
const STATE_RE = /^[A-Za-z0-9_-]{16,128}$/;
const HINT_COOKIE = 'webecke_signed_in';

export interface Deps {
  env: Env;
  registry: Registry;
  ctx?: Pick<ExecutionContext, 'waitUntil'>;
  /** Injected in tests. */
  auth?: Auth;
  /** Injected in tests; defaults to env.PEOPLE_LIMIT. */
  peopleLimit?: RateLimit;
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
async function currentSignIn(auth: Auth, r: Req): Promise<{ user: AccountUser; sessionId: string } | null> {
  const { headers, response: session } = await auth.api.getSession({ headers: r.request.headers, returnHeaders: true });
  r.cookies.push(...headers.getSetCookie());
  if (!session) return null;
  const user = await loadUser(r.deps.env.DB, session.user.id);
  return user ? { user, sessionId: session.session.id } : null;
}

async function currentUser(auth: Auth, r: Req): Promise<AccountUser | null> {
  return (await currentSignIn(auth, r))?.user ?? null;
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
    return signInUnavailablePage();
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
  const slug = url.searchParams.get('app');
  // The database reader signs in here like an app, but by its own rule (src/dbreader.ts).
  const isDbReader = slug === DB_READER_SLUG;
  const app = isDbReader ? DB_READER : findApp(deps.registry, slug);
  const state = url.searchParams.get('state') ?? '';
  const prompt = url.searchParams.get('prompt');
  if (!app || !STATE_RE.test(state) || (prompt !== null && prompt !== 'none')) {
    return badSignInLinkPage();
  }
  const callback = (params: Record<string, string>) =>
    `${appUrl(env, app.slug)}/_webecke/callback?${new URLSearchParams(params)}`;

  const auth = authOf(deps);
  const signIn = await currentSignIn(auth, r);
  const user = signIn?.user;
  if (!signIn || !user) {
    if (prompt === 'none') return redirect(callback({ error: 'login_required', state }), [hintCookie(env, false)]);
    return startGoogleSignIn(auth, request, `/authorize?${url.searchParams}`);
  }

  const subject = await loadSubject(env.DB, user);
  if (!(isDbReader ? canUseDbReader(subject) : canAccess(subject, app))) {
    if (prompt === 'none') return redirect(callback({ error: 'access_denied', state }), [hintCookie(env, true)]);
    return noAccessPage(appName(app), user, { 'set-cookie': hintCookie(env, true) ?? '' });
  }

  const code = await createTicket(env.DB, {
    kind: 'code',
    app: app.slug,
    userId: user.id,
    sessionId: signIn.sessionId,
    ttlMs: CODE_TTL_MS,
    now: nowOf(deps),
  });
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
    if (!isSameOrigin(request, env)) return forbiddenPage();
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
  return signOutConfirmPage();
}

async function home(r: Req): Promise<Response> {
  const { request, deps } = r;
  const { env } = deps;
  const auth = authOf(deps);
  const user = await currentUser(auth, r);
  if (!user) {
    const error = new URL(request.url).searchParams.has('error');
    return signInPage({ error, headers: { 'set-cookie': hintCookie(env, false) ?? '' } });
  }
  const subject = await loadSubject(env.DB, user);
  const apps = deps.registry.apps
    .filter((app) => canAccess(subject, app))
    .sort((a, b) => Number(isPublicApp(a)) - Number(isPublicApp(b)) || appName(a).localeCompare(appName(b)))
    .map((app) => ({ name: appName(app), url: appUrl(env, app.slug), isPublic: isPublicApp(app), icon: app.icon ? `/app-icons/${app.slug}.png` : null }));
  const q = new URL(request.url).searchParams;
  const profileSaved = q.get('profile');
  const saved: Saved | null =
    q.get('picture') === 'saved' ? 'picture' : profileSaved === 'name' || profileSaved === 'visibility' ? profileSaved : null;
  const notifications = deps.registry.apps.some((app) => app.notify === true && canAccess(subject, app));
  return homePage({ user, apps, groups: subject.groups, saved, notifications, headers: { 'set-cookie': hintCookie(env, true) ?? '' } });
}

/**
 * /picture: pick your goat. GET shows them all; POST saves one, only from our own pages
 * and only a name on the AVATARS list, then goes back to your apps. Apps get it at the
 * gate's next pass re-check.
 */
async function picture(r: Req): Promise<Response> {
  const { request, deps } = r;
  if (request.method === 'POST' && !isSameOrigin(request, deps.env)) return forbiddenPage();
  const user = await currentUser(authOf(deps), r);
  if (!user) {
    if (request.method === 'GET') return redirect(`/login?${new URLSearchParams({ return: '/picture' })}`);
    return pleaseSignInPage('/picture');
  }
  if (request.method === 'GET') return picturePage({ user });
  const f = await form(request);
  if (!f || !(await setAvatar(deps.env.DB, user.id, f.get('avatar')))) {
    return badRequestPage('Pick one of the goats and try again.');
  }
  return redirect('/?picture=saved', [], 303);
}

/**
 * /notifications: the apps this person has notifications on for, on which kinds of
 * device, and a Turn off for each (POST, only from our own pages), which removes all
 * their devices for that app. Turning on happens only inside an app.
 */
async function notifications(r: Req): Promise<Response> {
  const { request, deps } = r;
  if (request.method === 'POST' && !isSameOrigin(request, deps.env)) return forbiddenPage();
  const user = await currentUser(authOf(deps), r);
  if (!user) {
    if (request.method === 'GET') return redirect(`/login?${new URLSearchParams({ return: '/notifications' })}`);
    return pleaseSignInPage('/notifications');
  }
  if (request.method === 'POST') {
    const f = await form(request);
    const app = notifyApp(deps.registry, f?.get('app'));
    if (!app) return badRequestPage();
    await turnOffApp(deps.env.DB, user.id, app.slug);
    return redirect(`/notifications?${new URLSearchParams({ off: app.slug })}`, [], 303);
  }
  const list = await notificationsOf(deps.env.DB, deps.registry, user.id);
  const off = notifyApp(deps.registry, new URL(request.url).searchParams.get('off'));
  return notificationsPage({
    user,
    apps: list.map(({ app, devices }) => ({
      slug: app.slug,
      name: appName(app),
      url: appUrl(deps.env, app.slug),
      icon: app.icon ? `/app-icons/${app.slug}.png` : null,
      devices,
    })),
    turnedOff: off ? appName(off) : null,
  });
}

/**
 * POST /profile: saves the name apps show, or who can find you, from the pop-ups on
 * "your apps" (each form sends only its own setting). Only from our own pages; then back
 * to your apps, which says it's saved. Apps get a new name at the gate's next pass
 * re-check; searches see changes straight away.
 */
async function profile(r: Req): Promise<Response> {
  const { request, deps } = r;
  if (!isSameOrigin(request, deps.env)) return forbiddenPage();
  const user = await currentUser(authOf(deps), r);
  if (!user) return pleaseSignInPage('/');
  const f = await form(request);
  const change: { displayName?: string | null; visibility?: Visibility } = {};
  if (f?.has('name')) {
    const displayName = cleanDisplayName(f.get('name'));
    if (displayName === undefined) return badRequestPage('Names can be up to 60 characters, without special invisible characters.');
    change.displayName = displayName;
  }
  if (f?.has('visibility')) {
    const visibility = f.get('visibility');
    if (!isVisibility(visibility)) return badRequestPage('Pick public or private and try again.');
    change.visibility = visibility;
  }
  if (!('displayName' in change) && !('visibility' in change)) return badRequestPage();
  if (!(await saveProfile(deps.env.DB, user.id, change))) return badRequestPage();
  return redirect(`/?profile=${'displayName' in change ? 'name' : 'visibility'}`, [], 303);
}

/** /admin and below: signed-in admins only; changes only from our own pages. */
async function admin(r: Req): Promise<Response> {
  const { request, deps } = r;
  const url = new URL(request.url);
  const user = await currentUser(authOf(deps), r);
  if (!user) {
    if (request.method === 'GET') return redirect(`/login?${new URLSearchParams({ return: url.pathname + url.search })}`);
    return pleaseSignInPage();
  }
  if (!user.isAdmin) return adminsOnlyPage(user);
  if (request.method !== 'GET' && request.method !== 'HEAD' && !isSameOrigin(request, deps.env)) {
    return forbiddenPage();
  }
  return handleAdmin(request, { env: deps.env, registry: deps.registry, now: deps.now }, user);
}

export async function handleRequest(request: Request, deps: Deps): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path.startsWith('/api/auth/')) {
    if (!PUBLIC_AUTH_PATHS.has(path)) return notFoundPage();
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
    : path === '/picture' && (method === 'GET' || method === 'POST') ? picture
    : path === '/notifications' && (method === 'GET' || method === 'POST') ? notifications
    : path === '/profile' && method === 'POST' ? profile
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
  if (['/authorize', '/login', '/logout', '/', '/picture', '/notifications', '/profile'].includes(path)) {
    return new Response('Method not allowed', { status: 405, headers: SECURITY_HEADERS });
  }
  return notFoundPage();
}

// ---------- RPC (the gate; the database reader's methods are in src/dbreader.ts) ----------

export async function exchangeCode(deps: Deps, code: unknown, slug: unknown): Promise<ExchangeResult | null> {
  if (typeof code !== 'string' || typeof slug !== 'string') return null;
  const app = findApp(deps.registry, slug);
  if (!app) return null;
  const ticket = await consumeTicket(deps.env.DB, 'code', code, app.slug, nowOf(deps));
  if (!ticket?.userId) return null;
  return issuePass(deps, ticket.userId, app, ticket.sessionId);
}

/**
 * A fresh pass for a renewal the gate holds, if the sign-in behind it is still on (not
 * signed out or expired) and the person still has access to the app. Null means drop
 * both. The gate asks about once a minute per person and app (TOKEN_RECHECK_SECONDS), so
 * signing out and group changes reach apps that fast, and when a pass has run out. The
 * pass alone is never enough: apps see it.
 */
export async function renewPass(deps: Deps, renewal: unknown, slug: unknown): Promise<ExchangeResult | null> {
  if (typeof renewal !== 'string' || typeof slug !== 'string') return null;
  if (renewal === '' || renewal.length > MAX_RENEWAL_LENGTH) return null;
  const app = findApp(deps.registry, slug);
  if (!app) return null;
  const claims = await verifyRenewal(renewal, {
    issuer: deps.env.ACCOUNT_ORIGIN,
    audience: app.slug,
    keys: localKeys(publicJwks(deps.env)),
    now: new Date(nowOf(deps)),
  });
  if (!claims) return null;
  if (!(await sessionIsLive(deps.env.DB, claims.sessionId, claims.userId, nowOf(deps)))) return null;
  return issuePass(deps, claims.userId, app, claims.sessionId);
}

/** A signed pass for this person and app with their current groups, or null if they no longer have access. */
async function issuePass(deps: Deps, userId: string, app: AppConfig, sessionId: string | null): Promise<ExchangeResult | null> {
  const now = nowOf(deps);
  const user = await loadUser(deps.env.DB, userId);
  if (!user) return null;
  const subject = await loadSubject(deps.env.DB, user);
  if (!canAccess(subject, app)) return null;
  const webeckeUser: WebeckeUser = {
    id: user.id,
    email: user.email,
    name: (user.name || user.email).slice(0, 100),
    // Everyone's picture is the webecke.dev goat they picked, not their Google photo.
    picture: safePicture(avatarUrl(deps.env.ACCOUNT_ORIGIN, user.avatar)),
    groups: subject.groups,
    role: subject.isAdmin || subject.adminGrants.includes(app.slug) ? 'admin' : 'member',
  };
  const signing = { issuer: deps.env.ACCOUNT_ORIGIN, audience: app.slug, privateKey: signingKey(deps.env), now: new Date(now) };
  const seconds = Math.floor(now / 1000);
  return {
    token: await signUserToken(webeckeUser, { ...signing, ...(sessionId ? { sessionId } : {}) }),
    expiresAt: seconds + TOKEN_TTL_SECONDS,
    user: webeckeUser,
    sessionId,
    renewal: sessionId
      ? { token: await signRenewal({ userId: user.id, sessionId }, signing), expiresAt: seconds + RENEWAL_TTL_SECONDS }
      : null,
  };
}

/**
 * An app's people search or lookup, for the person behind a pass the gate holds: only
 * while that sign-in is on and they can still open the app, and at most PEOPLE_LIMIT
 * a minute per person. What they can see is decided in src/people.ts.
 */
export async function findPeople(
  deps: Deps,
  sessionId: unknown,
  userId: unknown,
  slug: unknown,
  request: unknown,
): Promise<FindPeopleResult> {
  if (typeof sessionId !== 'string' || typeof userId !== 'string' || typeof slug !== 'string') return { ok: false, error: 'bad_request' };
  if (sessionId === '' || sessionId.length > 128 || userId === '' || userId.length > 128) return { ok: false, error: 'bad_request' };
  const app = findApp(deps.registry, slug);
  if (!app) return { ok: false, error: 'bad_request' };
  const parsed = parsePeopleRequest(request);
  if (!parsed) return { ok: false, error: 'bad_request' };
  if (!(await sessionIsLive(deps.env.DB, sessionId, userId, nowOf(deps)))) return { ok: false, error: 'signed_out' };
  const user = await loadUser(deps.env.DB, userId);
  if (!user || !canAccess(await loadSubject(deps.env.DB, user), app)) return { ok: false, error: 'signed_out' };
  const { success } = await (deps.peopleLimit ?? deps.env.PEOPLE_LIMIT).limit({ key: user.id });
  if (!success) return { ok: false, error: 'rate_limited' };
  return { ok: true, people: await findVisiblePeople(deps.env.DB, deps.env.ACCOUNT_ORIGIN, user.id, app, parsed) };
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
