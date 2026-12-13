/** Profiles (/profile) and apps' people search and lookup (the findPeople RPC). */
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import { exchangeCode, findPeople } from '../src/app';
import { cleanDisplayName } from '../src/people';
import { call, deps, location, ORIGIN, signedInUser, STATE } from './helpers';

type Opts = Parameters<typeof signedInUser>[0] & { visibility?: 'public' | 'private'; displayName?: string };

/** Names in each test share a tag no other test uses, so searches only see this test's people. */
const newTag = () => `Zq${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`;

async function person(name: string, opts: Opts = {}) {
  const p = await signedInUser(opts);
  await env.DB.prepare('update "user" set "name" = ?, "displayName" = ?, "visibility" = ? where "id" = ?')
    .bind(name, opts.displayName ?? null, opts.visibility ?? 'public', p.user.id)
    .run();
  return { ...p, id: p.user.id, email: p.user.email };
}

const search = (me: { id: string; session: { id: string } }, app: string, query: string, d = deps()) =>
  findPeople(d, me.session.id, me.id, app, { query });
const lookup = (me: { id: string; session: { id: string } }, app: string, ids: string[], d = deps()) =>
  findPeople(d, me.session.id, me.id, app, { ids });

/** The ids a search or lookup found, sorted. */
async function idsOf(result: ReturnType<typeof findPeople>): Promise<string[]> {
  const r = await result;
  if (!r.ok) throw new Error(`expected people, got ${r.error}`);
  return r.people.map((p) => p.id).sort();
}
const sorted = (...people: { id: string }[]) => people.map((p) => p.id).sort();

const stored = (id: string) =>
  env.DB.prepare('select "displayName", "visibility" from "user" where "id" = ?').bind(id).first<{ displayName: string | null; visibility: string }>();

