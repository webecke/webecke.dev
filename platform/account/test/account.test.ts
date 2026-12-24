/// <reference types="vite/client" />
import { AVATARS, legacyAvatar } from '../src/avatars';
import headerRules from '../public/_headers?raw';
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { TOKEN_TTL_SECONDS, localKeys, signRenewal, verifyUserToken } from '@webecke/sdk/token';
import { createLogoutTicket, exchangeCode, renewPass } from '../src/app';
import { consumeTicket, createTicket } from '../src/data';
import { publicJwks, signingKey } from '../src/keys';
import { call, deps, location, ORIGIN, setCookies, signedInUser, STATE } from './helpers';

const authorizePath = (app: string, extra: Record<string, string> = {}) =>
  `/authorize?${new URLSearchParams({ app, state: STATE, ...extra })}`;

async function codeFor(cookie: string, app: string): Promise<string> {
  const res = await call(authorizePath(app), { cookie });
  expect(res.status).toBe(302);
  const loc = location(res);
  const code = loc.searchParams.get('code');
  if (!code) throw new Error(`no code: ${loc}`);
  return code;
}

describe('GET /authorize', () => {
  it('rejects unknown apps, bad state, and bad prompt values', async () => {
    expect((await call(authorizePath('nope'))).status).toBe(400);
    expect((await call('/authorize?app=recipes&state=short')).status).toBe(400);
    expect((await call('/authorize?app=recipes')).status).toBe(400);
    expect((await call(authorizePath('recipes', { prompt: 'login' }))).status).toBe(400);
  });

  it('sends a signed-out person to Google, then back to /authorize', async () => {
    const res = await call(authorizePath('recipes'));
    expect(res.status).toBe(302);
    const google = location(res);
    expect(google.origin).toBe('https://accounts.google.com');
    expect(google.searchParams.get('client_id')).toBe(env.GOOGLE_CLIENT_ID);
    expect(google.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback/google`);
    // Better Auth's OAuth state cookie comes along.
    expect(setCookies(res).some((c) => /state/i.test(c))).toBe(true);
  });

  it('with prompt=none and no session, returns login_required to the app without going to Google', async () => {
    const res = await call(authorizePath('blog', { prompt: 'none' }));
    const loc = location(res);
    expect(loc.origin).toBe('https://blog.webecke.dev');
    expect(loc.pathname).toBe('/_webecke/callback');
    expect(loc.searchParams.get('error')).toBe('login_required');
    expect(loc.searchParams.get('state')).toBe(STATE);
    expect(loc.searchParams.get('code')).toBeNull();
    // Clears the stale signed-in hint.
    expect(setCookies(res).some((c) => c.startsWith('webecke_signed_in=;') && c.includes('Max-Age=0'))).toBe(true);
  });

  it('gives a family member a one-time code for a family app', async () => {
    const { cookie } = await signedInUser({ groups: ['family'] });
    const res = await call(authorizePath('recipes'), { cookie });
    const loc = location(res);
    expect(loc.origin).toBe('https://recipes.webecke.dev');
    expect(loc.pathname).toBe('/_webecke/callback');
    expect(loc.searchParams.get('state')).toBe(STATE);
    expect(loc.searchParams.get('code')).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const hint = setCookies(res).find((c) => c.startsWith('webecke_signed_in=1'));
    expect(hint).toContain('Domain=webecke.dev');
    expect(hint).toContain('HttpOnly');
    expect(hint).toContain('Secure');
  });

  it('shows a no-access page (not a code) to someone outside the app’s groups', async () => {
    const { cookie } = await signedInUser({ groups: ['friends'] });
    const res = await call(authorizePath('recipes'), { cookie });
    expect(res.status).toBe(403);
    expect(res.headers.get('location')).toBeNull();
    const html = await res.text();
    expect(html).toContain('access to Recipes');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });

  it('with prompt=none and no access, returns access_denied', async () => {
    const { cookie } = await signedInUser();
    const res = await call(authorizePath('recipes', { prompt: 'none' }), { cookie });
    expect(location(res).searchParams.get('error')).toBe('access_denied');
  });

  it('lets anyone signed in into public apps, friends into friends apps, and grants into anything', async () => {
    const nobody = await signedInUser();
    expect(location(await call(authorizePath('blog'), { cookie: nobody.cookie })).searchParams.get('code')).toBeTruthy();
    const friend = await signedInUser({ groups: ['friends'] });
    expect(location(await call(authorizePath('board'), { cookie: friend.cookie })).searchParams.get('code')).toBeTruthy();
    const granted = await signedInUser({ grants: [{ app: 'secret' }] });
    expect(location(await call(authorizePath('secret'), { cookie: granted.cookie })).searchParams.get('code')).toBeTruthy();
    expect((await call(authorizePath('secret'), { cookie: friend.cookie })).status).toBe(403);
  });

  it('ignores a forged session cookie', async () => {
    const { cookieName } = await signedInUser({ groups: ['family'] });
    const res = await call(authorizePath('recipes', { prompt: 'none' }), { cookie: `${cookieName}=forged.c2lnbmF0dXJl` });
    expect(location(res).searchParams.get('error')).toBe('login_required');
  });
});

describe('exchangeCode (gate RPC)', () => {
  it('swaps a code for a token the SDK accepts, once', async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    const code = await codeFor(cookie, 'recipes');
    const result = await exchangeCode(deps(), code, 'recipes');
    expect(result).not.toBeNull();
    expect(result!.user).toMatchObject({ id: user.id, email: user.email, groups: ['family'], role: 'member' });

    const verified = await verifyUserToken(result!.token, { issuer: ORIGIN, audience: 'recipes', keys: localKeys(publicJwks(env)) });
    expect(verified).toMatchObject({ ok: true, user: result!.user, expiresAt: result!.expiresAt });
    const lifetime = result!.expiresAt - Math.floor(Date.now() / 1000);
    expect(lifetime).toBeGreaterThan(TOKEN_TTL_SECONDS - 60);
    expect(lifetime).toBeLessThanOrEqual(30 * 60);

    expect(await exchangeCode(deps(), code, 'recipes')).toBeNull();
  });

  it('refuses a code for a different app', async () => {
    const { cookie } = await signedInUser({ groups: ['family'] });
    const code = await codeFor(cookie, 'recipes');
    expect(await exchangeCode(deps(), code, 'board')).toBeNull();
    // ...and a failed attempt for the wrong app doesn't burn it.
    expect(await exchangeCode(deps(), code, 'recipes')).not.toBeNull();
  });

  it('refuses expired codes', async () => {
    const { cookie } = await signedInUser({ groups: ['family'] });
    const code = await codeFor(cookie, 'recipes');
    expect(await exchangeCode(deps({ now: () => Date.now() + 61_000 }), code, 'recipes')).toBeNull();
  });

  it('refuses if access was removed after the code was issued', async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    const code = await codeFor(cookie, 'recipes');
    await env.DB.prepare('delete from "user_groups" where "userId" = ?').bind(user.id).run();
    expect(await exchangeCode(deps(), code, 'recipes')).toBeNull();
  });

  it('rejects junk input without throwing', async () => {
    for (const [c, a] of [[undefined, 'recipes'], ['x', 'recipes'], ['a'.repeat(43), 'recipes'], ['a'.repeat(43), 'nope'], [{}, []]]) {
      expect(await exchangeCode(deps(), c, a)).toBeNull();
    }
  });

  it('makes admins admin everywhere, and app-admin grants admin for that app only', async () => {
    const admin = await signedInUser({ email: 'admin@example.com' });
    const a = await exchangeCode(deps(), await codeFor(admin.cookie, 'recipes'), 'recipes');
    expect(a!.user.role).toBe('admin');
    // ADMIN_EMAILS sign-ups land in family automatically.
    expect(a!.user.groups).toEqual(['family']);

    const appAdmin = await signedInUser({ groups: ['family'], grants: [{ app: 'board', role: 'admin' }] });
    expect((await exchangeCode(deps(), await codeFor(appAdmin.cookie, 'board'), 'board'))!.user.role).toBe('admin');
    expect((await exchangeCode(deps(), await codeFor(appAdmin.cookie, 'recipes'), 'recipes'))!.user.role).toBe('member');
  });
});

describe('renewPass (gate RPC)', () => {
  const keys = () => localKeys(publicJwks(env));
  const DAY = 24 * 60 * 60 * 1000;
  /** Sign in and get a pass for the app, with its renewal. */
  async function pass(opts: Parameters<typeof signedInUser>[0], app = 'recipes') {
    const person = await signedInUser(opts);
    const result = (await exchangeCode(deps(), await codeFor(person.cookie, app), app))!;
    return { ...person, token: result.token, renewal: result.renewal!.token, result };
  }

  it('passes name the sign-in they came from, and come with a 7-day renewal', async () => {
    const { session, result } = await pass({ groups: ['family'] });
    expect(await verifyUserToken(result.token, { issuer: ORIGIN, audience: 'recipes', keys: keys() })).toMatchObject({ ok: true, sessionId: session.id });
    expect(result.sessionId).toBe(session.id);
    const lifetime = result.renewal!.expiresAt - Math.floor(Date.now() / 1000);
    expect(lifetime).toBeGreaterThan(7 * 24 * 3600 - 60);
    expect(lifetime).toBeLessThanOrEqual(7 * 24 * 3600);
  });

  it('gives a fresh pass with current groups while the sign-in is on', async () => {
    const { user, session, renewal } = await pass({ groups: ['family'] });
    await env.DB.prepare('insert into "user_groups" ("userId", "groupName") values (?, ?)').bind(user.id, 'friends').run();
    const fresh = await renewPass(deps(), renewal, 'recipes');
    expect(fresh!.user.groups).toEqual(['family', 'friends']);
    const verified = await verifyUserToken(fresh!.token, { issuer: ORIGIN, audience: 'recipes', keys: keys() });
    expect(verified).toMatchObject({ ok: true, sessionId: session.id });
  });

  it('works long after the pass ran out, and starts the 7 days again', async () => {
    const { renewal } = await pass({ groups: ['family'] });
    const later = await renewPass(deps({ now: () => Date.now() + 6 * DAY }), renewal, 'recipes');
    expect(later).not.toBeNull();
    expect(await renewPass(deps({ now: () => Date.now() + 12 * DAY }), later!.renewal!.token, 'recipes')).not.toBeNull();
  });

  it('says no after 7 days unused, though the sign-in is still on', async () => {
    const { renewal } = await pass({ groups: ['family'] });
    expect(await renewPass(deps({ now: () => Date.now() + 7 * DAY + 5 * 60_000 }), renewal, 'recipes')).toBeNull();
  });

  it('says no once they sign out', async () => {
    const { cookie, renewal } = await pass({ groups: ['family'] });
    expect((await call('/logout', { method: 'POST', cookie, headers: { origin: ORIGIN } })).status).toBe(303);
    expect(await renewPass(deps(), renewal, 'recipes')).toBeNull();
  });

  it('says no once the sign-in expires, however fresh the renewal', async () => {
    const { user, session } = await pass({ groups: ['family'] });
    const now = Date.now() + 31 * DAY;
    const fresh = await signRenewal(
      { userId: user.id, sessionId: session.id },
      { issuer: ORIGIN, audience: 'recipes', privateKey: signingKey(env), now: new Date(now) },
    );
    expect(await renewPass(deps({ now: () => now }), fresh, 'recipes')).toBeNull();
  });

  it('says no once access is gone', async () => {
    const { user, renewal } = await pass({ groups: ['family'] });
    await env.DB.prepare('delete from "user_groups" where "userId" = ?').bind(user.id).run();
    expect(await renewPass(deps(), renewal, 'recipes')).toBeNull();
  });

  it('only works for its own app, and a pass can’t stand in for it', async () => {
    const { token, renewal } = await pass({ groups: ['family'] });
    expect(await renewPass(deps(), renewal, 'blog')).toBeNull();
    expect(await renewPass(deps(), token, 'recipes')).toBeNull();
    expect(await renewPass(deps(), renewal, 'recipes')).not.toBeNull();
  });

  it('won’t lend one person’s sign-in to another', async () => {
    const a = await pass({ groups: ['family'] });
    const b = await signedInUser({ groups: ['family'] });
    const mixed = await signRenewal(
      { userId: b.user.id, sessionId: a.session.id },
      { issuer: ORIGIN, audience: 'recipes', privateKey: signingKey(env) },
    );
    expect(await renewPass(deps(), mixed, 'recipes')).toBeNull();
  });

  it('rejects junk without throwing', async () => {
    const { renewal } = await pass({ groups: ['family'] });
    for (const [r, a] of [[renewal, 'nope'], ['', 'recipes'], ['x'.repeat(5000), 'recipes'], ['a.b.c', 'recipes'], [undefined, 'recipes'], [renewal, null], [{}, []]]) {
      expect(await renewPass(deps(), r, a)).toBeNull();
    }
  });
});

describe('sign-up', () => {
  it('applies group memberships added by email before the first sign-in', async () => {
    await env.DB.prepare('insert into "pending_memberships" ("email", "groupName") values (?, ?), (?, ?)')
      .bind('cousin@example.com', 'family', 'cousin@example.com', 'friends')
      .run();
    const { user } = await signedInUser({ email: 'Cousin@Example.com' });
    const groups = await env.DB.prepare('select "groupName" from "user_groups" where "userId" = ? order by 1').bind(user.id).all();
    expect(groups.results.map((r) => r.groupName)).toEqual(['family', 'friends']);
    const left = await env.DB.prepare('select count(*) as n from "pending_memberships" where "email" = ?').bind('cousin@example.com').first();
    expect(left!.n).toBe(0);
    expect(user.email).toBe('cousin@example.com');
  });

  it('does not keep Google tokens', async () => {
    const { user } = await signedInUser();
    const row = await env.DB.prepare('select "accessToken", "refreshToken", "idToken" from "account" where "userId" = ?').bind(user.id).first();
    expect(row).toEqual({ accessToken: null, refreshToken: null, idToken: null });
  });

  it('gives new accounts no groups', async () => {
    const { user } = await signedInUser();
    const groups = await env.DB.prepare('select count(*) as n from "user_groups" where "userId" = ?').bind(user.id).first();
    expect(groups!.n).toBe(0);
  });
});

describe('logout', () => {
  it('a gate logout ticket ends the session and returns to the app', async () => {
    const { cookie, session } = await signedInUser({ groups: ['family'] });
    const ticket = await createLogoutTicket(deps(), 'recipes', '/list?x=1');
    expect(ticket).toBeTruthy();
    const res = await call(`/logout?ticket=${ticket}`, { cookie });
    expect(res.status).toBe(302);
    expect(location(res).href).toBe('https://recipes.webecke.dev/list?x=1');
    const cookies = setCookies(res);
    expect(cookies.some((c) => c.startsWith('webecke_signed_in=;'))).toBe(true);
    const row = await env.DB.prepare('select count(*) as n from "session" where "token" = ?').bind(session.token).first();
    expect(row!.n).toBe(0);
    // Single use: a replay just shows the confirm page.
    const again = await call(`/logout?ticket=${ticket}`, { cookie });
    expect(again.status).toBe(200);
  });

  it('logout tickets sanitize the return path', async () => {
    const ticket = await createLogoutTicket(deps(), 'recipes', '//evil.example/x');
    const res = await call(`/logout?ticket=${ticket}`);
    expect(location(res).href).toBe('https://recipes.webecke.dev/');
    expect(await createLogoutTicket(deps(), 'nope', '/')).toBeNull();
  });

  it('GET /logout without a ticket only shows a confirm page', async () => {
    const { cookie, session } = await signedInUser();
    const res = await call('/logout', { cookie });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('method="post"');
    const row = await env.DB.prepare('select count(*) as n from "session" where "token" = ?').bind(session.token).first();
    expect(row!.n).toBe(1);
  });

  it('POST /logout works same-origin and is refused cross-site', async () => {
    const { cookie, session } = await signedInUser();
    const cross = await call('/logout', { method: 'POST', cookie, headers: { origin: 'https://evil.example' } });
    expect(cross.status).toBe(403);
    const noOrigin = await call('/logout', { method: 'POST', cookie, headers: { 'sec-fetch-site': 'cross-site' } });
    expect(noOrigin.status).toBe(403);
    const sub = await call('/logout', { method: 'POST', cookie, headers: { origin: 'https://recipes.webecke.dev' } });
    expect(sub.status).toBe(403);
    const ok = await call('/logout', { method: 'POST', cookie, headers: { origin: ORIGIN } });
    expect(ok.status).toBe(303);
    const row = await env.DB.prepare('select count(*) as n from "session" where "token" = ?').bind(session.token).first();
    expect(row!.n).toBe(0);
  });
});

describe('tickets', () => {
  it('are stored hashed and used once, even under concurrency', async () => {
    const value = await createTicket(env.DB, { kind: 'code', app: 'recipes', userId: 'u', ttlMs: 60_000 });
    const stored = await env.DB.prepare('select "hash" from "auth_tickets" where "hash" = ?').bind(value).first();
    expect(stored).toBeNull();
    const results = await Promise.all(Array.from({ length: 10 }, () => consumeTicket(env.DB, 'code', value, 'recipes')));
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('a logout ticket is not a login code', async () => {
    const value = await createTicket(env.DB, { kind: 'logout', app: 'recipes', ttlMs: 60_000 });
    expect(await consumeTicket(env.DB, 'code', value, 'recipes')).toBeNull();
  });
});

describe('pages', () => {
  it('home lists only the apps you can open', async () => {
    const { cookie } = await signedInUser({ groups: ['friends'] });
    const html = await (await call('/', { cookie })).text();
    expect(html).toContain('https://board.webecke.dev/');
    expect(html).toContain('https://blog.webecke.dev/');
    expect(html).not.toContain('recipes.webecke.dev');
    expect(html).not.toContain('secret.webecke.dev');
  });

  it("home shows each app's icon, or the first letter of its name when it has none", async () => {
    const { cookie } = await signedInUser({ groups: ['family'] });
    const html = await (await call('/', { cookie })).text();
    // Recipes has an icon (the test registry says so); Board games doesn't.
    expect(html).toMatch(/href="https:\/\/recipes\.webecke\.dev\/"[^>]*><img src="\/app-icons\/recipes\.png" alt=""[^>]*data-app-icon/);
    expect(html).toMatch(/href="https:\/\/board\.webecke\.dev\/"[^>]*><span aria-hidden="true"[^>]*>B<\/span>/);
    expect(html).not.toContain('/app-icons/board.png');
    // Only PNGs from Account itself, never an app's SVG.
    expect(html).not.toMatch(/app-icons\/[^"]*\.svg/);
  });

  it('home escapes names', async () => {
    const { user, cookie } = await signedInUser();
    await env.DB.prepare('update "user" set "name" = ? where "id" = ?').bind('<script>alert(1)</script>', user.id).run();
    const html = await (await call('/', { cookie })).text();
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('&lt;script&gt;');
  });

  it('/login only returns to paths on this site', async () => {
    const { cookie } = await signedInUser();
    expect(location(await call('/login?return=//evil.example', { cookie })).href).toBe(`${ORIGIN}/`);
    expect(location(await call('/login?return=/x', { cookie })).href).toBe(`${ORIGIN}/x`);
  });

  it('unknown paths 404 and wrong methods 405', async () => {
    expect((await call('/nope')).status).toBe(404);
    expect((await call('/authorize', { method: 'POST' })).status).toBe(405);
  });
});

describe('the deployed Worker', () => {
  it('publishes only public keys', async () => {
    const res = await (exports as unknown as { default: Fetcher }).default.fetch(`${ORIGIN}/.well-known/jwks.json`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { keys: Record<string, unknown>[] };
    expect(body.keys).toHaveLength(1);
    expect(body.keys[0]).toMatchObject({ kty: 'OKP', crv: 'Ed25519', kid: 'test-key', alg: 'Ed25519', use: 'sig' });
    expect(body.keys[0]).not.toHaveProperty('d');
  });

  it('exposes the RPC entrypoint', async () => {
    const rpc = (exports as unknown as {
      AccountRPC: { exchangeCode(c: string, a: string): Promise<unknown>; renewPass(r: string, a: string): Promise<unknown> };
    }).AccountRPC;
    expect(await rpc.exchangeCode('a'.repeat(43), 'nope')).toBeNull();
    expect(await rpc.renewPass('missing', 'recipes')).toBeNull();
  });
});

describe('pages', () => {
  it('load only our own stylesheet and pictures (no inline styles or scripts)', async () => {
    const res = await call('/');
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("style-src 'self'");
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("img-src 'self';");
    expect(csp).toContain("font-src 'self';");
    const html = await res.text();
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<link rel="stylesheet" href="/app.css"/>');
    expect(html).toContain('<link rel="stylesheet" href="/fonts/fonts.css"/>');
    expect(html).toContain('/sherryl/waving.webp');
    expect(html).not.toMatch(/<script|style="/);
  });

  it("show everyone's own goat in the header, linking to the picker", async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    await env.DB.prepare('update "user" set "avatar" = \'astronaut\', "image" = ? where "id" = ?').bind('https://lh3.googleusercontent.com/a/photo', user.id).run();
    const html = await (await call('/', { cookie })).text();
    expect(html).toContain('src="/avatars/astronaut.webp"');
    expect(html).toContain('href="/picture"');
    expect(html).not.toContain('googleusercontent');
  });

  it("show the person's own goat on your apps, not Sherryl, linking to the picker", async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    await env.DB.prepare('update "user" set "avatar" = \'chill\' where "id" = ?').bind(user.id).run();
    const html = await (await call('/', { cookie })).text();
    expect(html).toMatch(/<a href="\/picture" aria-label="Change your picture" data-home-goat="true"[^>]*><span data-slot="avatar"[^>]*><img [^>]*src="\/avatars\/chill.webp"/);
    expect(html).not.toContain('data-pose="celebrating"');
    expect(html).not.toContain('data-flash');
  });

  it('animate Sherryl, with a still for people who reduce motion', async () => {
    const html = await (await call('/nope')).text();
    expect(html).toContain('data-pose="debugging"');
    expect(html).toContain('<source media="(prefers-reduced-motion: reduce)" srcSet="/sherryl/debugging.webp"/>');
    expect(html).toContain('src="/sherryl/animated/debugging.webp"');
  });
});

describe('avatars', () => {
  it('the old pick from the id gives each id the same goat every time, spread across all of them', () => {
    expect(legacyAvatar('u-123')).toBe(legacyAvatar('u-123'));
    const seen = new Set(Array.from({ length: 400 }, (_, i) => legacyAvatar(`user-${i}-${i * 7919}`)));
    expect(seen.size).toBe(AVATARS.length);
  });

  it('has a picture for every goat, and a still for every Sherryl pose', () => {
    const files = Object.keys(import.meta.glob('../public/**/*.webp'));
    for (const name of AVATARS) expect(files, name).toContain(`../public/avatars/${name}.webp`);
    for (const pose of ['waving', 'sleeping', 'error', 'family_logo', 'celebrating', 'debugging', 'thinking', 'waiting']) {
      expect(files, pose).toContain(`../public/sherryl/${pose}.webp`);
    }
    for (const pose of ['celebrating', 'debugging', 'thinking', 'waiting']) expect(files, pose).toContain(`../public/sherryl/animated/${pose}.webp`);
  });
});

describe('static file caching', () => {
  // The pictures keep their names when they're redrawn, so a browser must check for a
  // new version on every load (a cheap 304) rather than keep an old one for days.
  const cacheFor = (path: string) => headerRules.match(new RegExp(`^${path.replace(/[.*]/g, '\\$&')}\\n\\s+Cache-Control: (.+)$`, 'm'))?.[1];

  it('re-checks the stylesheet, Sherryl, the goats and the icons on every load', () => {
    for (const path of ['/app.css', '/sherryl/*', '/avatars/*', '/favicon.png', '/apple-touch-icon.png']) {
      expect(cacheFor(path), path).toBe('no-cache');
    }
    expect(headerRules).not.toMatch(/max-age/);
  });
});
