import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env as baseEnv } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAccessCache } from '../src/access';
import type { Env } from '../src/env';
import provider from '../src/index';
import { CLAUDE_CALLBACK } from '../src/redirects';
import { ADMIN, DEV, fakeAccount, fakeD1, mcpCall, toolText } from './helpers';

const ORIGIN = 'https://db.webecke.dev';
const CODE = 'a'.repeat(43);

/** A browser: keeps cookies between requests to the reader. */
class Browser {
  cookies = new Map<string, string>();
  constructor(private env: Env) {}
  async fetch(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    if (this.cookies.size) headers.set('cookie', [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '));
    const ctx = createExecutionContext();
    const res = await provider.fetch(new Request(`${ORIGIN}${path}`, { ...init, headers, redirect: 'manual' }), this.env, ctx);
    await waitOnExecutionContext(ctx);
    for (const c of res.headers.getSetCookie()) {
      const [pair, ...attrs] = c.split(';');
      const [name, value] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
      if (attrs.some((a) => /max-age=0/i.test(a)) || value === '') this.cookies.delete(name.trim());
      else this.cookies.set(name.trim(), value);
    }
    return res;
  }
}

async function pkce() {
  const verifier = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/[+/=]/g, 'x');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return { verifier, challenge };
}

function setup(access = DEV) {
  const account = fakeAccount({ access, code: CODE });
  const env = { ...baseEnv, ACCOUNT: account, D1_READ_TOKEN: 'read-token', CLOUDFLARE_ACCOUNT_ID: 'acct' } as unknown as Env;
  return { env, account, browser: new Browser(env) };
}

async function register(b: Browser, redirectUris: string[] = [CLAUDE_CALLBACK], name = 'Claude') {
  return b.fetch('/oauth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      redirect_uris: redirectUris,
      client_name: name,
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
    }),
  });
}

function authorizePath(clientId: string, challenge: string, redirectUri = CLAUDE_CALLBACK) {
  return `/authorize?${new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'db:read',
    state: 'claude-state',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: `${ORIGIN}/mcp`,
  })}`;
}

function handleFrom(html: string): string {
  const m = html.match(/name="handle" value="([^"]+)"/);
  if (!m) throw new Error('no handle on the page');
  return m[1];
}

const form = (fields: Record<string, string>) => ({
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded', origin: ORIGIN },
  body: new URLSearchParams(fields).toString(),
});

/** Connect the way Claude does, up to Claude getting its tokens. */
async function connect(s = setup()) {
  const { browser } = s;
  const { client_id } = (await (await register(browser)).json()) as { client_id: string };
  const { verifier, challenge } = await pkce();
  const consent = await browser.fetch(authorizePath(client_id, challenge));
  expect(consent.status).toBe(200);
  const toAccount = await browser.fetch('/authorize', form({ handle: handleFrom(await consent.text()), decision: 'approve' }));
  expect(toAccount.status).toBe(302);
  const accountUrl = new URL(toAccount.headers.get('location')!);
  const state = accountUrl.searchParams.get('state')!;
  const back = await browser.fetch(`/_webecke/callback?${new URLSearchParams({ code: CODE, state })}`);
  expect(back.status).toBe(302);
  const toClaude = new URL(back.headers.get('location')!);
  const tokenRes = await browser.fetch('/oauth/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code: toClaude.searchParams.get('code') ?? '',
      redirect_uri: CLAUDE_CALLBACK,
      client_id,
      code_verifier: verifier,
    }).toString(),
  });
  const tokens = (await tokenRes.json()) as { access_token: string; refresh_token: string; scope: string };
  return { ...s, client_id, accountUrl, toClaude, tokenRes, tokens };
}

const mcp = (b: Browser, token: string | null, name = 'list_databases', args: Record<string, unknown> = {}) =>
  mcpCall(async (r) => b.fetch('/mcp', { method: r.method, headers: r.headers, body: await r.text() }), 'tools/call', { name, arguments: args }, token ? { authorization: `Bearer ${token}` } : {});

beforeEach(() => clearAccessCache());
afterEach(() => vi.restoreAllMocks());

