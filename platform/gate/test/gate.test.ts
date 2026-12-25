import { env } from 'cloudflare:workers';
import type { WebeckeUser } from '@webecke/sdk';
import { generateSigningKey, JwksUnavailable, localKeys, signUserToken, type KeySource } from '@webecke/sdk/token';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { handleGate, type GateDeps, type Registry } from '../src/gate';
import { allowedAppSetCookie, stripGateCookies } from '../src/cookies';
import type { HumanVerifier } from '../src/human';
import type { FindPeopleResult, PushResult, PushStatusResult } from '@webecke/account/rpc';

const ACCOUNT = 'https://account.webecke.dev';
const registry: Registry = {
  apps: [
    { slug: 'recipes', name: 'Recipes', access: ['family'] },
    { slug: 'blog', name: 'Blog', access: 'public' },
    { slug: 'docs', name: 'Docs', access: ['family'], publicPaths: ['/about'] },
    { slug: 'guests', name: 'Guests', access: 'public', humanCheck: ['/api/sign'] },
    { slug: 'chores', name: 'Chores', access: ['family'], notify: true },
  ],
};
const mom: WebeckeUser = { id: 'u1', email: 'mom@example.com', name: 'Mom', picture: null, groups: ['family'], role: 'member' };

let privateJwk: Awaited<ReturnType<typeof generateSigningKey>>['privateJwk'];
let keys: KeySource;
beforeAll(async () => {
  const k = await generateSigningKey('k1');
  privateJwk = k.privateJwk;
  keys = localKeys({ keys: [k.publicJwk] });
});

const tokenFor = (audience: string, opts: { now?: Date; user?: WebeckeUser; sessionId?: string | null } = {}) =>
  signUserToken(opts.user ?? mom, {
    issuer: ACCOUNT,
    audience,
    privateKey: privateJwk,
    now: opts.now,
    ...(opts.sessionId === null ? {} : { sessionId: opts.sessionId ?? 'live' }),
  });

/** What Account answers with: a pass, and the renewal for the next one. */
const passFrom = async (app: string, user: WebeckeUser) => ({
  token: await tokenFor(app, { user }),
  expiresAt: Math.floor(Date.now() / 1000) + 1800,
  user,
  sessionId: 'live',
  renewal: { token: 'next-renewal', expiresAt: Math.floor(Date.now() / 1000) + 7 * 24 * 3600 },
});

interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

/** A stand-in for Turnstile: the answer says what Cloudflare would. */
const fakeHuman: HumanVerifier = async (answer) => {
  if (answer === 'good') return { ok: true, hostname: 'guests.webecke.dev' };
  if (answer === 'from-blog') return { ok: true, hostname: 'blog.webecke.dev' };
  if (answer === 'test-secret') return { ok: true, hostname: null };
  if (answer === 'cloudflare-down') return { ok: false, unavailable: true, codes: ['internal-error'] };
  if (answer === 'throws') throw new Error('timeout');
  return { ok: false, unavailable: false, codes: ['invalid-input-response'] };
};

function setup(
  over: {
    app?: (req: Request) => Response | Promise<Response>;
    keys?: KeySource;
    deployed?: boolean;
    human?: HumanVerifier | null;
    humanLimit?: GateDeps['humanLimit'];
    pushKey?: string;
  } = {},
) {
  const seen: Seen[] = [];
  const account = {
    exchangeCode: vi.fn(async (code: string, app: string) =>
      code === 'good-code' ? { ...(await passFrom(app, mom)), expiresAt: Math.floor(Date.now() / 1000) + 3600 } : null,
    ),
    createLogoutTicket: vi.fn(async () => 'ticket-123'),
    /** Account's people search: a query names what to answer, so tests can steer it. */
    findPeople: vi.fn(async (_sessionId: string, _userId: string, _app: string, request: { query: string } | { ids: string[] }): Promise<FindPeopleResult> => {
      const q = 'query' in request ? request.query : '';
      if (q === 'down') throw new Error('account unreachable');
      if (q === 'ended') return { ok: false, error: 'signed_out' };
      if (q === 'busy') return { ok: false, error: 'rate_limited' };
      if (q === 'x') return { ok: false, error: 'bad_request' };
      return { ok: true, people: [{ id: 'u2', name: 'Dad', picture: null }] };
    }),
    /** Account's notifications: an endpoint names what to answer, so tests can steer it. */
    pushOn: vi.fn(async (_s: string, _u: string, _app: string, body: { endpoint?: string }): Promise<PushResult> => pushAnswer(body.endpoint)),
    pushOff: vi.fn(async (_s: string, _u: string, _app: string, body: { endpoint: string } | { all: true }): Promise<PushResult> => pushAnswer('endpoint' in body ? body.endpoint : undefined)),
    pushStatus: vi.fn(async (_s: string, _u: string, _app: string, body: { endpoint?: string }): Promise<PushStatusResult> => {
      const r = pushAnswer(body.endpoint);
      return r.ok ? { ok: true, on: body.endpoint === 'mine', devices: [{ kind: 'apple' as const, thisDevice: body.endpoint === 'mine' }] } : r;
    }),
    /** Account's re-check: "live" is a renewal whose sign-in is still on, "down" can't be answered. */
    renewPass: vi.fn(async (renewal: string, app: string) => {
      if (renewal === 'down') throw new Error('account unreachable');
      if (renewal !== 'live') return null;
      return passFrom(app, { ...mom, groups: ['family', 'cousins'] });
    }),
  };
  const fetcher = {
    fetch: async (input: RequestInfo, init?: RequestInit) => {
      const req = new Request(input, init);
      seen.push({ url: req.url, method: req.method, headers: Object.fromEntries(req.headers), body: await req.text() });
      return over.app ? over.app(req) : new Response('app says hi', { headers: { 'content-type': 'text/plain' } });
    },
  } as unknown as Fetcher;
  const deps: GateDeps = {
    env: { ACCOUNT_ORIGIN: ACCOUNT, APP_URL_TEMPLATE: 'https://{slug}.webecke.dev', TURNSTILE_SITE_KEY: 'site-key', PUSH_PUBLIC_KEY: over.pushKey ?? 'BPUBLICKEY' },
    registry,
    account,
    keys: over.keys ?? keys,
    app: () => (over.deployed === false ? null : fetcher),
    human: over.human === undefined ? vi.fn(fakeHuman) : over.human,
    humanLimit: over.humanLimit,
  };
  const gate = (url: string, init: RequestInit & { cookie?: string; nav?: boolean } = {}) => {
    const headers = new Headers(init.headers);
    if (init.cookie) headers.set('cookie', init.cookie);
    if (init.nav) headers.set('sec-fetch-mode', 'navigate');
    return handleGate(new Request(url, { ...init, headers }), deps);
  };
  return { gate, seen, account, human: deps.human };
}

function pushAnswer(endpoint: string | undefined): PushResult {
  if (endpoint === 'down') throw new Error('account unreachable');
  if (endpoint === 'ended') return { ok: false, error: 'signed_out' };
  if (endpoint === 'bad') return { ok: false, error: 'bad_request' };
  return { ok: true };
}

const loc = (res: Response) => new URL(res.headers.get('location')!, 'https://x.invalid');
const cookiesOf = (res: Response) => res.headers.getSetCookie();
const cookie = (res: Response, name: string) => cookiesOf(res).find((c) => c.startsWith(`${name}=`));

/** Start a login and return the state + cookie the callback needs. */
async function beginLogin(gate: ReturnType<typeof setup>['gate'], url: string) {
  const res = await gate(url, { nav: true });
  const state = loc(res).searchParams.get('state')!;
  const stateCookie = cookie(res, '__Host-webecke-state')!.split(';')[0]!;
  return { res, state, stateCookie };
}

