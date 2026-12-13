import { describe, expect, it, vi } from 'vitest';
import { USER_HEADER, type AppConfig, type WebeckeUser } from '../src/types';
import { DEV_PEOPLE, getUser, webeckeApp, type WebeckeContext, type WebeckeEnv } from '../src/worker';
import { resetKeyCache } from '../src/token';
import { ISSUER, mom, setupKeys } from './helpers';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const env: WebeckeEnv = { WEBECKE_ACCOUNT_URL: ISSUER };

async function makeApp(app: AppConfig) {
  const k = await setupKeys();
  const seen: { user: WebeckeUser | null; header: string | null }[] = [];
  const handler = webeckeApp({
    app,
    keys: k.keys,
    fetch(request: Request, _env: WebeckeEnv, c: WebeckeContext) {
      seen.push({ user: c.user, header: request.headers.get(USER_HEADER) });
      return new Response(c.user ? `hi ${c.user.name}` : 'hi stranger');
    },
  });
  const call = (url: string, headers: Record<string, string> = {}, e: WebeckeEnv = env) =>
    handler.fetch!(new Request(url, { headers }) as never, e, ctx);
  const post = (url: string, e: WebeckeEnv = env) =>
    handler.fetch!(new Request(url, { method: 'POST', headers: { origin: new URL(url).origin } }) as never, e, ctx);
  const crossPost = (url: string, e: WebeckeEnv = env) =>
    handler.fetch!(new Request(url, { method: 'POST', headers: { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' } }) as never, e, ctx);
  return { k, seen, call, post, crossPost };
}

describe('webeckeApp: group-only app', () => {
  it('says 503 (not 401) when a token arrives but the account keys can’t be loaded', async () => {
    const k = await setupKeys();
    const { JwksUnavailable } = await import('../src/token');
    const handler = webeckeApp({
      app: { slug: 'recipes' },
      keys: async () => {
        throw new JwksUnavailable('down');
      },
      fetch: () => new Response('should not run'),
    });
    const withToken = await handler.fetch!(new Request('https://recipes.webecke.dev/', { headers: { [USER_HEADER]: await k.sign() } }) as never, env, ctx);
    expect(withToken.status).toBe(503);
    const without = await handler.fetch!(new Request('https://recipes.webecke.dev/') as never, env, ctx);
    expect(without.status).toBe(401);
  });

  it('passes the verified user to the handler', async () => {
    const { k, seen, call } = await makeApp({ slug: 'recipes' });
    const res = await call('https://recipes.webecke.dev/', { [USER_HEADER]: await k.sign() });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('hi Mom');
    expect(seen[0].user).toEqual(mom);
  });

  it('removes the raw header before the app sees the request', async () => {
    const { k, seen, call } = await makeApp({ slug: 'recipes' });
    await call('https://recipes.webecke.dev/', { [USER_HEADER]: await k.sign() });
    expect(seen[0].header).toBeNull();
  });

  it('returns 401 without a token, before app code runs', async () => {
    const { seen, call } = await makeApp({ slug: 'recipes' });
    const res = await call('https://recipes.webecke.dev/');
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(seen).toHaveLength(0);
  });

  it('returns 401 for a spoofed plain-JSON header', async () => {
    const { seen, call } = await makeApp({ slug: 'recipes' });
    const res = await call('https://recipes.webecke.dev/', { [USER_HEADER]: JSON.stringify(mom) });
    expect(res.status).toBe(401);
    expect(seen).toHaveLength(0);
  });

  it("returns 401 for another app's token", async () => {
    const { k, call } = await makeApp({ slug: 'recipes' });
    const res = await call('https://recipes.webecke.dev/', { [USER_HEADER]: await k.sign(mom, { audience: 'budget' }) });
    expect(res.status).toBe(401);
  });

  it('lets anonymous visitors see publicPaths', async () => {
    const { seen, call } = await makeApp({ slug: 'recipes', publicPaths: ['/about'] });
    expect((await call('https://recipes.webecke.dev/about/team')).status).toBe(200);
    expect(seen[0].user).toBeNull();
    expect((await call('https://recipes.webecke.dev/admin')).status).toBe(401);
  });
});

describe('webeckeApp: public app', () => {
  it('lets anonymous visitors in with user = null', async () => {
    const { seen, call } = await makeApp({ slug: 'blog', access: 'public' });
    const res = await call('https://blog.webecke.dev/');
    expect(await res.text()).toBe('hi stranger');
    expect(seen[0].user).toBeNull();
  });

  it('treats a bad token as anonymous', async () => {
    const { call } = await makeApp({ slug: 'blog', access: 'public' });
    const res = await call('https://blog.webecke.dev/', { [USER_HEADER]: 'garbage' });
    expect(await res.text()).toBe('hi stranger');
  });

  it('passes signed-in users through', async () => {
    const { k, call } = await makeApp({ slug: 'blog', access: 'public' });
    const res = await call('https://blog.webecke.dev/', { [USER_HEADER]: await k.sign(mom, { audience: 'blog' }) });
    expect(await res.text()).toBe('hi Mom');
  });
});

describe('webeckeApp: /_webecke/*', () => {
  it('is 404 in production (the gate answers these)', async () => {
    const { k, seen, call } = await makeApp({ slug: 'recipes' });
    const res = await call('https://recipes.webecke.dev/_webecke/me', { [USER_HEADER]: await k.sign() });
    expect(res.status).toBe(404);
    expect(seen).toHaveLength(0);
  });
});

describe('webeckeApp: config', () => {
  it('refuses an invalid or reserved slug', () => {
    const fetch = () => new Response();
    expect(() => webeckeApp({ app: { slug: 'Not Valid' }, fetch })).toThrow(/slug/);
    expect(() => webeckeApp({ app: { slug: 'account' }, fetch })).toThrow(/slug/);
  });

  it('refuses bad access or publicPaths', () => {
    const fetch = () => new Response();
    expect(() => webeckeApp({ app: { slug: 'x', access: 'family' as never }, fetch })).toThrow(/access/);
    expect(() => webeckeApp({ app: { slug: 'x', publicPaths: ['/'] }, fetch })).toThrow(/publicPaths/);
    expect(() => webeckeApp({ app: { slug: 'x', publicPaths: '/about' as never }, fetch })).toThrow(/publicPaths/);
  });

  it('fails closed with a clear error for a bad WEBECKE_ACCOUNT_URL', async () => {
    const handler = webeckeApp({ app: { slug: 'recipes' }, fetch: () => new Response('in') });
    for (const url of ['', 'http://account.webecke.dev', 'https://account.webecke.dev/x']) {
      await expect(handler.fetch!(new Request('https://recipes.webecke.dev/') as never, { WEBECKE_ACCOUNT_URL: url }, ctx)).rejects.toThrow(/account URL/);
    }
  });
});

describe('dev mode', () => {
  const devEnv = (v: string): WebeckeEnv => ({ ...env, WEBECKE_DEV_USER: v });

  it('uses the dev user on localhost', async () => {
    const { seen, call } = await makeApp({ slug: 'recipes' });
    const res = await call('http://localhost:8787/', {}, devEnv('{"name":"Dallin"}'));
    expect(res.status).toBe(200);
    expect(seen[0].user).toMatchObject({ name: 'Dallin', groups: ['family'], role: 'member' });
  });

  it('treats requests from other websites as anonymous', async () => {
    const { seen, call } = await makeApp({ slug: 'blog', access: 'public' });
    const e = devEnv('me@example.com');
    await call('http://localhost:8787/api/delete', { 'sec-fetch-site': 'cross-site' }, e);
    await call('http://localhost:8787/api/delete', { origin: 'https://evil.example' }, e);
    await call('http://localhost:8787/api/delete', { origin: 'null' }, e);
    await call('http://localhost:8787/api/x', { 'sec-fetch-site': 'same-origin', origin: 'http://localhost:8787' }, e);
    await call('http://localhost:8787/api/x', { 'sec-fetch-site': 'none' }, e);
    // A same-origin form post from a no-referrer page.
    await call('http://localhost:8787/api/x', { 'sec-fetch-site': 'same-origin', origin: 'null' }, e);
    expect(seen.map((s) => s.user?.email ?? null)).toEqual([null, null, null, 'me@example.com', 'me@example.com', 'me@example.com']);
  });

  it('accepts a plain email', async () => {
    const { seen, call } = await makeApp({ slug: 'recipes' });
    await call('http://127.0.0.1:8787/', {}, devEnv('me@example.com'));
    expect(seen[0].user?.email).toBe('me@example.com');
  });

  it('is ignored on real hostnames even if the variable is set', async () => {
    const { seen, call } = await makeApp({ slug: 'recipes' });
    const res = await call('https://recipes.webecke.dev/', {}, devEnv('{"role":"admin"}'));
    expect(res.status).toBe(401);
    expect(seen).toHaveLength(0);
  });

  it('is ignored on localhost when the variable is not set', async () => {
    const { call } = await makeApp({ slug: 'recipes' });
    expect((await call('http://localhost:8787/')).status).toBe(401);
  });

  it('can be anonymous', async () => {
    const { seen, call } = await makeApp({ slug: 'blog', access: 'public' });
    await call('http://localhost:8787/', {}, devEnv('anonymous'));
    expect(seen[0].user).toBeNull();
  });

  it('serves /_webecke/me, login and logout locally', async () => {
    const { call, post: handlerPost, crossPost: handlerCrossPost } = await makeApp({ slug: 'recipes' });
    const e = devEnv('me@example.com');
    const me = await call('http://localhost:8787/_webecke/me', {}, e);
    expect((await me.json()) as unknown).toMatchObject({ user: { email: 'me@example.com' } });

    expect((await call('http://localhost:8787/_webecke/logout?return=/list', {}, e)).status).toBe(405);
    const crossSite = await handlerCrossPost('http://localhost:8787/_webecke/logout?return=/list', e);
    expect(crossSite.status).toBe(403);
    expect(crossSite.headers.get('set-cookie')).toBeNull();
    const out = await handlerPost('http://localhost:8787/_webecke/logout?return=/list', e);
    expect(out.status).toBe(303);
    expect(out.headers.get('location')).toBe('/list');
    const cookie = out.headers.get('set-cookie')!.split(';')[0];

    const meOut = await call('http://localhost:8787/_webecke/me', { cookie }, e);
    expect(await meOut.json()).toEqual({ user: null });

    const back = await call('http://localhost:8787/_webecke/login?return=https://evil.com', { cookie }, e);
    expect(back.headers.get('location')).toBe('/');
    expect(back.headers.get('set-cookie')).toMatch(/Max-Age=0/);
  });

  it('getUser inside a handler returns the user the wrapper verified', async () => {
    const k = await setupKeys();
    const results: unknown[] = [];
    const handler = webeckeApp({
      app: { slug: 'recipes' },
      keys: k.keys,
      async fetch(request, e) {
        results.push(await getUser(request, e, { slug: 'recipes' }, k.keys));
        return new Response();
      },
    });
    const req = new Request('https://recipes.webecke.dev/', { headers: { [USER_HEADER]: await k.sign() } });
    await handler.fetch!(req as never, env, ctx);
    expect(results).toEqual([mom]);
  });

  it("getUser's shortcut only applies to the app the wrapper verified", async () => {
    const k = await setupKeys();
    const results: unknown[] = [];
    const handler = webeckeApp({
      app: { slug: 'recipes' },
      keys: k.keys,
      async fetch(request, e) {
        results.push(await getUser(request, e, { slug: 'budget' }, k.keys));
        return new Response();
      },
    });
    const req = new Request('https://recipes.webecke.dev/', { headers: { [USER_HEADER]: await k.sign() } });
    await handler.fetch!(req as never, env, ctx);
    expect(results).toEqual([null]);
  });

  it('getUser returns the same result as the wrapper', async () => {
    const k = await setupKeys();
    const req = new Request('https://recipes.webecke.dev/', { headers: { [USER_HEADER]: await k.sign() } });
    expect(await getUser(req, env, { slug: 'recipes' }, k.keys)).toEqual(mom);
    expect(await getUser(req, env, { slug: 'budget' }, k.keys)).toBeNull();
  });
});

describe('remote keys default', () => {
  it('fetches keys from WEBECKE_ACCOUNT_URL', async () => {
    const k = await setupKeys();
    const fetchMock = vi.fn(async () => Response.json(k.jwks));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const handler = webeckeApp({ app: { slug: 'recipes' }, fetch: (_r, _e, c) => new Response(c.user?.name) });
      const req = new Request('https://recipes.webecke.dev/', { headers: { [USER_HEADER]: await k.sign() } });
      const res = await handler.fetch!(req as never, { WEBECKE_ACCOUNT_URL: ISSUER }, ctx);
      expect(await res.text()).toBe('Mom');
      expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(`${ISSUER}/.well-known/jwks.json`);
    } finally {
      vi.unstubAllGlobals();
      resetKeyCache();
    }
  });
});

describe('human check', () => {
  const app: AppConfig = { slug: 'guests', access: 'public', humanCheck: ['/api/sign'] };
  function make() {
    const seen: (string | null)[] = [];
    const handler = webeckeApp({
      app,
      fetch(request: Request) {
        seen.push(request.headers.get('x-webecke-human'));
        return new Response('saved');
      },
    });
    const send = (url: string, e: WebeckeEnv, headers: Record<string, string> = {}, method = 'POST') =>
      handler.fetch!(new Request(url, { method, headers: { 'sec-fetch-site': 'same-origin', ...headers } }) as never, e, ctx);
    return { seen, send };
  }
  const anon: WebeckeEnv = { WEBECKE_DEV_USER: 'anonymous' };
  const signedIn: WebeckeEnv = { WEBECKE_DEV_USER: 'dev@example.com' };
  const sign = 'http://localhost:8788/api/sign';

  it('locally, refuses an anonymous write without an answer, like the gate', async () => {
    const { seen, send } = make();
    const res = await send(sign, anon);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'human_check_failed' });
    expect(seen).toEqual([]);
  });

  it('locally, accepts any answer and hides it from the app', async () => {
    const { seen, send } = make();
    expect((await send(sign, anon, { 'x-webecke-human': 'XXXX.DUMMY.TOKEN.XXXX' })).status).toBe(200);
    expect(seen).toEqual([null]);
  });

  it('locally, people in a group, admins and reads skip it', async () => {
    const { seen, send } = make();
    expect((await send(sign, signedIn)).status).toBe(200);
    expect((await send(sign, { WEBECKE_DEV_USER: '{"email":"boss@example.com","groups":[],"role":"admin"}' })).status).toBe(200);
    expect((await send(sign, anon, {}, 'GET')).status).toBe(200);
    expect((await send('http://localhost:8788/api/other', anon)).status).toBe(200);
    expect(seen).toHaveLength(4);
  });

  it('locally, refuses a signed-in person with no group and no answer, like the gate', async () => {
    const { seen, send } = make();
    const stranger: WebeckeEnv = { WEBECKE_DEV_USER: '{"email":"new@example.com","groups":[]}' };
    const res = await send(sign, stranger);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'human_check_failed' });
    expect(seen).toEqual([]);
    expect((await send(sign, stranger, { 'x-webecke-human': 'XXXX.DUMMY.TOKEN.XXXX' })).status).toBe(200);
    expect(seen).toEqual([null]);
  });

  it('locally, /_webecke/human-check gives Cloudflare’s always-pass test key', async () => {
    const { send } = make();
    const res = await send('http://localhost:8788/_webecke/human-check', anon, {}, 'GET');
    expect(await res.json()).toEqual({ siteKey: '1x00000000000000000000AA' });
  });

  it('in production, leaves the check to the gate', async () => {
    const { seen, send } = make();
    expect((await send('https://guests.webecke.dev/api/sign', env)).status).toBe(200);
    expect(seen).toEqual([null]);
  });
});