describe('connecting Claude', () => {
  it('goes consent → Account → back to Claude, and the token reads the dev’s databases', async () => {
    const c = await connect();
    // Account is asked to sign them in for the reader, with a state it accepts.
    expect(c.accountUrl.origin).toBe('https://account.webecke.dev');
    expect(c.accountUrl.pathname).toBe('/authorize');
    expect(c.accountUrl.searchParams.get('app')).toBe('db');
    expect(c.accountUrl.searchParams.get('state')).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
    // Claude gets a code at its own address, with its own state.
    expect(`${c.toClaude.origin}${c.toClaude.pathname}`).toBe(CLAUDE_CALLBACK);
    expect(c.toClaude.searchParams.get('state')).toBe('claude-state');
    expect(c.tokenRes.status).toBe(200);
    expect(c.tokens.scope).toBe('db:read');

    const { message } = await mcp(c.browser, c.tokens.access_token);
    expect(toolText(message).data).toMatchObject({ signedInAs: DEV.name, databases: [{ database: 'blog' }, { database: 'recipes' }] });
    expect(c.account.calls.filter((x) => x.method === 'devAccess').at(-1)!.args).toEqual([DEV.sessionId, DEV.userId]);
  });

  it('queries through the D1 API with the read-only token', async () => {
    const c = await connect(setup(ADMIN));
    const d1 = fakeD1(() => [{ n: 3 }]);
    vi.spyOn(globalThis, 'fetch').mockImplementation(d1.fetchFn);
    const { message } = await mcp(c.browser, c.tokens.access_token, 'query', { database: 'account', sql: 'select count(*) as n from "user"' });
    expect(toolText(message)).toEqual({ isError: false, data: { rowCount: 1, rows: [{ n: 3 }], truncated: false, durationMs: 1 } });
    expect(d1.queries).toEqual([{ database: 'webecke-account', sql: 'select count(*) as n from "user"', params: [] }]);
  });

  it('escapes the name a client gives itself on the consent page', async () => {
    const { browser } = setup();
    const { client_id } = (await (await register(browser, [CLAUDE_CALLBACK], '<script>alert(1)</script>')).json()) as { client_id: string };
    const page = await browser.fetch(authorizePath(client_id, (await pkce()).challenge));
    const html = await page.text();
    expect(html).not.toContain('<script>');
    expect(html).toContain('&#60;script&#62;');
    expect(page.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(page.headers.get('content-security-policy')).not.toContain('unsafe-inline');
  });

  it('warns on the consent page when access goes to a program on this computer', async () => {
    const { browser } = setup();
    const local = 'http://localhost:41234/callback';
    const { client_id } = (await (await register(browser, [local])).json()) as { client_id: string };
    const html = await (await browser.fetch(authorizePath(client_id, (await pkce()).challenge, local))).text();
    expect(html).toContain('a program on your computer');
  });
});

describe('connecting refuses', () => {
  it('to register a client that can’t come back to Claude', async () => {
    const { browser } = setup();
    const res = await register(browser, ['https://evil.example/callback']);
    expect(res.status).toBe(400);
  });

  it('to send tokens anywhere but Claude, even for a client that listed Claude too', async () => {
    const { browser } = setup();
    const { client_id } = (await (await register(browser, [CLAUDE_CALLBACK, 'https://evil.example/cb'])).json()) as { client_id: string };
    const res = await browser.fetch(authorizePath(client_id, (await pkce()).challenge, 'https://evil.example/cb'));
    expect(res.status).toBe(400);
    expect(res.headers.get('location')).toBeNull();
    expect(await res.text()).toContain('Only Claude can connect');
  });

  it('without PKCE', async () => {
    const { browser } = setup();
    const { client_id } = (await (await register(browser)).json()) as { client_id: string };
    const res = await browser.fetch(`/authorize?${new URLSearchParams({ response_type: 'code', client_id, redirect_uri: CLAUDE_CALLBACK, state: 's' })}`);
    expect(res.status === 400 || new URL(res.headers.get('location') ?? `${ORIGIN}/`).searchParams.get('error') === 'invalid_request').toBe(true);
    expect(await res.clone().text()).not.toContain('name="handle"');
  });

  it('a consent form posted from another browser or site', async () => {
    const { browser, env } = setup();
    const { client_id } = (await (await register(browser)).json()) as { client_id: string };
    const handle = handleFrom(await (await browser.fetch(authorizePath(client_id, (await pkce()).challenge))).text());
    // Another browser (no binding cookie) gets an error, not a redirect to Account.
    const other = await new Browser(env).fetch('/authorize', form({ handle, decision: 'approve' }));
    expect(other.status).toBe(400);
    expect(other.headers.get('location')).toBeNull();
    // A post from another site is refused too.
    const crossSite = await browser.fetch('/authorize', { ...form({ handle, decision: 'approve' }), headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' } });
    expect(crossSite.status).toBe(403);
  });

  it('when the person clicks Deny, telling Claude so', async () => {
    const { browser, account } = setup();
    const { client_id } = (await (await register(browser)).json()) as { client_id: string };
    const handle = handleFrom(await (await browser.fetch(authorizePath(client_id, (await pkce()).challenge))).text());
    const res = await browser.fetch('/authorize', form({ handle, decision: 'deny' }));
    const loc = new URL(res.headers.get('location')!);
    expect(`${loc.origin}${loc.pathname}`).toBe(CLAUDE_CALLBACK);
    expect(loc.searchParams.get('error')).toBe('access_denied');
    expect(account.calls).toEqual([]);
  });

  async function atCallback(access: typeof DEV | null) {
    const s = setup(access ?? DEV);
    s.account.state.access = access;
    const { client_id } = (await (await register(s.browser)).json()) as { client_id: string };
    const handle = handleFrom(await (await s.browser.fetch(authorizePath(client_id, (await pkce()).challenge))).text());
    const toAccount = await s.browser.fetch('/authorize', form({ handle, decision: 'approve' }));
    return { ...s, state: new URL(toAccount.headers.get('location')!).searchParams.get('state')! };
  }

  it('someone Account won’t let use the reader: Claude gets access_denied and no code', async () => {
    const s = await atCallback(null);
    const res = await s.browser.fetch(`/_webecke/callback?${new URLSearchParams({ code: CODE, state: s.state })}`);
    const loc = new URL(res.headers.get('location')!);
    expect(`${loc.origin}${loc.pathname}`).toBe(CLAUDE_CALLBACK);
    expect(loc.searchParams.get('error')).toBe('access_denied');
    expect(loc.searchParams.get('code')).toBeNull();
  });

  it('a callback with Account’s error, or a wrong code', async () => {
    for (const params of [{ error: 'access_denied' }, { code: 'b'.repeat(43) }, { code: 'short' }] as Record<string, string>[]) {
      const s = await atCallback(DEV);
      const res = await s.browser.fetch(`/_webecke/callback?${new URLSearchParams({ ...params, state: s.state })}`);
      expect(new URL(res.headers.get('location')!).searchParams.get('error')).toBe('access_denied');
    }
  });

  it('a callback in another browser (a stolen code can’t be replayed)', async () => {
    const s = await atCallback(DEV);
    const res = await new Browser(s.env).fetch(`/_webecke/callback?${new URLSearchParams({ code: CODE, state: s.state })}`);
    expect(res.status).toBe(400);
    expect(res.headers.get('location')).toBeNull();
    expect(s.account.calls.filter((c) => c.method === 'exchangeDevCode')).toEqual([]);
  });
});

describe('a connection', () => {
  it('needs a token', async () => {
    const { browser } = setup();
    const res = await mcp(browser, null);
    expect(res.status).toBe(401);
    expect(res.response.headers.get('www-authenticate')).toContain(`resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`);
    expect((await mcp(browser, 'not-a-token')).status).toBe(401);
  });

  it('stops when the Account sign-in ends or they leave dev, and its refresh is revoked', async () => {
    const c = await connect();
    expect((await mcp(c.browser, c.tokens.access_token)).status).toBe(200);
    c.account.state.access = null;
    clearAccessCache();
    const stopped = await mcp(c.browser, c.tokens.access_token);
    expect(stopped.status).toBe(401);
    expect(stopped.response.headers.get('www-authenticate')).toContain('invalid_token');

    const refresh = await c.browser.fetch('/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: c.client_id }).toString(),
    });
    expect(refresh.status).toBe(400);
    expect(((await refresh.json()) as { error: string }).error).toBe('invalid_grant');
    // The grant is gone, so even with access back the old token doesn't work.
    c.account.state.access = DEV;
    clearAccessCache();
    expect((await mcp(c.browser, c.tokens.access_token)).status).toBe(401);
  });

  it('follows group changes within a minute (the access check is re-asked)', async () => {
    const c = await connect();
    c.account.state.access = { ...DEV, apps: ['blog'] };
    clearAccessCache();
    const { message } = await mcp(c.browser, c.tokens.access_token);
    expect(toolText(message).data.databases).toEqual([{ database: 'blog', kind: 'app' }]);
  });

  it('refreshes while the sign-in is on', async () => {
    const c = await connect();
    const refresh = await c.browser.fetch('/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.tokens.refresh_token, client_id: c.client_id }).toString(),
    });
    expect(refresh.status).toBe(200);
  });
});

describe('pages', () => {
  it('the home page says what this is; other paths 404', async () => {
    const { browser } = setup();
    expect(await (await browser.fetch('/')).text()).toContain('https://db.webecke.dev/mcp');
    expect((await browser.fetch('/admin')).status).toBe(404);
  });
});