describe('hosts', () => {
  it('404s hosts that are not apps', async () => {
    const { gate, seen } = setup();
    expect((await gate('https://nope.webecke.dev/')).status).toBe(404);
    expect((await gate('https://recipes.webecke.dev.evil.example/')).status).toBe(404);
    expect(seen).toHaveLength(0);
  });
});

describe('group-only apps', () => {
  it('send a signed-out visitor to Account with a fresh state', async () => {
    const { gate, seen } = setup();
    const { res, state } = await beginLogin(gate, 'https://recipes.webecke.dev/list?x=1');
    expect(res.status).toBe(302);
    const to = loc(res);
    expect(to.origin + to.pathname).toBe(`${ACCOUNT}/authorize`);
    expect(to.searchParams.get('app')).toBe('recipes');
    expect(to.searchParams.has('prompt')).toBe(false);
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const sc = cookie(res, '__Host-webecke-state')!;
    expect(sc).toContain(`${state}.i.${encodeURIComponent('/list?x=1')}`);
    expect(sc).toMatch(/HttpOnly/);
    expect(sc).toMatch(/Secure/);
    expect(sc).toMatch(/Path=\//);
    expect(sc).toMatch(/Max-Age=600/);
    expect(sc).not.toMatch(/Domain/i);
    expect(seen).toHaveLength(0);
  });

  it('return 401 JSON (not a redirect) to fetch() calls', async () => {
    const { gate, seen } = setup();
    const res = await gate('https://recipes.webecke.dev/api/list', { headers: { 'sec-fetch-mode': 'cors' } });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'login_required' });
    expect(seen).toHaveLength(0);
  });

  it('forward a signed-in member with the token, minus gate cookies and forged headers', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('recipes');
    const res = await gate('https://recipes.webecke.dev/list', {
      cookie: `theme=dark; __Host-webecke=${token}; webecke_signed_in=1; __Host-webecke-silent=1; other=2`,
      headers: { 'x-webecke-user': 'forged', 'x-webecke-anything': 'x' },
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('app says hi');
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
    expect(seen[0]!.headers['x-webecke-anything']).toBeUndefined();
    expect(seen[0]!.headers.cookie).toBe('theme=dark; other=2');
  });

  it('forward POST bodies', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('recipes');
    await gate('https://recipes.webecke.dev/api/save', { method: 'POST', body: '{"a":1}', cookie: `__Host-webecke=${token}` });
    expect(seen[0]).toMatchObject({ method: 'POST', body: '{"a":1}' });
  });

  it('treat a token for another app, an expired token, or garbage as signed out (and clear it)', async () => {
    const { gate, seen } = setup();
    const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
    for (const t of [await tokenFor('blog'), await tokenFor('recipes', { now: old }), 'garbage']) {
      const res = await gate('https://recipes.webecke.dev/', { cookie: `__Host-webecke=${t}`, nav: true });
      expect(res.status).toBe(302);
      expect(loc(res).pathname).toBe('/authorize');
      expect(cookie(res, '__Host-webecke')).toMatch(/Max-Age=0/);
    }
    expect(seen).toHaveLength(0);
  });

  it('show 503 (and keep the cookie) when the account keys can’t be loaded', async () => {
    const down: KeySource = async () => {
      throw new JwksUnavailable('down');
    };
    const { gate, seen } = setup({ keys: down });
    const res = await gate('https://recipes.webecke.dev/', { cookie: `__Host-webecke=${await tokenFor('recipes')}`, nav: true });
    expect(res.status).toBe(503);
    expect(cookiesOf(res)).toHaveLength(0);
    expect(seen).toHaveLength(0);
  });

  it('let anyone see publicPaths, with the user if signed in', async () => {
    const { gate, seen } = setup();
    expect((await gate('https://docs.webecke.dev/about', { nav: true })).status).toBe(200);
    expect((await gate('https://docs.webecke.dev/about/team', { nav: true })).status).toBe(200);
    expect((await gate('https://docs.webecke.dev/aboutx', { nav: true })).status).toBe(302);
    expect((await gate('https://docs.webecke.dev/About', { nav: true })).status).toBe(302);
    expect(seen.map((s) => s.headers['x-webecke-user'])).toEqual([undefined, undefined]);
  });
});

describe('callback', () => {
  it('swaps the code for a token cookie and returns to where they were', async () => {
    const { gate, account } = setup();
    const { state, stateCookie } = await beginLogin(gate, 'https://recipes.webecke.dev/list?x=1');
    const res = await gate(`https://recipes.webecke.dev/_webecke/callback?code=good-code&state=${state}`, { cookie: stateCookie });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/list?x=1');
    expect(account.exchangeCode).toHaveBeenCalledWith('good-code', 'recipes');
    const tc = cookie(res, '__Host-webecke')!;
    expect(tc).toMatch(/HttpOnly/);
    expect(tc).toMatch(/Secure/);
    expect(tc).toMatch(/SameSite=Lax/);
    expect(Number(/Max-Age=(\d+)/.exec(tc)![1])).toBeGreaterThan(3500);
    expect(cookie(res, '__Host-webecke-state')).toMatch(/Max-Age=0/);
  });

  it('refuses a state that doesn’t match the cookie (login CSRF)', async () => {
    const { gate, account } = setup();
    const { stateCookie } = await beginLogin(gate, 'https://recipes.webecke.dev/');
    const other = 'A'.repeat(43);
    expect((await gate(`https://recipes.webecke.dev/_webecke/callback?code=good-code&state=${other}`, { cookie: stateCookie })).status).toBe(400);
    expect((await gate(`https://recipes.webecke.dev/_webecke/callback?code=good-code&state=${other}`)).status).toBe(400);
    expect(account.exchangeCode).not.toHaveBeenCalled();
  });

  it('shows an error page for a bad code', async () => {
    const { gate } = setup();
    const { state, stateCookie } = await beginLogin(gate, 'https://recipes.webecke.dev/');
    const res = await gate(`https://recipes.webecke.dev/_webecke/callback?code=bad&state=${state}`, { cookie: stateCookie });
    expect(res.status).toBe(403);
    expect(cookie(res, '__Host-webecke')).toBeUndefined();
  });

  it('only uses safe return paths', async () => {
    const { gate } = setup();
    const { state, stateCookie } = await beginLogin(gate, 'https://recipes.webecke.dev/_webecke/login?return=%2F%2Fevil.example%2Fx');
    const res = await gate(`https://recipes.webecke.dev/_webecke/callback?code=good-code&state=${state}`, { cookie: stateCookie });
    expect(res.headers.get('location')).toBe('/');
  });
});

