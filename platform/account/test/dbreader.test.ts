import { env, exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { exchangeCode, findPeople, renewPass } from '../src/app';
import { devAccess, exchangeDevCode } from '../src/dbreader';
import { signingKey } from '../src/keys';
import { signRenewal } from '@webecke/sdk/token';
import { call, deps, location, signedInUser, STATE, testRegistry } from './helpers';

const authorizePath = (app: string, extra: Record<string, string> = {}) =>
  `/authorize?${new URLSearchParams({ app, state: STATE, ...extra })}`;

async function makeAdmin(userId: string) {
  await env.DB.prepare('update "user" set "isAdmin" = 1 where "id" = ?').bind(userId).run();
}

/** A one-time code from /authorize for this person, or throws. */
async function codeFor(cookie: string, app: string, d: Parameters<typeof call>[2] = {}): Promise<string> {
  const res = await call(authorizePath(app), { cookie }, d);
  expect(res.status).toBe(302);
  const code = location(res).searchParams.get('code');
  if (!code) throw new Error(`no code: ${location(res)}`);
  return code;
}

describe('the dev group', () => {
  it('exists from the start', async () => {
    const row = await env.DB.prepare('select "name" from "groups" where "name" = ?').bind('dev').first();
    expect(row).not.toBeNull();
  });
});

describe('GET /authorize?app=db (database reader sign-in)', () => {
  it('gives someone in dev a one-time code, sent back to db.webecke.dev', async () => {
    const { cookie } = await signedInUser({ groups: ['dev'] });
    const res = await call(authorizePath('db'), { cookie });
    expect(res.status).toBe(302);
    const loc = location(res);
    expect(loc.origin).toBe('https://db.webecke.dev');
    expect(loc.pathname).toBe('/_webecke/callback');
    expect(loc.searchParams.get('state')).toBe(STATE);
    expect(loc.searchParams.get('code')).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('lets admins in without being in dev', async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    await makeAdmin(user.id);
    expect(location(await call(authorizePath('db'), { cookie })).searchParams.get('code')).toBeTruthy();
  });

  it('shows everyone else the no-access page, and no code', async () => {
    for (const groups of [[], ['family'], ['family', 'friends']]) {
      const { cookie } = await signedInUser({ groups });
      const res = await call(authorizePath('db'), { cookie });
      expect(res.status).toBe(403);
      expect(res.headers.get('location')).toBeNull();
      expect(await res.text()).toContain('access to the database reader');
    }
  });

  it('a grant for an app called db does not count', async () => {
    const { cookie } = await signedInUser({ groups: ['family'], grants: [{ app: 'db', role: 'admin' }] });
    expect((await call(authorizePath('db'), { cookie })).status).toBe(403);
  });

  it('with prompt=none and no access, returns access_denied', async () => {
    const { cookie } = await signedInUser({ groups: ['family'] });
    const loc = location(await call(authorizePath('db', { prompt: 'none' }), { cookie }));
    expect(loc.origin).toBe('https://db.webecke.dev');
    expect(loc.searchParams.get('error')).toBe('access_denied');
    expect(loc.searchParams.get('code')).toBeNull();
  });

  it('an app in the registry named db cannot stand in for the reader', async () => {
    // The deploy refuses a reserved slug; this checks Account doesn't rely on that alone.
    const registry = { apps: [...testRegistry.apps, { slug: 'db', name: 'Fake', access: 'public' as const }] };
    const { cookie } = await signedInUser({ groups: ['family'] });
    expect((await call(authorizePath('db'), { cookie }, { registry })).status).toBe(403);

    const dev = await signedInUser({ groups: ['dev'] });
    const code = await codeFor(dev.cookie, 'db', { registry });
    // No user token for "db", even with such an entry.
    expect(await exchangeCode(deps({ registry }), code, 'db')).toBeNull();
    const renewal = await signRenewal({ userId: dev.user.id, sessionId: dev.session.id }, { issuer: env.ACCOUNT_ORIGIN, audience: 'db', privateKey: signingKey(env) });
    expect(await renewPass(deps({ registry }), renewal, 'db')).toBeNull();
  });
});

describe('exchangeDevCode (database reader RPC)', () => {
  it('swaps a reader code for who signed in and what they may read, once', async () => {
    const { user, session, cookie } = await signedInUser({ groups: ['dev', 'family'] });
    const code = await codeFor(cookie, 'db');
    const access = await exchangeDevCode(deps(), code);
    expect(access).toEqual({
      userId: user.id,
      sessionId: session.id,
      name: user.name,
      isAdmin: false,
      // recipes and board are family apps, blog is public; not "secret".
      apps: ['blog', 'board', 'recipes'],
      accountDb: false,
    });
    expect(JSON.stringify(access)).not.toContain(user.email);
    expect(await exchangeDevCode(deps(), code)).toBeNull();
  });

  it("won't take an app's code, and its own code won't work as an app's", async () => {
    const { cookie } = await signedInUser({ groups: ['dev', 'family'] });
    const appCode = await codeFor(cookie, 'recipes');
    expect(await exchangeDevCode(deps(), appCode)).toBeNull();
    // ...and that try didn't burn the app's code.
    expect(await exchangeCode(deps(), appCode, 'recipes')).not.toBeNull();

    const readerCode = await codeFor(cookie, 'db');
    expect(await exchangeCode(deps(), readerCode, 'recipes')).toBeNull();
    expect(await exchangeCode(deps(), readerCode, 'db')).toBeNull();
    expect(await exchangeDevCode(deps(), readerCode)).not.toBeNull();
  });

  it('refuses expired codes', async () => {
    const { cookie } = await signedInUser({ groups: ['dev'] });
    const code = await codeFor(cookie, 'db');
    expect(await exchangeDevCode(deps({ now: () => Date.now() + 61_000 }), code)).toBeNull();
  });

  it('refuses if they left dev after the code was made', async () => {
    const { user, cookie } = await signedInUser({ groups: ['dev'] });
    const code = await codeFor(cookie, 'db');
    await env.DB.prepare('delete from "user_groups" where "userId" = ? and "groupName" = ?').bind(user.id, 'dev').run();
    expect(await exchangeDevCode(deps(), code)).toBeNull();
  });

  it('refuses if they signed out after the code was made', async () => {
    const { session, cookie } = await signedInUser({ groups: ['dev'] });
    const code = await codeFor(cookie, 'db');
    await env.DB.prepare('delete from "session" where "id" = ?').bind(session.id).run();
    expect(await exchangeDevCode(deps(), code)).toBeNull();
  });

  it('rejects junk without throwing', async () => {
    for (const c of [undefined, null, {}, 'x', 'a'.repeat(43), 'a'.repeat(101)]) {
      expect(await exchangeDevCode(deps(), c)).toBeNull();
    }
  });
});

describe('devAccess (database reader RPC)', () => {
  it('lists the apps a dev can open: their groups, public apps and grants', async () => {
    const { user, session } = await signedInUser({ groups: ['dev', 'friends'], grants: [{ app: 'secret' }] });
    const access = await devAccess(deps(), session.id, user.id);
    expect(access).toMatchObject({ userId: user.id, isAdmin: false, apps: ['blog', 'board', 'secret'], accountDb: false });
  });

  it('a dev in no other group reads only public apps', async () => {
    const { user, session } = await signedInUser({ groups: ['dev'] });
    expect((await devAccess(deps(), session.id, user.id))!.apps).toEqual(['blog']);
  });

  it("gives admins every app's database and Account's", async () => {
    const { user, session } = await signedInUser();
    await makeAdmin(user.id);
    expect(await devAccess(deps(), session.id, user.id)).toMatchObject({
      isAdmin: true,
      apps: ['blog', 'board', 'recipes', 'secret'],
      accountDb: true,
    });
  });

  it('follows group changes straight away', async () => {
    const { user, session } = await signedInUser({ groups: ['dev'] });
    expect((await devAccess(deps(), session.id, user.id))!.apps).toEqual(['blog']);
    await env.DB.prepare('insert into "user_groups" ("userId", "groupName") values (?, ?)').bind(user.id, 'family').run();
    expect((await devAccess(deps(), session.id, user.id))!.apps).toEqual(['blog', 'board', 'recipes']);
  });

  it('says no to someone outside dev who is not an admin', async () => {
    const { user, session } = await signedInUser({ groups: ['family', 'friends'], grants: [{ app: 'secret', role: 'admin' }] });
    expect(await devAccess(deps(), session.id, user.id)).toBeNull();
  });

  it('says no once they leave dev', async () => {
    const { user, session } = await signedInUser({ groups: ['dev'] });
    await env.DB.prepare('delete from "user_groups" where "userId" = ?').bind(user.id).run();
    expect(await devAccess(deps(), session.id, user.id)).toBeNull();
  });

  it('says no once an admin stops being one (and is not in dev)', async () => {
    const { user, session } = await signedInUser();
    await makeAdmin(user.id);
    await env.DB.prepare('update "user" set "isAdmin" = 0 where "id" = ?').bind(user.id).run();
    expect(await devAccess(deps(), session.id, user.id)).toBeNull();
  });

  it('says no once they sign out of Account', async () => {
    const { user, session, cookie } = await signedInUser({ groups: ['dev'] });
    expect((await call('/logout', { method: 'POST', cookie, headers: { origin: 'https://account.webecke.dev' } })).status).toBe(303);
    expect(await devAccess(deps(), session.id, user.id)).toBeNull();
  });

  it('says no once the sign-in expires', async () => {
    const { user, session } = await signedInUser({ groups: ['dev'] });
    expect(await devAccess(deps({ now: () => Date.now() + 31 * 24 * 60 * 60 * 1000 }), session.id, user.id)).toBeNull();
  });

  it("won't lend one person's sign-in to another", async () => {
    const a = await signedInUser({ groups: ['dev'] });
    const b = await signedInUser({ groups: ['dev'] });
    expect(await devAccess(deps(), a.session.id, b.user.id)).toBeNull();
  });

  it('rejects junk without throwing', async () => {
    const { user, session } = await signedInUser({ groups: ['dev'] });
    for (const [s, u] of [
      ['', user.id],
      ['x'.repeat(129), user.id],
      ['missing-session', user.id],
      [session.id, ''],
      [undefined, user.id],
      [{}, []],
    ]) {
      expect(await devAccess(deps(), s, u)).toBeNull();
    }
  });
});

describe('names for the reader', () => {
  it("findPeople by ids works for the reader's apps and never returns emails", async () => {
    const dev = await signedInUser({ groups: ['dev', 'family'] });
    const other = await signedInUser({ groups: ['family'] });
    const res = await findPeople(deps({ peopleLimit: { limit: async () => ({ success: true }) } }), dev.session.id, dev.user.id, 'recipes', {
      ids: [other.user.id],
    });
    expect(res).toEqual({ ok: true, people: [expect.objectContaining({ id: other.user.id, name: other.user.name })] });
    expect(JSON.stringify(res)).not.toContain('@');
  });
});

describe('the deployed Worker', () => {
  it("exposes the reader's RPC methods", async () => {
    const rpc = (exports as unknown as {
      AccountRPC: { exchangeDevCode(c: string): Promise<unknown>; devAccess(s: string, u: string): Promise<unknown> };
    }).AccountRPC;
    expect(await rpc.exchangeDevCode('a'.repeat(43))).toBeNull();
    expect(await rpc.devAccess('missing', 'nobody')).toBeNull();
  });
});
