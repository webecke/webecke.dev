import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { createAuth } from '../src/auth';
import { handleRequest, type Deps } from '../src/app';
import type { Registry } from '../src/registry';

export const ORIGIN = 'https://account.webecke.dev';

export const testRegistry: Registry = {
  apps: [
    { slug: 'recipes', name: 'Recipes', access: ['family'], icon: true },
    { slug: 'board', name: 'Board games', access: ['family', 'friends'] },
    { slug: 'blog', name: 'Blog', access: 'public' },
    { slug: 'secret', name: 'Secret', access: [] },
  ],
};

export function deps(overrides: Partial<Deps> = {}): Deps {
  return { env, registry: testRegistry, ...overrides };
}

export async function call(path: string, init: RequestInit & { cookie?: string } = {}, d: Partial<Deps> = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set('cookie', init.cookie);
  const ctx = createExecutionContext();
  const res = await handleRequest(new Request(`${ORIGIN}${path}`, { ...init, headers, redirect: 'manual' }), deps({ ctx, ...d }));
  await waitOnExecutionContext(ctx);
  return res;
}

let n = 0;

/** Creates a user (through Better Auth, so its hooks run) and a signed-in session cookie. */
export async function signedInUser(opts: { email?: string; groups?: string[]; grants?: { app: string; role?: string }[] } = {}) {
  const auth = createAuth(env);
  const ctx = await auth.$context;
  const email = opts.email ?? `person${++n}-${crypto.randomUUID().slice(0, 6)}@example.com`;
  // The same call Google sign-in makes, so the user and account hooks run.
  const { user } = await ctx.internalAdapter.createOAuthUser(
    { email, name: `Person ${n}`, emailVerified: true, image: null },
    { providerId: 'google', accountId: `google-${crypto.randomUUID()}`, accessToken: 'google-access', refreshToken: 'google-refresh', idToken: 'google-id' },
  );
  for (const g of opts.groups ?? []) {
    await env.DB.prepare('insert or ignore into "user_groups" ("userId", "groupName") values (?, ?)').bind(user.id, g).run();
  }
  for (const g of opts.grants ?? []) {
    await env.DB.prepare('insert into "grants" ("userId", "app", "role") values (?, ?, ?)').bind(user.id, g.app, g.role ?? 'member').run();
  }
  const session = await ctx.internalAdapter.createSession(user.id);
  const name = ctx.authCookies.sessionToken.name;
  return { user, session, cookie: `${name}=${await signCookieValue(session.token, env.BETTER_AUTH_SECRET)}`, cookieName: name };
}

export function location(res: Response): URL {
  const loc = res.headers.get('location');
  if (!loc) throw new Error(`no location header (status ${res.status})`);
  return new URL(loc, ORIGIN);
}

export function setCookies(res: Response): string[] {
  return res.headers.getSetCookie();
}

export const STATE = 'state-abcdefghijklmnop';

/** Better Auth's signed cookie value: token.base64(HMAC-SHA256(secret, token)), URL-encoded. */
async function signCookieValue(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(value)));
  return encodeURIComponent(`${value}.${btoa(String.fromCharCode(...sig))}`);
}