describe('public apps', () => {
  it('forward anonymous visitors straight away', async () => {
    const { gate, seen } = setup();
    const res = await gate('https://blog.webecke.dev/post/1', { nav: true });
    expect(res.status).toBe(200);
    expect(seen[0]!.headers['x-webecke-user']).toBeUndefined();
  });

  it('check silently once when the signed-in hint is there', async () => {
    const { gate, seen } = setup();
    const res = await gate('https://blog.webecke.dev/post/1', { nav: true, cookie: 'webecke_signed_in=1' });
    expect(res.status).toBe(302);
    expect(loc(res).searchParams.get('prompt')).toBe('none');
    expect(cookie(res, '__Host-webecke-silent')).toMatch(/Max-Age=3600/);
    expect(cookie(res, '__Host-webecke-state')).toContain('.s.');
    // Already checked recently, or not a page load: just forward.
    expect((await gate('https://blog.webecke.dev/post/1', { nav: true, cookie: 'webecke_signed_in=1; __Host-webecke-silent=1' })).status).toBe(200);
    expect((await gate('https://blog.webecke.dev/api/x', { cookie: 'webecke_signed_in=1', headers: { 'sec-fetch-mode': 'cors' } })).status).toBe(200);
    expect(seen).toHaveLength(2);
  });

  it('a silent "not signed in" answer just carries on anonymously', async () => {
    const { gate } = setup();
    const res0 = await gate('https://blog.webecke.dev/post/1', { nav: true, cookie: 'webecke_signed_in=1' });
    const state = loc(res0).searchParams.get('state')!;
    const stateCookie = cookie(res0, '__Host-webecke-state')!.split(';')[0]!;
    const res = await gate(`https://blog.webecke.dev/_webecke/callback?error=login_required&state=${state}`, { cookie: stateCookie });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/post/1');
  });

  it('a silent answer with a lost state cookie doesn’t loop', async () => {
    const { gate } = setup();
    const res = await gate(`https://blog.webecke.dev/_webecke/callback?error=login_required&state=${'A'.repeat(43)}`);
    expect(res.status).toBe(302);
    expect(cookie(res, '__Host-webecke-silent')).toMatch(/Max-Age=3600/);
  });

  it('forward the signed-in user’s token', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('blog');
    await gate('https://blog.webecke.dev/', { nav: true, cookie: `__Host-webecke=${token}; webecke_signed_in=1` });
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
  });
});

describe('logout', () => {
  it('is POST only and same-origin only', async () => {
    const { gate, account } = setup();
    expect((await gate('https://recipes.webecke.dev/_webecke/logout')).status).toBe(405);
    for (const headers of <Record<string, string>[]>[
      { origin: 'https://evil.example' },
      { origin: 'https://blog.webecke.dev' },
      { origin: 'null', 'sec-fetch-site': 'same-site' },
      {},
    ]) {
      expect((await gate('https://recipes.webecke.dev/_webecke/logout', { method: 'POST', headers })).status).toBe(403);
    }
    expect(account.createLogoutTicket).not.toHaveBeenCalled();
  });

  it('clears the token and sends the browser to end the Account session', async () => {
    const { gate, account } = setup();
    for (const headers of <Record<string, string>[]>[{ origin: 'https://recipes.webecke.dev' }, { origin: 'null', 'sec-fetch-site': 'same-origin' }]) {
      const res = await gate('https://recipes.webecke.dev/_webecke/logout?return=/bye', { method: 'POST', headers });
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toBe(`${ACCOUNT}/logout?ticket=ticket-123`);
      expect(cookie(res, '__Host-webecke')).toMatch(/Max-Age=0/);
      expect(cookie(res, '__Host-webecke-silent')).toMatch(/Max-Age=3600/);
    }
    expect(account.createLogoutTicket).toHaveBeenCalledWith('recipes', '/bye');
  });

  it('still signs out of the app if Account is unreachable', async () => {
    const { gate, account } = setup();
    account.createLogoutTicket.mockRejectedValueOnce(new Error('down'));
    const res = await gate('https://recipes.webecke.dev/_webecke/logout?return=/bye', { method: 'POST', headers: { origin: 'https://recipes.webecke.dev' } });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('sign you out everywhere');
    expect(cookie(res, '__Host-webecke')).toMatch(/Max-Age=0/);
  });
});

describe('reserved paths', () => {
  it('/_webecke/me says who is signed in', async () => {
    const { gate } = setup();
    expect(await (await gate('https://recipes.webecke.dev/_webecke/me')).json()).toEqual({ user: null });
    const me = await gate('https://recipes.webecke.dev/_webecke/me', { cookie: `__Host-webecke=${await tokenFor('recipes')}` });
    expect(await me.json()).toEqual({ user: mom });
    expect(me.headers.get('cache-control')).toBe('no-store');
  });

  it('are never forwarded to the app', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('recipes');
    for (const path of ['/_webecke', '/_webecke/', '/_webecke/admin', '/_webecke/me/x']) {
      expect((await gate(`https://recipes.webecke.dev${path}`, { cookie: `__Host-webecke=${token}` })).status).toBe(404);
    }
    expect(seen).toHaveLength(0);
  });

  it('/_webecke/login goes straight back if already signed in', async () => {
    const { gate } = setup();
    const res = await gate('https://recipes.webecke.dev/_webecke/login?return=/x', { cookie: `__Host-webecke=${await tokenFor('recipes')}` });
    expect(res.headers.get('location')).toBe('/x');
  });
});

describe('app responses', () => {
  it('drop Set-Cookies with Domain= or gate cookie names', async () => {
    const { gate } = setup({
      app: () => {
        const h = new Headers();
        for (const c of ['a=1; Path=/', 'b=2; Domain=webecke.dev; Path=/', 'c=3; domain=.webecke.dev', '__Host-webecke=evil; Path=/; Secure', 'webecke_signed_in=1', '__Secure-webecke-state=x', 'd=4; HttpOnly'])
          h.append('set-cookie', c);
        return new Response('ok', { headers: h });
      },
    });
    const res = await gate('https://blog.webecke.dev/');
    expect(cookiesOf(res)).toEqual(['a=1; Path=/', 'd=4; HttpOnly']);
  });

  it('pass redirects through instead of following them', async () => {
    const { gate } = setup({ app: () => new Response(null, { status: 302, headers: { location: '/elsewhere' } }) });
    const res = await gate('https://blog.webecke.dev/');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/elsewhere');
  });

  it('a missing app is a 502 page', async () => {
    const { gate } = setup({ deployed: false });
    expect((await gate('https://blog.webecke.dev/')).status).toBe(502);
  });

  it('a crashing app is a 502 page', async () => {
    const { gate } = setup({
      app: () => {
        throw new Error('boom');
      },
    });
    expect((await gate('https://blog.webecke.dev/')).status).toBe(502);
  });
});

describe('cookie helpers', () => {
  it('strip only gate cookies', () => {
    expect(stripGateCookies('a=1; __Host-webecke=t; webecke-state=s; __Secure-webecke=x; webeckefan=2; webecke_signed_in=1')).toBe('a=1; webeckefan=2');
    expect(stripGateCookies('__Host-webecke=t')).toBeNull();
  });

  it('judge app Set-Cookies', () => {
    expect(allowedAppSetCookie('x=1; Path=/; Secure')).toBe(true);
    expect(allowedAppSetCookie('x=1; Domain=webecke.dev')).toBe(false);
    expect(allowedAppSetCookie('x=1;Domain=webecke.dev')).toBe(false);
    expect(allowedAppSetCookie('WEBECKE=1')).toBe(false);
  });
});

describe('local dev (http)', () => {
  it('uses plain cookie names without Secure', async () => {
    const res = await handleGate(new Request('http://recipes.localhost:8788/', { headers: { 'sec-fetch-mode': 'navigate' } }), {
      env: { ACCOUNT_ORIGIN: 'http://localhost:8790', APP_URL_TEMPLATE: 'http://{slug}.localhost:8788' },
      registry,
      account: {
        exchangeCode: async () => null,
        renewPass: async () => null,
        createLogoutTicket: async () => null,
        findPeople: async () => ({ ok: false, error: 'signed_out' as const }),
        pushOn: async () => ({ ok: false, error: 'signed_out' as const }),
        pushOff: async () => ({ ok: false, error: 'signed_out' as const }),
        pushStatus: async () => ({ ok: false, error: 'signed_out' as const }),
      },
      keys,
      app: () => null,
      human: null,
    });
    expect(loc(res).origin).toBe('http://localhost:8790');
    const [state] = cookiesOf(res);
    expect(state).toMatch(/^webecke-state=/);
    expect(state).not.toMatch(/Secure/);
  });
});