describe('dev mode: people', () => {
  const e = (extra: WebeckeEnv = {}): WebeckeEnv => ({ ...env, WEBECKE_DEV_USER: '{"id":"dev:me","name":"Sam Example","email":"sam@example.com"}', ...extra });
  const people = async (res: Response) => ((await res.json()) as { people: { id: string; name: string }[] }).people;

  it('searches the example people by name or exact email, never yourself, with no emails in the answer', async () => {
    const { call, seen } = await makeApp({ slug: 'recipes' });
    const res = await call('http://localhost:8787/_webecke/people?q=example', {}, e());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const found = await people(res);
    expect(found.map((p) => p.name)).toEqual(DEV_PEOPLE.map((p) => p.name).sort());
    expect(JSON.stringify(found)).not.toContain('@');
    expect((await people(await call('http://localhost:8787/_webecke/people?q=RILEY', {}, e()))).map((p) => p.id)).toEqual(['dev:riley']);
    expect((await people(await call('http://localhost:8787/_webecke/people?q=jordan@example.com', {}, e()))).map((p) => p.id)).toEqual(['dev:jordan']);
    expect(await people(await call('http://localhost:8787/_webecke/people?q=jordan@', {}, e()))).toEqual([]);
    expect(await people(await call('http://localhost:8787/_webecke/people?q=Sam', {}, e()))).toEqual([]);
    expect(seen).toHaveLength(0);
  });

  it('looks people up by id, yourself included', async () => {
    const { call } = await makeApp({ slug: 'recipes' });
    const found = await people(await call('http://localhost:8787/_webecke/people?ids=dev:me,dev:alex,nobody', {}, e()));
    expect(found.map((p) => p.id)).toEqual(['dev:me', 'dev:alex']);
  });

  it('uses WEBECKE_DEV_PEOPLE when it’s set', async () => {
    const { call } = await makeApp({ slug: 'recipes' });
    const list = JSON.stringify([{ name: 'Grandma Jo', email: 'jo@example.com' }, { id: 'p2', name: 'Uncle Bo' }]);
    const found = await people(await call('http://localhost:8787/_webecke/people?q=jo', {}, e({ WEBECKE_DEV_PEOPLE: list })));
    expect(found).toEqual([{ id: 'dev:person-1', name: 'Grandma Jo', picture: null }]);
    await expect(call('http://localhost:8787/_webecke/people?q=jo', {}, e({ WEBECKE_DEV_PEOPLE: 'nope' }))).rejects.toThrow('WEBECKE_DEV_PEOPLE');
  });

  it('acts like the gate: signed-in, this site only, a search or a lookup, GET only', async () => {
    const { call, post } = await makeApp({ slug: 'recipes' });
    expect((await call('http://localhost:8787/_webecke/people?q=alex', {}, e({ WEBECKE_DEV_USER: 'anonymous' }))).status).toBe(401);
    expect((await call('http://localhost:8787/_webecke/people?q=alex', { 'sec-fetch-site': 'cross-site' }, e())).status).toBe(401);
    for (const q of ['', 'q=a', 'q=alex&ids=dev:alex']) {
      expect((await call(`http://localhost:8787/_webecke/people?${q}`, {}, e())).status, q).toBe(400);
    }
    expect((await post('http://localhost:8787/_webecke/people?q=alex', e())).status).toBe(405);
  });

  it('is 404 in production (the gate answers it)', async () => {
    const { call } = await makeApp({ slug: 'recipes' });
    expect((await call('https://recipes.webecke.dev/_webecke/people?q=alex', {}, e())).status).toBe(404);
  });
});
