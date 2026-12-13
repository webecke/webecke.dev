/**
 * Regression tests for the security review of the account service: cookie tossing,
 * account linking, sign-out forms, logout CSRF, session refresh, exposed routes.
 */
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAuth } from '../src/auth';
import { createLogoutTicket, exchangeCode } from '../src/app';
import { call, deps, location, ORIGIN, setCookies, signedInUser, STATE } from './helpers';

const authorizePath = (app: string) => `/authorize?${new URLSearchParams({ app, state: STATE })}`;

const b64u = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fakeIdToken = (claims: Record<string, unknown>) =>
  `${b64u({ alg: 'RS256', kid: 'k' })}.${b64u({
    iss: 'https://accounts.google.com',
    aud: env.GOOGLE_CLIENT_ID,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...claims,
  })}.sig`;

/** Mocks only Google's token endpoint; everything else is the real flow. */
function mockGoogle(claims: Record<string, unknown>) {
  const real = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      return Response.json({ access_token: 'at', id_token: fakeIdToken(claims), token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile' });
    }
    return real(input as RequestInfo, init);
  });
}
afterEach(() => vi.restoreAllMocks());

const cookiePairs = (setCookie: string[]) =>
  setCookie.map((c) => c.split(';')[0]!).filter((c) => !c.endsWith('=')).join('; ');
const hasSession = (res: Response) => setCookies(res).some((c) => c.includes('.session_token=') && !c.includes('Max-Age=0'));

async function googleSignIn(path: string, claims: Record<string, unknown>) {
  const start = await call(path);
  const google = location(start);
  expect(google.origin).toBe('https://accounts.google.com');
  mockGoogle(claims);
  const cb = await call(`/api/auth/callback/google?${new URLSearchParams({ code: 'google-code', state: google.searchParams.get('state')! })}`, {
    cookie: cookiePairs(setCookies(start)),
  });
  return { start, cb };
}

describe('Google sign-in (token endpoint mocked)', () => {
  it('creates the user and comes back to /authorize, with host-only __Host- cookies', async () => {
    const email = `new-${crypto.randomUUID().slice(0, 6)}@Example.com`;
    const { start, cb } = await googleSignIn(authorizePath('blog'), { sub: `sub-${crypto.randomUUID()}`, email, email_verified: true, name: 'New' });
    for (const c of [...setCookies(start), ...setCookies(cb)].filter((c) => c.includes('session_token') || c.includes('.state'))) {
      expect(c).toMatch(/^__Host-account\./);
      expect(c).toContain('Secure');
      expect(c).toContain('Path=/');
      expect(c).not.toMatch(/Domain=/i);
    }
    expect(cb.status).toBe(302);
    expect(location(cb).pathname).toBe('/authorize');
    const res = await call(`${location(cb).pathname}${location(cb).search}`, { cookie: cookiePairs(setCookies(cb)) });
    const r = await exchangeCode(deps(), location(res).searchParams.get('code')!, 'blog');
    expect(r!.user.email).toBe(email.toLowerCase());
  });

  it('refuses unverified Google emails', async () => {
    const { cb } = await googleSignIn(authorizePath('blog'), { sub: `sub-${crypto.randomUUID()}`, email: `u-${crypto.randomUUID().slice(0, 6)}@example.com`, email_verified: false });
    expect(hasSession(cb)).toBe(false);
  });

  it('does not link a different Google account that has the same email', async () => {
    const victim = await signedInUser({ groups: ['family'] });
    const { cb } = await googleSignIn(authorizePath('recipes'), { sub: `other-${crypto.randomUUID()}`, email: victim.user.email, email_verified: true });
    expect(hasSession(cb)).toBe(false);
    const n = await env.DB.prepare('select count(*) as n from "account" where "userId" = ?').bind(victim.user.id).first();
    expect(n!.n).toBe(1);
  });

  it('a session cookie planted under another name prefix is ignored', async () => {
    const attacker = await signedInUser({ groups: ['family'] });
    const tossed = attacker.cookie.replace(/^__Host-account\./, '__Secure-better-auth.');
    const res = await call(`${authorizePath('recipes')}&prompt=none`, { cookie: tossed });
    expect(location(res).searchParams.get('error')).toBe('login_required');
  });
});