// ---- Regression tests from the gate security review ----

describe('requests from other sites act anonymously', () => {
  const site = (s: string, extra: Record<string, string> = {}) => ({ 'sec-fetch-site': s, ...extra });

  it('a sibling subdomain can’t write or open a WebSocket as the user', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('blog');
    const c = `__Host-webecke=${token}`;
    await gate('https://blog.webecke.dev/api/delete', { method: 'POST', cookie: c, headers: site('same-site', { origin: 'https://evil.webecke.dev', 'sec-fetch-mode': 'cors' }) });
    await gate('https://blog.webecke.dev/ws', { cookie: c, headers: site('same-site', { upgrade: 'websocket', 'sec-fetch-mode': 'websocket', origin: 'https://evil.webecke.dev' }) });
    await gate('https://blog.webecke.dev/api/me', { cookie: c, headers: site('cross-site', { 'sec-fetch-mode': 'no-cors' }) });
    await gate('https://blog.webecke.dev/form', { method: 'POST', cookie: c, headers: site('same-site', { 'sec-fetch-mode': 'navigate' }) });
    // Without fetch metadata, a foreign Origin on a write is enough.
    await gate('https://blog.webecke.dev/api/delete', { method: 'POST', cookie: c, headers: { origin: 'https://evil.webecke.dev' } });
    await gate('https://blog.webecke.dev/api/delete', { method: 'POST', cookie: c, headers: { origin: 'null' } });
    expect(seen.map((s) => s.headers['x-webecke-user'])).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
  });

  it('on a group-only app those requests are refused before the app', async () => {
    const { gate, seen } = setup();
    const res = await gate('https://recipes.webecke.dev/api/delete', {
      method: 'POST',
      cookie: `__Host-webecke=${await tokenFor('recipes')}`,
      headers: site('same-site', { origin: 'https://blog.webecke.dev', 'sec-fetch-mode': 'cors' }),
    });
    expect(res.status).toBe(401);
    expect(cookie(res, '__Host-webecke')).toBeUndefined(); // the real cookie is left alone
    expect(seen).toHaveLength(0);
  });

  it('same-origin requests, typed URLs and links from elsewhere still carry the user', async () => {
    const { gate, seen } = setup();
    const c = `__Host-webecke=${await tokenFor('blog')}`;
    await gate('https://blog.webecke.dev/api/save', { method: 'POST', cookie: c, headers: site('same-origin', { origin: 'https://blog.webecke.dev' }) });
    await gate('https://blog.webecke.dev/', { cookie: c, headers: site('none', { 'sec-fetch-mode': 'navigate' }) });
    await gate('https://blog.webecke.dev/', { cookie: c, headers: site('cross-site', { 'sec-fetch-mode': 'navigate' }) });
    await gate('https://blog.webecke.dev/api/save', { method: 'POST', cookie: c, headers: { origin: 'https://blog.webecke.dev' } });
    await gate('https://blog.webecke.dev/api/x', { cookie: c });
    expect(seen.every((s) => s.headers['x-webecke-user'])).toBe(true);
    expect(seen).toHaveLength(5);
  });
});

describe('schemes', () => {
  it('redirects http to https and never uses http cookie names in production', async () => {
    const { gate, seen } = setup();
    const res = await gate('http://recipes.webecke.dev/list?x=1', { cookie: `webecke=${await tokenFor('recipes')}`, nav: true });
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://recipes.webecke.dev/list?x=1');
    expect((await gate('http://recipes.webecke.dev/api', { method: 'POST' })).status).toBe(404);
    expect(seen).toHaveLength(0);
  });

  it('ignores an unprefixed (plantable) token cookie over https', async () => {
    const { gate } = setup();
    const res = await gate('https://recipes.webecke.dev/', { cookie: `webecke=${await tokenFor('recipes')}`, nav: true });
    expect(res.status).toBe(302);
  });
});

describe('caching', () => {
  it('signed-in and group-only responses are private and vary on Cookie', async () => {
    const { gate } = setup({ app: () => new Response('mine', { headers: { 'cache-control': 'public, max-age=86400, s-maxage=600' } }) });
    const res = await gate('https://recipes.webecke.dev/', { cookie: `__Host-webecke=${await tokenFor('recipes')}` });
    expect(res.headers.get('cache-control')).toBe('private, max-age=86400');
    expect(res.headers.get('vary')).toBe('Cookie');
  });

  it('defaults to private, no-cache when the app says nothing', async () => {
    const { gate } = setup();
    const res = await gate('https://blog.webecke.dev/', { cookie: `__Host-webecke=${await tokenFor('blog')}` });
    expect(res.headers.get('cache-control')).toBe('private, no-cache');
  });

  it('leaves anonymous public responses alone', async () => {
    const { gate } = setup({ app: () => new Response('hi', { headers: { 'cache-control': 'public, max-age=60' } }) });
    const res = await gate('https://blog.webecke.dev/');
    expect(res.headers.get('cache-control')).toBe('public, max-age=60');
    expect(res.headers.get('vary')).toBeNull();
  });

  it('logout clears the browser cache', async () => {
    const { gate } = setup();
    const res = await gate('https://recipes.webecke.dev/_webecke/logout', { method: 'POST', headers: { origin: 'https://recipes.webecke.dev' } });
    expect(res.headers.get('clear-site-data')).toBe('"cache"');
  });
});

describe('callback edge cases', () => {
  it('keeps return paths with dots intact', async () => {
    const { gate } = setup();
    const { state, stateCookie } = await beginLogin(gate, 'https://recipes.webecke.dev/files/report.pdf?v=1.2');
    const res = await gate(`https://recipes.webecke.dev/_webecke/callback?code=good-code&state=${state}`, { cookie: stateCookie });
    expect(res.headers.get('location')).toBe('/files/report.pdf?v=1.2');
  });

  it('drops very long return paths instead of making an oversized cookie', async () => {
    const { gate } = setup();
    const { res } = await beginLogin(gate, `https://recipes.webecke.dev/x?q=${'a'.repeat(5000)}`);
    expect(cookie(res, '__Host-webecke-state')!.length).toBeLessThan(300);
  });

  it('a silent check never shows an error page', async () => {
    const { gate, account } = setup();
    const begin = async () => {
      const r = await gate('https://blog.webecke.dev/p', { nav: true, cookie: 'webecke_signed_in=1' });
      return { state: loc(r).searchParams.get('state')!, sc: cookie(r, '__Host-webecke-state')!.split(';')[0]! };
    };
    let b = await begin();
    expect((await gate(`https://blog.webecke.dev/_webecke/callback?code=bad&state=${b.state}`, { cookie: b.sc })).status).toBe(302);
    b = await begin();
    account.exchangeCode.mockRejectedValueOnce(new Error('down'));
    expect((await gate(`https://blog.webecke.dev/_webecke/callback?code=good-code&state=${b.state}`, { cookie: b.sc })).status).toBe(302);
    b = await begin();
    const mismatch = await gate(`https://blog.webecke.dev/_webecke/callback?code=good-code&state=${'B'.repeat(43)}`, { cookie: b.sc });
    expect(mismatch.status).toBe(302);
    expect(mismatch.headers.get('location')).toBe('/p');
  });

  it('a stale tab after another tab signed in just goes home', async () => {
    const { gate } = setup();
    const res = await gate(`https://recipes.webecke.dev/_webecke/callback?code=x&state=${'C'.repeat(43)}`, { cookie: `__Host-webecke=${await tokenFor('recipes')}` });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/');
  });
});

