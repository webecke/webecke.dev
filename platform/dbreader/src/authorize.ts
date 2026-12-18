/**
 * Connecting Claude: the reader is Claude's OAuth server, and Account says who the person is.
 *
 * 1. GET /authorize: Claude sends the person here. The library checks the request (client,
 *    PKCE, resource); we also require it to come back to Claude (src/redirects.ts). Then the
 *    consent page.
 * 2. POST /authorize: they allowed it. Only now do we send them to
 *    account.webecke.dev/authorize?app=db, which signs them in and lets in only admins and
 *    the `dev` group.
 * 3. GET /_webecke/callback: Account sends them back with a one-time code. We swap it over
 *    RPC (exchangeDevCode), and finish: Claude gets its tokens, tied to that Account sign-in.
 *
 * The library binds each step to the browser that started it (a __Host- cookie), so a
 * consent form or a callback can't be forged from another site or replayed elsewhere.
 */
import { AuthorizationError, CimdFetchError, authorizationErrorRedirect, type AuthRequest } from '@cloudflare/workers-oauth-provider';
import { SCOPE, READER_ORIGIN, type Env, type Props } from './env';
import { consentPage, errorPage, homePage, notFoundPage } from './pages';
import { isAllowedRedirect } from './redirects';

/** Account's one-time codes: 32 random bytes, base64url. */
const CODE_RE = /^[A-Za-z0-9_-]{20,100}$/;

function redirect(location: string, headers: Headers = new Headers()): Response {
  headers.set('location', location);
  headers.set('cache-control', 'no-store');
  headers.set('referrer-policy', 'no-referrer');
  return new Response(null, { status: 302, headers });
}

/** A form POST from our own consent page (as well as the library's cookie check). */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin && origin !== 'null') return origin === READER_ORIGIN;
  const site = request.headers.get('sec-fetch-site');
  return site === null || site === 'same-origin';
}

/** Only Claude may receive this connection's tokens. */
function checkRedirect(request: AuthRequest): void {
  if (!isAllowedRedirect(request.redirectUri)) {
    // Not redirected: the address isn't trusted, so the error is shown here.
    throw new AuthorizationError('access_denied', { description: 'Only Claude can connect to the database reader.' });
  }
}

async function showConsent(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const authRequest = await oauth.parseAuthRequest(request);
  checkRedirect(authRequest);
  const details = await oauth.describeConsent(authRequest);
  const consent = await oauth.beginConsent(authRequest);
  return consentPage(details, consent.handle, consent.headers);
}

async function decide(request: Request, env: Env): Promise<Response> {
  if (!isSameOrigin(request)) return errorPage('That form didn’t come from this page.', 403);
  const oauth = env.OAUTH_PROVIDER;
  const form = await request.formData().catch(() => null);
  const handle = form?.get('handle');
  if (typeof handle !== 'string' || handle === '') return errorPage('That page expired.');
  if (form?.get('decision') !== 'approve') {
    const denied = await oauth.denyConsent(request, handle);
    return redirect(denied.redirectTo, denied.headers);
  }
  const approved = await oauth.approveConsent(request, handle, { scope: [SCOPE] });
  checkRedirect(approved.request);
  const { state, headers } = await oauth.beginUpstream(approved.request, { headers: approved.headers });
  const signIn = new URL('/authorize', env.ACCOUNT_ORIGIN);
  signIn.search = new URLSearchParams({ app: 'db', state }).toString();
  return redirect(signIn.toString(), headers);
}

async function callback(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  const url = new URL(request.url);
  const { request: original, headers } = await oauth.finishUpstream(request);
  const deny = (description: string) => redirect(authorizationErrorRedirect(original, 'access_denied', description), headers);
  if (url.searchParams.has('error')) return deny('Not signed in to webecke.dev as a developer.');
  const code = url.searchParams.get('code');
  if (!code || !CODE_RE.test(code)) return deny('Sign-in didn’t finish.');
  const access = await env.ACCOUNT.exchangeDevCode(code);
  // The OAuth library keeps userId in its storage keys, where ":" is a separator.
  if (!access || access.userId.includes(':')) return deny('Not signed in to webecke.dev as a developer.');
  const props: Props = { userId: access.userId, sessionId: access.sessionId };
  const { redirectTo } = await oauth.completeAuthorization({
    request: original,
    userId: access.userId,
    metadata: {},
    scope: [SCOPE],
    props,
  });
  return redirect(redirectTo, headers);
}

/** Everything that isn't the MCP endpoint or the library's own OAuth endpoints. */
export async function handlePages(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  try {
    if (pathname === '/authorize' && method === 'GET') return await showConsent(request, env);
    if (pathname === '/authorize' && method === 'POST') return await decide(request, env);
    if (pathname === '/_webecke/callback' && method === 'GET') return await callback(request, env);
    if (pathname === '/' && method === 'GET') return homePage();
    return notFoundPage();
  } catch (error) {
    // Redirect back to the client only when the library validated where to (see consent-page.md).
    if (error instanceof AuthorizationError && error.redirectTo && pathname === '/authorize' && method === 'GET') {
      return redirect(error.redirectTo);
    }
    if (error instanceof AuthorizationError) return errorPage(error.description ?? 'That didn’t work.');
    if (error instanceof CimdFetchError) return errorPage('This app couldn’t be checked. Try again in a minute.', 502);
    throw error;
  }
}