describe('pending memberships', () => {
  it('are applied at the next sign-in if they were added after sign-up', async () => {
    const { user } = await signedInUser();
    await env.DB.prepare('insert into "pending_memberships" ("email", "groupName") values (?, ?)').bind(user.email, 'friends').run();
    const ctx = await createAuth(env).$context;
    await ctx.internalAdapter.createSession(user.id);
    const g = await env.DB.prepare('select "groupName" from "user_groups" where "userId" = ?').bind(user.id).all();
    expect(g.results.map((r) => r.groupName)).toEqual(['friends']);
  });
});

describe('sign-out forms', () => {
  it('accept Origin: null when Sec-Fetch-Site says same-origin (strict referrer policies)', async () => {
    const { cookie } = await signedInUser();
    const res = await call('/logout', { method: 'POST', cookie, headers: { origin: 'null', 'sec-fetch-site': 'same-origin' } });
    expect(res.status).toBe(303);
  });

  it('refuse Origin: null from another site, and requests with neither header', async () => {
    const { cookie } = await signedInUser();
    expect((await call('/logout', { method: 'POST', cookie, headers: { origin: 'null', 'sec-fetch-site': 'cross-site' } })).status).toBe(403);
    expect((await call('/logout', { method: 'POST', cookie })).status).toBe(403);
  });

  it('pages use a referrer policy that keeps Origin on same-origin forms', async () => {
    const res = await call('/logout');
    expect(res.headers.get('referrer-policy')).toBe('same-origin');
  });
});

describe('logout tickets', () => {
  it('arriving from another site only shows the confirm page', async () => {
    const { cookie, session } = await signedInUser();
    const ticket = await createLogoutTicket(deps(), 'recipes', '/');
    const res = await call(`/logout?ticket=${ticket}`, { cookie, headers: { 'sec-fetch-site': 'cross-site' } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('method="post"');
    const row = await env.DB.prepare('select count(*) as n from "session" where "token" = ?').bind(session.token).first();
    expect(row!.n).toBe(1);
  });

  it('work from the gate’s same-site redirect', async () => {
    const { cookie } = await signedInUser();
    const ticket = await createLogoutTicket(deps(), 'recipes', '/');
    const res = await call(`/logout?ticket=${ticket}`, { cookie, headers: { 'sec-fetch-site': 'same-site' } });
    expect(location(res).href).toBe('https://recipes.webecke.dev/');
  });
});

describe('session refresh', () => {
  it('sends the rolled-forward session cookie when our pages refresh the session', async () => {
    const { cookie, session, cookieName } = await signedInUser();
    const day = 24 * 60 * 60 * 1000;
    for (const path of ['/', authorizePath('blog')]) {
      // A session last refreshed two days ago.
      await env.DB.prepare('update "session" set "expiresAt" = ?, "updatedAt" = ? where "token" = ?')
        .bind(new Date(Date.now() + 28 * day).toISOString(), new Date(Date.now() - 2 * day).toISOString(), session.token)
        .run();
      const res = await call(path, { cookie });
      expect(setCookies(res).some((c) => c.startsWith(`${cookieName}=`) && /Max-Age=2592000/.test(c)), path).toBe(true);
    }
  });
});

describe('exposed routes', () => {
  it('only the Google callback and error page of Better Auth are reachable', async () => {
    const { cookie } = await signedInUser();
    const post = (path: string, body: unknown) =>
      call(path, { method: 'POST', cookie, headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    for (const path of ['/api/auth/update-user', '/api/auth/sign-up/email', '/api/auth/sign-in/email', '/api/auth/link-social', '/api/auth/sign-in/social']) {
      expect((await post(path, { name: 'x' })).status, path).toBe(404);
    }
    expect((await call('/api/auth/get-session', { cookie })).status).toBe(404);
    expect((await call('/api/auth/callback/google?state=x&code=y')).status).not.toBe(404);
  });
});

describe('token claims', () => {
  it("clamp long names, and use the person's goat as their picture, never their Google photo", async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    await env.DB.prepare('update "user" set "name" = ?, "image" = ? where "id" = ?').bind('x'.repeat(500), 'https://lh3.googleusercontent.com/a/photo', user.id).run();
    const res = await call(authorizePath('recipes'), { cookie });
    const r = await exchangeCode(deps(), location(res).searchParams.get('code')!, 'recipes');
    expect(r!.user.name).toHaveLength(100);
    const { avatar } = (await env.DB.prepare('select "avatar" from "user" where "id" = ?').bind(user.id).first<{ avatar: string }>())!;
    expect(r!.user.picture).toBe(`https://account.webecke.dev/avatars/${avatar}.webp`);
  });
});