describe('duplicate token cookies', () => {
  it('uses the copy that verifies and doesn’t delete it', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('recipes');
    const res = await gate('https://recipes.webecke.dev/', { cookie: `__Host-webecke=planted; __Host-webecke=${token}` });
    expect(res.status).toBe(200);
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
    expect(cookie(res, '__Host-webecke')).toBeUndefined();
  });
});

describe('/_webecke/me when the account keys are down', () => {
  it('says unavailable instead of signed out', async () => {
    const down: KeySource = async () => {
      throw new JwksUnavailable('down');
    };
    const { gate } = setup({ keys: down });
    const res = await gate('https://recipes.webecke.dev/_webecke/me', { cookie: `__Host-webecke=${await tokenFor('recipes')}` });
    expect(res.status).toBe(503);
  });
});

describe('WebSockets', () => {
  it('pass through, with app cookies filtered', async () => {
    const { gate } = setup({
      app: () => {
        const pair = new WebSocketPair();
        pair[1].accept();
        const headers = new Headers();
        headers.append('set-cookie', 'ok=1; Path=/');
        headers.append('set-cookie', 'evil=1; Domain=webecke.dev');
        return new Response(null, { status: 101, webSocket: pair[0], headers });
      },
    });
    const res = await gate('https://blog.webecke.dev/ws', { headers: { upgrade: 'websocket' } });
    expect(res.status).toBe(101);
    expect(res.webSocket).toBeTruthy();
    expect(cookiesOf(res)).toEqual(['ok=1; Path=/']);
    res.webSocket!.accept();
    res.webSocket!.close();
  });
  it('a signed-in, same-origin upgrade reaches a group-only app as the user, and comes back 101', async () => {
    const { gate, seen } = setup({
      app: () => {
        const pair = new WebSocketPair();
        pair[1].accept();
        return new Response(null, { status: 101, webSocket: pair[0] });
      },
    });
    const token = await tokenFor('recipes');
    const res = await gate('https://recipes.webecke.dev/api/games/1/live', {
      cookie: `__Host-webecke=${token}`,
      headers: { upgrade: 'websocket', 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'websocket', origin: 'https://recipes.webecke.dev' },
    });
    expect(res.status).toBe(101);
    expect(res.webSocket).toBeTruthy();
    expect(seen).toHaveLength(1);
    expect(seen[0]!.headers.upgrade).toBe('websocket');
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
    res.webSocket!.accept();
    res.webSocket!.close();
  });

  it('a cross-site upgrade to a group-only app never reaches it', async () => {
    const { gate, seen } = setup();
    const token = await tokenFor('recipes');
    const res = await gate('https://recipes.webecke.dev/api/games/1/live', {
      cookie: `__Host-webecke=${token}`,
      headers: { upgrade: 'websocket', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'websocket', origin: 'https://evil.example' },
    });
    expect(res.status).not.toBe(101);
    expect(seen).toHaveLength(0);
  });
});

describe('human check', () => {
  const sign = 'https://guests.webecke.dev/api/sign';
  const post = (answer?: string, more: Record<string, string> = {}) => ({
    method: 'POST',
    body: '{"name":"A"}',
    headers: { 'sec-fetch-site': 'same-origin', 'cf-connecting-ip': '203.0.113.9', ...(answer ? { 'x-webecke-human': answer } : {}), ...more },
  });

  it('forwards an anonymous write with a genuine answer, without the answer', async () => {
    const { gate, seen, human } = setup();
    const res = await gate(sign, post('good'));
    expect(res.status).toBe(200);
    expect(human).toHaveBeenCalledWith('good', '203.0.113.9');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.body).toBe('{"name":"A"}');
    expect(seen[0]!.headers['x-webecke-human']).toBeUndefined();
  });

  it.each([
    ['no answer', undefined],
    ['a wrong answer', 'garbage'],
    ['an answer from another app’s page', 'from-blog'],
    ['an answer that’s too long', 'x'.repeat(2049)],
  ])('refuses %s with 403, before the app', async (_, answer) => {
    const { gate, seen } = setup();
    const res = await gate(sign, post(answer));
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'human_check_failed' });
    expect(seen).toHaveLength(0);
  });

  it('accepts the test secret’s answers, which name no host', async () => {
    const { gate, seen } = setup();
    expect((await gate(sign, post('test-secret'))).status).toBe(200);
    expect(seen).toHaveLength(1);
  });

  it.each([
    ['Cloudflare says it’s broken', 'cloudflare-down', undefined],
    ['the check can’t run', 'throws', undefined],
    ['the secret isn’t set', 'good', null],
  ])('says 503 when %s, and never forwards', async (_, answer, human) => {
    const { gate, seen } = setup({ human });
    const res = await gate(sign, post(answer));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: 'human_check_unavailable' });
    expect(seen).toHaveLength(0);
  });

  // Anyone can sign up with a Google account, so a pass alone doesn't skip the check.
  const stranger: WebeckeUser = { ...mom, id: 'u9', email: 'new@example.com', name: 'New', groups: [] };
  const passFor = async (user: WebeckeUser) => `__Host-webecke=${await tokenFor('guests', { user })}`;

  it('lets signed-in people in a group skip it', async () => {
    const { gate, seen, human } = setup();
    const res = await gate(sign, { ...post(), cookie: await passFor(mom) });
    expect(res.status).toBe(200);
    expect(human).not.toHaveBeenCalled();
    expect(seen[0]!.headers['x-webecke-user']).toBeTruthy();
  });

  it('lets the app’s admins skip it, even with no group', async () => {
    const { gate, seen, human } = setup();
    const res = await gate(sign, { ...post(), cookie: await passFor({ ...stranger, role: 'admin' }) });
    expect(res.status).toBe(200);
    expect(human).not.toHaveBeenCalled();
    expect(seen).toHaveLength(1);
  });

  it.each([
    ['no answer', undefined],
    ['a wrong answer', 'garbage'],
    ['an answer from another app’s page', 'from-blog'],
  ])('refuses a signed-in person with no group and %s, before the app', async (_, answer) => {
    const { gate, seen } = setup();
    // A script with the cookie and no Origin or fetch metadata still acts as the user.
    const res = await gate(sign, { method: 'POST', body: '{"name":"A"}', headers: answer ? { 'x-webecke-human': answer } : {}, cookie: await passFor(stranger) });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'human_check_failed' });
    expect(seen).toHaveLength(0);
  });

  it('forwards a signed-in person with no group who passes it, as them and without the answer', async () => {
    const { gate, seen, human } = setup();
    const res = await gate(sign, { ...post('good'), cookie: await passFor(stranger) });
    expect(res.status).toBe(200);
    expect(human).toHaveBeenCalledWith('good', '203.0.113.9');
    expect(seen).toHaveLength(1);
    expect(seen[0]!.headers['x-webecke-user']).toBeTruthy();
    expect(seen[0]!.headers['x-webecke-human']).toBeUndefined();
  });

  it('checks someone whose groups were taken away, from the fresh pass', async () => {
    const { gate, seen, account } = setup();
    account.renewPass.mockImplementationOnce(async (_renewal: string, app: string) => passFrom(app, { ...mom, groups: [] }));
    const old = await tokenFor('guests', { now: new Date(Date.now() - 2 * 60 * 1000) });
    const res = await gate(sign, { ...post(), cookie: `__Host-webecke=${old}; __Host-webecke-renewal=live` });
    expect(account.renewPass).toHaveBeenCalled();
    expect(res.status).toBe(403);
    expect(seen).toHaveLength(0);
  });

  it('still checks a family member’s cookie sent from another site', async () => {
    const { gate, seen } = setup();
    const res = await gate(sign, {
      ...post(undefined, { 'sec-fetch-site': 'same-site' }),
      cookie: await passFor(mom),
    });
    expect(res.status).toBe(403);
    expect(seen).toHaveLength(0);
  });

  describe('rate limit', () => {
    /** Says yes to every key but `full`. */
    const limiter = (full: string) => ({ limit: vi.fn(async ({ key }: { key: string }) => ({ success: key !== full })) });

    it('counts anonymous writes per app and IP, and signed-in ones per app and person', async () => {
      const humanLimit = limiter('none');
      const { gate, seen } = setup({ humanLimit });
      expect((await gate(sign, post('good'))).status).toBe(200);
      expect((await gate(sign, { ...post('good'), cookie: await passFor(stranger) })).status).toBe(200);
      expect(humanLimit.limit.mock.calls).toEqual([[{ key: 'guests:ip:203.0.113.9' }], [{ key: 'guests:user:u9' }]]);
      expect(seen).toHaveLength(2);
    });

    it('says 429 over the limit, before Turnstile and the app', async () => {
      const { gate, seen, human } = setup({ humanLimit: limiter('guests:ip:203.0.113.9') });
      const res = await gate(sign, post('good'));
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('60');
      expect(await res.json()).toMatchObject({ error: 'rate_limited' });
      expect(human).not.toHaveBeenCalled();
      expect(seen).toHaveLength(0);
      const signedIn = await gate(sign, { ...post('good'), cookie: await passFor(stranger) });
      expect(signedIn.status).toBe(200);
    });

    it('leaves people who skip the check, and writes elsewhere, alone', async () => {
      const humanLimit = limiter('none');
      const { gate, seen } = setup({ humanLimit });
      expect((await gate(sign, { ...post(), cookie: await passFor(mom) })).status).toBe(200);
      expect((await gate('https://guests.webecke.dev/api/other', post())).status).toBe(200);
      expect(humanLimit.limit).not.toHaveBeenCalled();
      expect(seen).toHaveLength(2);
    });

    it('still runs the human check if the limit can’t be checked', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const humanLimit = { limit: vi.fn(async () => Promise.reject(new Error('down'))) };
      const { gate, seen } = setup({ humanLimit });
      expect((await gate(sign, post())).status).toBe(403);
      expect((await gate(sign, post('good'))).status).toBe(200);
      expect(seen).toHaveLength(1);
    });

    it('the deployed gate has its binding', () => {
      expect((env as unknown as { HUMAN_LIMIT?: unknown }).HUMAN_LIMIT).toBeDefined();
    });
  });

  it('covers paths under the listed one, and encoded or differently cased ones', async () => {
    const { gate, seen } = setup();
    for (const url of [`${sign}/more`, 'https://guests.webecke.dev/API/Sign', 'https://guests.webecke.dev/api%2Fsign']) {
      expect((await gate(url, post())).status).toBe(403);
    }
    expect(seen).toHaveLength(0);
  });

  it('leaves reads, other paths and other apps alone', async () => {
    const { gate, seen, human } = setup();
    expect((await gate(sign)).status).toBe(200);
    expect((await gate('https://guests.webecke.dev/api/other', post())).status).toBe(200);
    expect((await gate('https://blog.webecke.dev/api/sign', post())).status).toBe(200);
    expect(seen).toHaveLength(3);
    expect(human).not.toHaveBeenCalled();
  });

  it('/_webecke/human-check gives the widget’s site key, GET only', async () => {
    const { gate, seen } = setup();
    const res = await gate('https://guests.webecke.dev/_webecke/human-check');
    expect(await res.json()).toEqual({ siteKey: 'site-key' });
    expect((await gate('https://guests.webecke.dev/_webecke/human-check', { method: 'POST' })).status).toBe(405);
    expect(seen).toHaveLength(0);
  });
});