function postProfile(cookie: string, body: BodyInit | null, headers: Record<string, string> = {}) {
  return call('/profile', {
    method: 'POST',
    cookie,
    body,
    headers: { origin: ORIGIN, 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded', ...headers },
  });
}

async function passFor(cookie: string, app: string) {
  const res = await call(`/authorize?${new URLSearchParams({ app, state: STATE })}`, { cookie });
  return exchangeCode(deps(), location(res).searchParams.get('code')!, app);
}

describe('profiles', () => {
  it('start public, with the Google name, for new accounts and (by the migration’s default) old ones', async () => {
    const { user } = await signedInUser();
    expect(await stored(user.id)).toEqual({ displayName: null, visibility: 'public' });
    const id = `old-${crypto.randomUUID()}`;
    await env.DB.prepare('insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt") values (?, ?, ?, 1, 0, 0)')
      .bind(id, 'Old', `${id}@example.com`)
      .run();
    expect(await stored(id)).toEqual({ displayName: null, visibility: 'public' });
  });

  it('only take public or private', async () => {
    const { user } = await signedInUser();
    await expect(env.DB.prepare('update "user" set "visibility" = ? where "id" = ?').bind('everyone', user.id).run()).rejects.toThrow();
  });

  it('display names: trimmed, ≤ 60 characters, no control or invisible formatting characters', () => {
    expect(cleanDisplayName('  Grandma   Jo ')).toBe('Grandma Jo');
    expect(cleanDisplayName('')).toBeNull();
    expect(cleanDisplayName('   ')).toBeNull();
    expect(cleanDisplayName('Émile 🐐')).toBe('Émile 🐐');
    expect(cleanDisplayName('The 👨‍👩‍👧 Smiths')).toBe('The 👨‍👩‍👧 Smiths');
    expect(cleanDisplayName('x'.repeat(60))).toBe('x'.repeat(60));
    expect(cleanDisplayName('🐐'.repeat(60))).toBe('🐐'.repeat(60));
    for (const bad of ['x'.repeat(61), 'Mom\u0000', 'Mom‮evil', 'a⁦b', 'Mom​', 'a', null, undefined, 3, ['Mom']]) {
      expect(cleanDisplayName(bad), JSON.stringify(bad)).toBeUndefined();
    }
  });
});

describe('your apps: the name and "who can find you" dialogs', () => {
  it('a small pencil and a Public/Private icon by the email open the shared Dialog, without JavaScript', async () => {
    const p = await person('Pat Google', { displayName: 'Pat' });
    const html = await (await call('/', { cookie: p.cookie })).text();
    expect(html).toMatch(/<button type="button" command="show-modal" commandfor="name-dialog"[^>]*aria-label="Change your name"/);
    expect(html).toMatch(/<button type="button" command="show-modal" commandfor="visibility-dialog"[^>]*aria-label="Who can find you: public"[^>]*data-visibility-now="public"/);
    // The icon sits on the email's line.
    expect(html).toMatch(new RegExp(`<p [^>]*>${p.email.replace(/[.]/g, '\\.')}</p><button [^>]*commandfor="visibility-dialog"`));
    for (const id of ['name-dialog', 'visibility-dialog']) {
      expect(html).toMatch(new RegExp(`<dialog id="${id}" data-slot="dialog"[^>]*closedby="any"`));
      expect(html).toMatch(new RegExp(`command="close" commandfor="${id}"[^>]*aria-label="Close"`));
    }
    expect(html).not.toMatch(/<dialog[^>]*\sopen(=|\s|>)/);
    // Save sits in the footer and names its form.
    expect(html).toMatch(/<form id="name-form" [^>]*action="\/profile" method="post"/);
    expect(html).toMatch(/<form id="visibility-form" [^>]*action="\/profile" method="post"/);
    expect(html).toMatch(/<button [^>]*type="submit" form="name-form"[^>]*>Save<\/button>/);
    expect(html).toMatch(/<button [^>]*type="submit" form="visibility-form"[^>]*>Save<\/button>/);
    expect(html).toMatch(/<input [^>]*name="name"[^>]*value="Pat"/);
    expect(html).toContain('placeholder="Pat Google"');
    expect(html).toMatch(/<input [^>]*checked="" value="public"\/>/);
    expect(html).not.toMatch(/<script|style="/);
  });

  it('shows a lock for private people', async () => {
    const p = await person('Pat', { visibility: 'private' });
    const html = await (await call('/', { cookie: p.cookie })).text();
    expect(html).toMatch(/aria-label="Who can find you: private"[^>]*data-visibility-now="private"/);
    expect(html).toMatch(/<input [^>]*checked="" value="private"\/>/);
  });

  it('there’s no separate profile page', async () => {
    const { cookie } = await signedInUser();
    expect((await call('/profile', { cookie })).status).toBe(405);
  });
});

describe('POST /profile', () => {
  it('saves the name on its own; it shows on Account and in the next pass', async () => {
    const p = await person('Patricia Example', { groups: ['family'], visibility: 'private' });
    const res = await postProfile(p.cookie, new URLSearchParams({ name: '  Grandma  Pat ' }));
    expect(res.status).toBe(303);
    expect(location(res).href).toBe(`${ORIGIN}/?profile=name`);
    expect(await stored(p.id)).toEqual({ displayName: 'Grandma Pat', visibility: 'private' });
    const home = await (await call('/?profile=name', { cookie: p.cookie })).text();
    expect(home).toContain('data-flash="ok"');
    expect(home).toContain('Your name is saved');
    expect(home).toContain('Hi, Grandma!');
    expect((await passFor(p.cookie, 'recipes'))!.user.name).toBe('Grandma Pat');

    // Empty goes back to the Google name.
    expect((await postProfile(p.cookie, new URLSearchParams({ name: '' }))).status).toBe(303);
    expect(await stored(p.id)).toEqual({ displayName: null, visibility: 'private' });
    expect((await passFor(p.cookie, 'recipes'))!.user.name).toBe('Patricia Example');
  });

  it('saves who can find you on its own, and says what it means', async () => {
    const p = await person('Pat', { displayName: 'Grandma Pat' });
    const res = await postProfile(p.cookie, new URLSearchParams({ visibility: 'private' }));
    expect(res.status).toBe(303);
    expect(location(res).href).toBe(`${ORIGIN}/?profile=visibility`);
    expect(await stored(p.id)).toEqual({ displayName: 'Grandma Pat', visibility: 'private' });
    expect(await (await call('/?profile=visibility', { cookie: p.cookie })).text()).toContain('Only people in your groups can find you now');
    await postProfile(p.cookie, new URLSearchParams({ visibility: 'public' }));
    expect(await (await call('/?profile=visibility', { cookie: p.cookie })).text()).toContain('Anyone signed in can find you');
  });

  it('refuses bad names, bad choices, nothing to save and anything that isn’t a form', async () => {
    const p = await person('Pat', { displayName: 'Before' });
    const bad: [BodyInit | null, Record<string, string>?][] = [
      [new URLSearchParams({ name: 'x'.repeat(61) })],
      [new URLSearchParams({ name: 'Mom‮evil' })],
      [new URLSearchParams({ name: 'Mom', visibility: 'everyone' })],
      [new URLSearchParams({ visibility: 'everyone' })],
      [new URLSearchParams({ visibility: '' })],
      [new URLSearchParams({ other: 'x' })],
      [JSON.stringify({ name: 'Mom', visibility: 'public' }), { 'content-type': 'application/json' }],
      [null],
    ];
    for (const [body, headers] of bad) {
      expect((await postProfile(p.cookie, body, headers)).status, String(body)).toBe(400);
    }
    expect(await stored(p.id)).toEqual({ displayName: 'Before', visibility: 'public' });
  });

  it('refuses posts from other sites, including sibling subdomains', async () => {
    const p = await person('Pat');
    const body = () => new URLSearchParams({ name: 'Hacked', visibility: 'private' });
    for (const headers of [
      { origin: 'https://recipes.webecke.dev', 'sec-fetch-site': 'same-site' },
      { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      { origin: 'null', 'sec-fetch-site': 'same-site' },
    ]) {
      expect((await postProfile(p.cookie, body(), headers)).status, JSON.stringify(headers)).toBe(403);
    }
    const bare = await call('/profile', { method: 'POST', cookie: p.cookie, body: body(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(bare.status).toBe(403);
    expect(await stored(p.id)).toEqual({ displayName: null, visibility: 'public' });
  });

  it('needs someone signed in', async () => {
    expect((await postProfile('', new URLSearchParams({ visibility: 'public' }))).status).toBe(401);
  });
});

describe('findPeople: searching from an app', () => {
  it('finds only people who can open the app: family in a family app', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    const mom = await person(`${t} Mom`, { groups: ['family'] });
    const friend = await person(`${t} Friend`, { groups: ['friends'] });
    const granted = await person(`${t} Granted`, { grants: [{ app: 'recipes' }] });
    const stranger = await person(`${t} Stranger`);
    const admin = await person(`${t} Admin`);
    await env.DB.prepare('update "user" set "isAdmin" = 1 where "id" = ?').bind(admin.id).run();

    expect(await idsOf(search(me, 'recipes', t))).toEqual(sorted(mom, granted, admin));
    // Friends can open the board games app too.
    expect(await idsOf(search(me, 'board', t))).toEqual(sorted(mom, friend, admin));
    // A public app: everyone.
    expect(await idsOf(search(me, 'blog', t))).toEqual(sorted(mom, friend, granted, stranger, admin));
  });

  it('never finds yourself', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    expect(await idsOf(search(me, 'blog', t))).toEqual([]);
  });

  it('private people: only people sharing a group with them find them', async () => {
    const t = newTag();
    const mom = await person(`${t} Mom`, { groups: ['family'], visibility: 'private' });
    const sister = await person(`${t} Sister`, { groups: ['family', 'friends'] });
    const friend = await person(`${t} Friend`, { groups: ['friends'] });
    const stranger = await person(`${t} Stranger`);
    const quiet = await person(`${t} Quiet`, { visibility: 'private' });

    // Sister shares family with Mom.
    expect(await idsOf(search(sister, 'blog', t))).toEqual(sorted(mom, friend, stranger));
    // Friend and stranger don't: Mom and Quiet stay hidden from them, even in a public app.
    expect(await idsOf(search(friend, 'blog', t))).toEqual(sorted(sister, stranger));
    expect(await idsOf(search(stranger, 'blog', t))).toEqual(sorted(sister, friend));
    // Nor by a lookup.
    expect(await idsOf(lookup(stranger, 'blog', [mom.id, quiet.id]))).toEqual([]);
    expect(await idsOf(lookup(sister, 'blog', [mom.id, quiet.id]))).toEqual(sorted(mom));
  });

  it('gives an id, a name and a goat, never an email', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    const mom = await person(`${t} Mom`, { groups: ['family'] });
    await env.DB.prepare('update "user" set "avatar" = \'gardener\', "image" = ? where "id" = ?').bind('https://lh3.googleusercontent.com/a/x', mom.id).run();
    const r = await search(me, 'recipes', t);
    expect(r).toEqual({ ok: true, people: [{ id: mom.id, name: `${t} Mom`, picture: `${ORIGIN}/avatars/gardener.webp` }] });
    expect(JSON.stringify(r)).not.toContain('@');
  });

  it('matches the name people chose, not their Google name, anywhere in it and ignoring case', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    const gma = await person(`Margaret ${t}`, { groups: ['family'], displayName: `Grandma ${t}` });
    expect(await idsOf(search(me, 'recipes', `grandma ${t.toLowerCase()}`))).toEqual(sorted(gma));
    expect(await idsOf(search(me, 'recipes', t.toUpperCase()))).toEqual(sorted(gma));
    expect(await idsOf(search(me, 'recipes', `Margaret ${t}`))).toEqual([]);
    const r = await search(me, 'recipes', t);
    expect(r.ok && r.people[0]!.name).toBe(`Grandma ${t}`);
  });

  it('finds someone by their exact email only, under the same rules', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    const mom = await person(`${t} Mom`, { groups: ['family'], visibility: 'private' });
    const stranger = await person(`${t} Stranger`);
    const quiet = await person(`${t} Quiet`, { visibility: 'private' });
    expect(await idsOf(search(me, 'recipes', mom.email.toUpperCase()))).toEqual(sorted(mom));
    expect(await idsOf(search(me, 'recipes', mom.email.slice(0, -2)))).toEqual([]);
    expect(await idsOf(search(me, 'recipes', mom.email.split('@')[0]!))).toEqual([]);
    expect(await idsOf(search(me, 'recipes', '@example.com'))).toEqual([]);
    // Not someone who can't open the app, nor a private person outside your groups.
    expect(await idsOf(search(me, 'recipes', stranger.email))).toEqual([]);
    expect(await idsOf(search(me, 'blog', quiet.email))).toEqual([]);
  });

  it('treats % and _ as plain characters', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    const pct = await person(`${t} A%B`, { groups: ['family'] });
    await person(`${t} AxB`, { groups: ['family'] });
    expect(await idsOf(search(me, 'recipes', `${t} A%B`))).toEqual(sorted(pct));
    expect(await idsOf(search(me, 'recipes', `${t} A_B`))).toEqual([]);
  });

  it('returns at most 20 people, by name', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    for (let i = 0; i < 22; i++) await person(`${t} ${String(i).padStart(2, '0')}`, { groups: ['family'] });
    const r = await search(me, 'recipes', t);
    expect(r.ok && r.people.map((p) => p.name)).toEqual(Array.from({ length: 20 }, (_, i) => `${t} ${String(i).padStart(2, '0')}`));
  });
});