describe('renewing passes with Account', () => {
  /** A pass from two minutes ago, with the renewal it came with ("live", "ended", "down"). */
  const oldPass = async (app: string, renewal: string | null = 'live') =>
    [`__Host-webecke=${await agedPass(app, 2)}`, ...(renewal ? [`__Host-webecke-renewal=${renewal}`] : [])].join('; ');
  const agedPass = (app: string, minutes: number) => tokenFor(app, { now: new Date(Date.now() - minutes * 60 * 1000) });
  const only = (renewal: string) => `__Host-webecke-renewal=${renewal}`;

  it('leaves a pass under a minute old alone', async () => {
    const { gate, account, seen } = setup();
    const token = await tokenFor('recipes');
    await gate('https://recipes.webecke.dev/', { cookie: `__Host-webecke=${token}; ${only('live')}`, nav: true });
    expect(account.renewPass).not.toHaveBeenCalled();
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
  });

  it('swaps an older pass for a fresh one with current groups, and a fresh renewal', async () => {
    const { gate, account, seen } = setup();
    const res = await gate('https://recipes.webecke.dev/', { cookie: await oldPass('recipes'), nav: true });
    expect(account.renewPass).toHaveBeenCalledWith('live', 'recipes');
    const fresh = cookie(res, '__Host-webecke')!;
    expect(fresh).toMatch(/Max-Age=(17|18)\d\d/);
    expect(cookie(res, '__Host-webecke-renewal')).toMatch(/^__Host-webecke-renewal=next-renewal; Path=\/; HttpOnly; SameSite=Lax; Secure; Max-Age=60(4800|4799)$/);
    const token = fresh.split(';')[0]!.slice('__Host-webecke='.length);
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
    const me = await gate('https://recipes.webecke.dev/_webecke/me', { cookie: `__Host-webecke=${token}` });
    expect(((await me.json()) as { user: WebeckeUser }).user.groups).toEqual(['family', 'cousins']);
  });

  it('drops the pass and its renewal when Account says no (signed out, or no access)', async () => {
    const { gate, seen } = setup();
    const ended = await oldPass('recipes', 'ended');
    const page = await gate('https://recipes.webecke.dev/list', { cookie: ended, nav: true });
    expect(page.status).toBe(302);
    expect(loc(page).pathname).toBe('/authorize');
    expect(cookie(page, '__Host-webecke')).toMatch(/Max-Age=0/);
    expect(cookie(page, '__Host-webecke-renewal')).toMatch(/Max-Age=0/);
    expect((await gate('https://recipes.webecke.dev/api/list', { cookie: ended })).status).toBe(401);
    expect(seen).toHaveLength(0);
  });

  it('on a public app, carries on signed out', async () => {
    const { gate, seen } = setup();
    const res = await gate('https://blog.webecke.dev/_webecke/me', { cookie: await oldPass('blog', 'ended') });
    expect(await res.json()).toEqual({ user: null });
    await gate('https://blog.webecke.dev/post', { cookie: await oldPass('blog', 'ended') });
    expect(seen[0]!.headers['x-webecke-user']).toBeUndefined();
  });

  it('keeps a pass that’s still good if Account can’t answer', async () => {
    const { gate, seen } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = await agedPass('recipes', 2);
    const res = await gate('https://recipes.webecke.dev/', { cookie: `__Host-webecke=${token}; ${only('down')}`, nav: true });
    expect(res.status).toBe(200);
    expect(seen[0]!.headers['x-webecke-user']).toBe(token);
    expect(cookiesOf(res)).toEqual([]);
  });

  it('never renews from the pass alone (a copy that leaked from an app)', async () => {
    const { gate, account, seen } = setup();
    const res = await gate('https://recipes.webecke.dev/api/list', { cookie: await oldPass('recipes', null) });
    expect(res.status).toBe(401);
    expect(account.renewPass).not.toHaveBeenCalled();
    expect(seen).toHaveLength(0);
  });

  it('drops both if the renewal turns out to be someone else’s', async () => {
    const { gate, account, seen } = setup();
    const dad = { ...mom, id: 'u2', name: 'Dad' };
    account.renewPass.mockImplementationOnce(async (_renewal: string, app: string) => passFrom(app, dad));
    const res = await gate('https://recipes.webecke.dev/api/list', { cookie: await oldPass('recipes') });
    expect(res.status).toBe(401);
    expect(cookie(res, '__Host-webecke-renewal')).toMatch(/Max-Age=0/);
    expect(seen).toHaveLength(0);
  });

  it('doesn’t renew for requests from other sites (they get no user anyway)', async () => {
    const { gate, account, seen } = setup();
    for (const cookie of [await oldPass('blog'), only('live')]) {
      const res = await gate('https://blog.webecke.dev/api/save', { method: 'POST', headers: { 'sec-fetch-site': 'same-site' }, cookie });
      expect(cookiesOf(res)).toEqual([]);
    }
    expect(account.renewPass).not.toHaveBeenCalled();
    expect(seen.map((r) => r.headers['x-webecke-user'])).toEqual([undefined, undefined]);
  });

  describe('once the pass has run out (a phone that slept)', () => {
    it('signs them back in without a page load, whether or not the browser still has the old pass', async () => {
      for (const cookies of [only('live'), `__Host-webecke=${await agedPass('blog', 60 * 24)}; ${only('live')}`]) {
        const { gate, account } = setup();
        const res = await gate('https://blog.webecke.dev/_webecke/me', { cookie: cookies });
        expect(((await res.json()) as { user: WebeckeUser }).user.id).toBe(mom.id);
        expect(account.renewPass).toHaveBeenCalledWith('live', 'blog');
        // The last cookie of a name wins, and it's the fresh pass, not the old one's clearing.
        expect(cookiesOf(res).filter((c) => c.startsWith('__Host-webecke=')).at(-1)).toMatch(/Max-Age=(17|18)\d\d/);
        expect(cookie(res, '__Host-webecke-renewal')).toMatch(/=next-renewal;/);
      }
    });

    it('lets an app’s own requests through as them, without the renewal', async () => {
      const { gate, seen } = setup();
      const res = await gate('https://recipes.webecke.dev/api/save', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'same-origin' },
        body: 'x',
        cookie: `theme=dark; ${only('live')}`,
      });
      expect(res.status).toBe(200);
      expect(seen[0]!.headers['x-webecke-user']).toBeTruthy();
      expect(seen[0]!.headers['cookie']).toBe('theme=dark');
      expect(JSON.stringify(seen[0])).not.toContain('renewal');
    });

    it('gives the people search the sign-in behind the fresh pass', async () => {
      const { gate, account } = setup();
      expect((await gate('https://recipes.webecke.dev/_webecke/people?q=Da', { cookie: only('live') })).status).toBe(200);
      expect(account.findPeople).toHaveBeenCalledWith('live', mom.id, 'recipes', { query: 'Da' });
    });

    it('stays signed out, and forgets the renewal, when Account says no', async () => {
      const { gate, seen } = setup();
      const me = await gate('https://blog.webecke.dev/_webecke/me', { cookie: only('ended') });
      expect(await me.json()).toEqual({ user: null });
      expect(cookie(me, '__Host-webecke-renewal')).toMatch(/Max-Age=0/);
      expect((await gate('https://recipes.webecke.dev/api/list', { cookie: only('ended') })).status).toBe(401);
      expect(seen).toHaveLength(0);
    });

    it('signs nobody in, but keeps the renewal, when Account can’t answer', async () => {
      const { gate, seen } = setup();
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const me = await gate('https://blog.webecke.dev/_webecke/me', { cookie: only('down') });
      expect(me.status).toBe(503);
      expect(cookiesOf(me)).toEqual([]);
      expect((await gate('https://recipes.webecke.dev/api/list', { cookie: only('down') })).status).toBe(503);
      expect(seen).toHaveLength(0);
      // A public app still opens, for nobody in particular.
      expect((await gate('https://blog.webecke.dev/post', { cookie: only('down'), nav: true })).status).toBe(200);
      expect(seen[0]!.headers['x-webecke-user']).toBeUndefined();
    });

    it('page loads still go through Account, which keeps the sign-in there going', async () => {
      const { gate, account } = setup();
      const group = await gate('https://recipes.webecke.dev/list', { cookie: only('live'), nav: true });
      expect(loc(group).pathname).toBe('/authorize');
      const open = await gate('https://blog.webecke.dev/post', { cookie: `webecke_signed_in=1; ${only('live')}`, nav: true });
      expect(loc(open).searchParams.get('prompt')).toBe('none');
      expect(account.renewPass).not.toHaveBeenCalled();
    });

    it('a public page load renews when the silent check isn’t due', async () => {
      const { gate, seen } = setup();
      for (const extra of ['', 'webecke_signed_in=1; __Host-webecke-silent=1; ']) {
        expect((await gate('https://blog.webecke.dev/post', { cookie: extra + only('live'), nav: true })).status).toBe(200);
      }
      expect(seen.every((r) => !!r.headers['x-webecke-user'])).toBe(true);
    });
  });

  it('signing in keeps a renewal, and signing out forgets it', async () => {
    const { gate } = setup();
    const { state, stateCookie } = await beginLogin(gate, 'https://recipes.webecke.dev/');
    const back = await gate(`https://recipes.webecke.dev/_webecke/callback?code=good-code&state=${state}`, { cookie: stateCookie, nav: true });
    expect(cookie(back, '__Host-webecke-renewal')).toMatch(/=next-renewal;.*HttpOnly.*Secure/);
    const out = await gate('https://recipes.webecke.dev/_webecke/logout', {
      method: 'POST',
      headers: { origin: 'https://recipes.webecke.dev' },
      cookie: await oldPass('recipes'),
    });
    for (const name of ['__Host-webecke', '__Host-webecke-renewal']) {
      expect(cookiesOf(out).filter((c) => c.startsWith(`${name}=`)).at(-1)).toMatch(/Max-Age=0/);
    }
  });
});

describe('/_webecke/people', () => {
  const url = (q: string, host = 'recipes') => `https://${host}.webecke.dev/_webecke/people?${q}`;
  const signedIn = async (app = 'recipes', sessionId?: string | null) => ({ cookie: `__Host-webecke=${await tokenFor(app, { sessionId })}` });

  it('asks Account with the pass’s sign-in, person and app, and passes the people on', async () => {
    const { gate, account, seen } = setup();
    const res = await gate(url('q=Da'), { ...(await signedIn()), headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors' } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ people: [{ id: 'u2', name: 'Dad', picture: null }] });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(account.findPeople).toHaveBeenCalledWith('live', 'u1', 'recipes', { query: 'Da' });

    await gate(url('ids=u2,u3'), await signedIn());
    expect(account.findPeople).toHaveBeenLastCalledWith('live', 'u1', 'recipes', { ids: ['u2', 'u3'] });
    // Public apps too.
    await gate(url('q=Da', 'blog'), await signedIn('blog'));
    expect(account.findPeople).toHaveBeenLastCalledWith('live', 'u1', 'blog', { query: 'Da' });
    expect(seen).toHaveLength(0);
  });

  it('needs someone signed in, through a pass that names its sign-in', async () => {
    const { gate, account } = setup();
    for (const init of [{}, await signedIn('recipes', null), await signedIn('blog')]) {
      const res = await gate(url('q=Da'), init);
      expect(res.status).toBe(401);
      expect(await res.json()).toMatchObject({ error: 'login_required' });
    }
    expect(account.findPeople).not.toHaveBeenCalled();
  });

  it('won’t answer other sites, including sibling apps', async () => {
    const { gate, account } = setup();
    for (const headers of [
      { 'sec-fetch-site': 'same-site', 'sec-fetch-mode': 'cors' },
      { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'no-cors' },
    ]) {
      expect((await gate(url('q=Da'), { ...(await signedIn()), headers })).status, JSON.stringify(headers)).toBe(401);
    }
    expect(account.findPeople).not.toHaveBeenCalled();
  });

  it('takes a search or a lookup, not both or neither', async () => {
    const { gate, account } = setup();
    for (const q of ['', 'q=Da&ids=u2', 'name=Da']) expect((await gate(url(q), await signedIn())).status, q).toBe(400);
    expect(account.findPeople).not.toHaveBeenCalled();
  });

  it('passes on what Account says: signed out, too many, bad request, or unavailable', async () => {
    const { gate } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await gate(url('q=ended'), await signedIn())).status).toBe(401);
    const busy = await gate(url('q=busy'), await signedIn());
    expect(busy.status).toBe(429);
    expect(busy.headers.get('retry-after')).toBe('60');
    expect((await gate(url('q=x'), await signedIn())).status).toBe(400);
    expect((await gate(url('q=down'), await signedIn())).status).toBe(503);
  });

  it('is GET only', async () => {
    const { gate, account } = setup();
    const res = await gate(url('q=Da'), { ...(await signedIn()), method: 'POST', headers: { origin: 'https://recipes.webecke.dev' } });
    expect(res.status).toBe(405);
    expect(account.findPeople).not.toHaveBeenCalled();
  });

  it('says unavailable when the account keys are down', async () => {
    const down: KeySource = async () => {
      throw new JwksUnavailable('down');
    };
    const { gate } = setup({ keys: down });
    expect((await gate(url('q=Da'), await signedIn())).status).toBe(503);
  });
});