describe('findPeople: looking people up by id', () => {
  it('includes yourself and people who have since lost access to the app; skips unknown ids', async () => {
    const t = newTag();
    const me = await person(`${t} Me`, { groups: ['family'] });
    const mom = await person(`${t} Mom`, { groups: ['family'] });
    const left = await person(`${t} Left`);
    const r = await lookup(me, 'recipes', [me.id, mom.id, left.id, 'no-such-id', mom.id]);
    expect(await idsOf(Promise.resolve(r))).toEqual(sorted(me, mom, left));
  });
});

describe('findPeople: who may ask', () => {
  it('only while the sign-in is on, and it’s theirs', async () => {
    const me = await person('Me', { groups: ['family'] });
    const other = await person('Other', { groups: ['family'] });
    expect(await findPeople(deps(), me.session.id, other.id, 'recipes', { query: 'Me' })).toEqual({ ok: false, error: 'signed_out' });
    expect(await findPeople(deps({ now: () => Date.now() + 31 * 24 * 60 * 60 * 1000 }), me.session.id, me.id, 'recipes', { query: 'Me' })).toEqual({
      ok: false,
      error: 'signed_out',
    });
    expect((await call('/logout', { method: 'POST', cookie: me.cookie, headers: { origin: ORIGIN } })).status).toBe(303);
    expect(await search(me, 'recipes', 'Other')).toEqual({ ok: false, error: 'signed_out' });
  });

  it('only from an app they can open', async () => {
    const t = newTag();
    const outsider = await person(`${t} Outsider`);
    await person(`${t} Mom`, { groups: ['family'] });
    expect(await search(outsider, 'recipes', t)).toEqual({ ok: false, error: 'signed_out' });
    expect(await lookup(outsider, 'recipes', [outsider.id])).toEqual({ ok: false, error: 'signed_out' });
    expect((await search(outsider, 'blog', t)).ok).toBe(true);
  });

  it('refuses junk without throwing', async () => {
    const me = await person('Me', { groups: ['family'] });
    const bad: unknown[] = [
      { query: 'a' },
      { query: ' a ' },
      { query: '' },
      { query: 'x'.repeat(101) },
      { query: 'Mo', ids: [me.id] },
      { ids: [] },
      { ids: Array.from({ length: 51 }, (_, i) => `id-${i}`) },
      { ids: ['x'.repeat(129)] },
      { ids: [3] },
      { ids: 'abc' },
      { query: 3 },
      {},
      null,
      'Mom',
    ];
    for (const request of bad) {
      expect(await findPeople(deps(), me.session.id, me.id, 'recipes', request), JSON.stringify(request)).toEqual({ ok: false, error: 'bad_request' });
    }
    for (const [s, u, a] of [
      [me.session.id, me.id, 'nope'],
      ['', me.id, 'recipes'],
      [me.session.id, 'x'.repeat(129), 'recipes'],
      [3, me.id, 'recipes'],
    ] as unknown[][]) {
      expect(await findPeople(deps(), s, u, a, { query: 'Mom' })).toEqual({ ok: false, error: 'bad_request' });
    }
  });

  it('is rate limited per person', async () => {
    const me = await person('Me', { groups: ['family'] });
    const limit = vi.fn(async ({ key }: { key: string }) => ({ success: key !== me.id }));
    expect(await search(me, 'recipes', 'Mom', deps({ peopleLimit: { limit } }))).toEqual({ ok: false, error: 'rate_limited' });
    expect(limit).toHaveBeenCalledWith({ key: me.id });
    const other = await person('Other', { groups: ['family'] });
    expect((await search(other, 'recipes', 'Mom', deps({ peopleLimit: { limit } }))).ok).toBe(true);
  });

  it('the deployed Worker uses its rate limit binding', async () => {
    expect(env.PEOPLE_LIMIT).toBeDefined();
    const me = await person('Me', { groups: ['family'] });
    expect((await search(me, 'recipes', 'Mom')).ok).toBe(true);
  });

  it('is on the RPC entrypoint', async () => {
    const rpc = (exports as unknown as { AccountRPC: { findPeople(s: string, u: string, a: string, r: unknown): Promise<unknown> } }).AccountRPC;
    // The deployed registry is the real one, so ask about an app that isn't in it.
    expect(await rpc.findPeople('missing', 'nobody', 'no-such-app', { query: 'Mom' })).toEqual({ ok: false, error: 'bad_request' });
  });
});