describe('notifications (/_webecke/push/*)', () => {
  const CHORES = 'https://chores.webecke.dev';
  const own = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };
  const signedIn = async () => `__Host-webecke=${await tokenFor('chores')}`;
  const post = async (gate: ReturnType<typeof setup>['gate'], action: string, body: unknown, init: { headers?: Record<string, string>; cookie?: string | null } = {}) =>
    gate(`${CHORES}/_webecke/push/${action}`, {
      method: 'POST',
      headers: init.headers ?? own,
      cookie: init.cookie === null ? undefined : (init.cookie ?? (await signedIn())),
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  it('404s for apps without "notify": true, and never reaches the app', async () => {
    const { gate, seen, account } = setup();
    for (const path of ['/_webecke/push/key', '/_webecke/push/sw.js']) {
      expect((await gate(`https://recipes.webecke.dev${path}`)).status).toBe(404);
    }
    const res = await gate('https://recipes.webecke.dev/_webecke/push/on', {
      method: 'POST',
      headers: own,
      cookie: `__Host-webecke=${await tokenFor('recipes')}`,
      body: '{}',
    });
    expect(res.status).toBe(404);
    expect(account.pushOn).not.toHaveBeenCalled();
    expect(seen).toHaveLength(0);
  });

  it('gives anyone the public key and the service worker', async () => {
    const { gate, seen } = setup();
    const key = await gate(`${CHORES}/_webecke/push/key`);
    expect(key.status).toBe(200);
    expect(await key.json()).toEqual({ key: 'BPUBLICKEY' });
    const sw = await gate(`${CHORES}/_webecke/push/sw.js`);
    expect(sw.status).toBe(200);
    expect(sw.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(sw.headers.get('cache-control')).toBe('no-cache');
    expect(await sw.text()).toContain("addEventListener('push'");
    expect(seen).toHaveLength(0);
    expect((await gate(`${CHORES}/_webecke/push/key`, { method: 'POST' })).status).toBe(405);
  });

  it('says not set up (404) until the key is', async () => {
    const { gate } = setup({ pushKey: '' });
    expect((await gate(`${CHORES}/_webecke/push/key`)).status).toBe(404);
  });

  it('turns on and off for the person on the pass, never one named in the request', async () => {
    const { gate, account } = setup();
    const sub = { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: 'k', auth: 'a' }, userId: 'someone-else' };
    const on = await post(gate, 'on', sub);
    expect(on.status).toBe(204);
    expect(account.pushOn).toHaveBeenCalledWith('live', 'u1', 'chores', sub);
    expect((await post(gate, 'off', { all: true })).status).toBe(204);
    expect(account.pushOff).toHaveBeenCalledWith('live', 'u1', 'chores', { all: true });
  });

  it('answers status with this person’s own devices', async () => {
    const { gate, account } = setup();
    const res = await post(gate, 'status', { endpoint: 'mine' });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ on: true, devices: [{ kind: 'apple', thisDevice: true }] });
    expect(account.pushStatus).toHaveBeenCalledWith('live', 'u1', 'chores', { endpoint: 'mine' });
  });

  it('only from the app’s own pages', async () => {
    const { gate, account } = setup();
    const refused: Record<string, string>[] = [
      { 'sec-fetch-site': 'same-site', 'content-type': 'application/json', origin: 'https://recipes.webecke.dev' },
      { 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' },
      { 'content-type': 'application/json', origin: 'https://evil.example.com' },
      { 'content-type': 'application/json' },
    ];
    for (const headers of refused) {
      expect((await post(gate, 'on', { endpoint: 'x' }, { headers })).status, JSON.stringify(headers)).toBe(403);
    }
    // No fetch metadata, but the app's own Origin: fine.
    expect((await post(gate, 'on', { endpoint: 'x' }, { headers: { 'content-type': 'application/json', origin: CHORES } })).status).toBe(204);
    expect(account.pushOn).toHaveBeenCalledTimes(1);
  });

  it('needs someone signed in, and POST', async () => {
    const { gate, account } = setup();
    const res = await post(gate, 'on', { endpoint: 'x' }, { cookie: null });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'login_required', login: '/_webecke/login' });
    expect((await gate(`${CHORES}/_webecke/push/on`, { cookie: await signedIn() })).status).toBe(405);
    expect((await post(gate, 'nope', {})).status).toBe(404);
    expect(account.pushOn).not.toHaveBeenCalled();
  });

  it('takes only small JSON objects', async () => {
    const { gate, account } = setup();
    expect((await post(gate, 'on', 'not json')).status).toBe(400);
    expect((await post(gate, 'on', '[1,2]')).status).toBe(400);
    expect((await post(gate, 'on', { endpoint: 'x' }, { headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'text/plain' } })).status).toBe(400);
    expect((await post(gate, 'on', { endpoint: 'x'.repeat(5000) })).status).toBe(400);
    expect(account.pushOn).not.toHaveBeenCalled();
  });

  it('passes on what Account says: ended sign-in → 401, bad → 400, down → 503', async () => {
    const { gate } = setup();
    expect((await post(gate, 'on', { endpoint: 'ended' })).status).toBe(401);
    expect((await post(gate, 'on', { endpoint: 'bad' })).status).toBe(400);
    expect((await post(gate, 'status', { endpoint: 'down' })).status).toBe(503);
  });

  it('renews a pass that ran out first, like any request from the app', async () => {
    const { gate, account } = setup();
    const res = await post(gate, 'status', { endpoint: 'mine' }, { cookie: '__Host-webecke-renewal=live' });
    expect(res.status).toBe(200);
    expect(account.renewPass).toHaveBeenCalledWith('live', 'chores');
    expect(account.pushStatus).toHaveBeenCalledWith('live', 'u1', 'chores', { endpoint: 'mine' });
  });
});
