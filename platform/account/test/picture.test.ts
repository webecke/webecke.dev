/** Everyone's goat: random at sign-up, the old pick kept for existing accounts, switchable at /picture. */
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { AVATARS, avatarOf, isAvatar, legacyAvatar, randomAvatar } from '../src/avatars';
import { exchangeCode, refreshPass } from '../src/app';
import { loadUser, setAvatar } from '../src/data';
import { call, deps, location, ORIGIN, signedInUser, STATE } from './helpers';

const storedAvatar = async (id: string) =>
  (await env.DB.prepare('select "avatar" from "user" where "id" = ?').bind(id).first<{ avatar: string | null }>())?.avatar;

const setStored = (id: string, value: string | null) =>
  env.DB.prepare('update "user" set "avatar" = ? where "id" = ?').bind(value, id).run();

/** A goat other than this one. */
const another = (name: string) => AVATARS.find((a) => a !== name)!;

function postPicture(cookie: string, body: BodyInit | null, headers: Record<string, string> = {}) {
  return call('/picture', {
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

describe('goats', () => {
  it('only names on the list count', () => {
    for (const name of AVATARS) expect(isAvatar(name)).toBe(true);
    for (const bad of ['', 'Coder', 'coder ', '../coder', 'constructor', '__proto__', 'toString', null, undefined, 3, ['coder']]) {
      expect(isAvatar(bad), String(bad)).toBe(false);
    }
  });

  it('a random pick reaches every goat', () => {
    const seen = new Set(Array.from({ length: 2000 }, randomAvatar));
    expect(seen.size).toBe(AVATARS.length);
  });

  it('a missing or unknown stored value falls back to the old pick from the id', () => {
    expect(avatarOf('u-1', 'wizard')).toBe('wizard');
    for (const bad of [null, '', 'javascript:alert(1)', '../../secret', 'Wizard']) expect(avatarOf('u-1', bad)).toBe(legacyAvatar('u-1'));
  });
});

describe('sign-up', () => {
  it('stores a goat for every new account, picked at random', async () => {
    const picks = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const { user } = await signedInUser();
      const avatar = await storedAvatar(user.id);
      expect(isAvatar(avatar), String(avatar)).toBe(true);
      picks.add(avatar!);
    }
    // Twelve sign-ups landing on one goat by chance: 20^-11.
    expect(picks.size).toBeGreaterThan(1);
  });
});

describe('the migration', () => {
  const backfill = () => {
    const m = env.TEST_MIGRATIONS.find((x) => x.name === '0003_user_avatar.sql');
    if (!m) throw new Error('migration 0003_user_avatar.sql not found');
    const queries = m.queries.filter((q) => !/\balter table\b/i.test(q));
    expect(queries).toHaveLength(1);
    return env.DB.prepare(queries[0]!).run();
  };

  it('gives existing accounts the goat they had (the old pick from their id), and leaves stored ones alone', async () => {
    const users = await Promise.all(Array.from({ length: 8 }, () => signedInUser()));
    for (const { user } of users) await setStored(user.id, null);
    // Ids of other shapes too, in case Better Auth's change.
    const odd = ['0', 'u-123', 'ABCdef_-xyz.789', 'x'.repeat(64)];
    for (const id of odd) {
      await env.DB.prepare(
        'insert into "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt") values (?, ?, ?, 1, 0, 0)',
      ).bind(id, 'Odd', `${crypto.randomUUID()}@example.com`).run();
    }
    const kept = await signedInUser();
    await setStored(kept.user.id, 'wizard');

    await backfill();

    for (const id of [...users.map((u) => u.user.id), ...odd]) expect(await storedAvatar(id), id).toBe(legacyAvatar(id));
    expect(await storedAvatar(kept.user.id)).toBe('wizard');
  });
});

describe('GET /picture', () => {
  it('sends a signed-out person to sign in, then back', async () => {
    const loc = location(await call('/picture'));
    expect(loc.pathname).toBe('/login');
    expect(loc.searchParams.get('return')).toBe('/picture');
  });

  it('shows every goat with this person’s picked, as a plain form', async () => {
    const { user, cookie } = await signedInUser();
    await setStored(user.id, 'gardener');
    const res = await call('/picture', { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    const html = await res.text();
    expect(html).toMatch(/<form [^>]*action="\/picture" method="post">/);
    for (const name of AVATARS) {
      expect(html).toContain(`value="${name}"`);
      expect(html).toContain(`src="/avatars/${name}.webp"`);
    }
    expect(html.match(/type="radio"/g)).toHaveLength(AVATARS.length);
    expect(html.match(/checked=""/g)).toHaveLength(1);
    expect(html).toMatch(/<input [^>]*checked="" value="gardener"\/>/);
    expect(html).not.toMatch(/<script|style="/);
    expect(html).not.toContain('data-flash');
  });

  it('says when the goat was saved', async () => {
    const { cookie } = await signedInUser();
    expect(await (await call('/picture?saved=1', { cookie })).text()).toContain('data-flash="ok"');
  });
});

describe('POST /picture', () => {
  it('saves the goat, everywhere it shows: Account’s pages and the next pass', async () => {
    const { user, cookie, session } = await signedInUser({ groups: ['family'] });
    const before = (await storedAvatar(user.id))!;
    const next = another(before);
    expect((await passFor(cookie, 'recipes'))!.user.picture).toBe(`${ORIGIN}/avatars/${before}.webp`);

    const res = await postPicture(cookie, new URLSearchParams({ avatar: next }));
    expect(res.status).toBe(303);
    expect(location(res).href).toBe(`${ORIGIN}/picture?saved=1`);
    expect(await storedAvatar(user.id)).toBe(next);

    // Account's header and home page.
    const home = await (await call('/', { cookie })).text();
    expect(home).toContain(`src="/avatars/${next}.webp"`);
    expect(home).not.toContain(`src="/avatars/${before}.webp"`);
    // The gate's next re-check of a pass it already holds, and a new pass.
    const refreshed = await refreshPass(deps(), session.id, user.id, 'recipes');
    expect(refreshed!.user.picture).toBe(`${ORIGIN}/avatars/${next}.webp`);
    expect((await passFor(cookie, 'recipes'))!.user.picture).toBe(`${ORIGIN}/avatars/${next}.webp`);
  });

  it('accepts our own form posts with Origin: null', async () => {
    const { user, cookie } = await signedInUser();
    const next = another((await storedAvatar(user.id))!);
    const res = await postPicture(cookie, new URLSearchParams({ avatar: next }), { origin: 'null', 'sec-fetch-site': 'same-origin' });
    expect(res.status).toBe(303);
    expect(await storedAvatar(user.id)).toBe(next);
  });

  it('refuses a goat that isn’t on the list, and anything that isn’t a form', async () => {
    const { user, cookie } = await signedInUser();
    const before = await storedAvatar(user.id);
    const bad: [BodyInit | null, Record<string, string>?][] = [
      [new URLSearchParams({ avatar: 'unicorn' })],
      [new URLSearchParams({ avatar: '../../secret' })],
      [new URLSearchParams({ avatar: 'Coder' })],
      [new URLSearchParams({ avatar: '__proto__' })],
      [new URLSearchParams({ avatar: '' })],
      [new URLSearchParams({ other: 'coder' })],
      [JSON.stringify({ avatar: 'coder' }), { 'content-type': 'application/json' }],
      [null],
    ];
    for (const [body, headers] of bad) {
      const res = await postPicture(cookie, body, headers);
      expect(res.status, String(body)).toBe(400);
    }
    expect(await storedAvatar(user.id)).toBe(before);
  });

  it('refuses posts from other sites, including sibling subdomains', async () => {
    const { user, cookie } = await signedInUser();
    const before = (await storedAvatar(user.id))!;
    const body = () => new URLSearchParams({ avatar: another(before) });
    const tries: Record<string, string>[] = [
      { origin: 'https://recipes.webecke.dev', 'sec-fetch-site': 'same-site' },
      { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      { origin: 'null', 'sec-fetch-site': 'same-site' },
      { origin: 'null', 'sec-fetch-site': 'cross-site' },
    ];
    for (const headers of tries) {
      expect((await postPicture(cookie, body(), headers)).status, JSON.stringify(headers)).toBe(403);
    }
    // No Origin and no fetch metadata (not a browser form): refused too.
    const bare = await call('/picture', { method: 'POST', cookie, body: body(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(bare.status).toBe(403);
    expect(await storedAvatar(user.id)).toBe(before);
  });

  it('needs someone signed in', async () => {
    const res = await postPicture('', new URLSearchParams({ avatar: 'coder' }));
    expect(res.status).toBe(401);
    expect(await res.text()).toContain('/login?return=%2Fpicture');
  });

  it('only GET and POST', async () => {
    const { cookie } = await signedInUser();
    expect((await call('/picture', { method: 'PUT', cookie })).status).toBe(405);
  });
});

describe('a bad stored value', () => {
  it('is never shown or passed on: the old pick is used instead', async () => {
    const { user, cookie } = await signedInUser({ groups: ['family'] });
    await setStored(user.id, 'javascript:alert(1)');
    const fallback = legacyAvatar(user.id);
    expect((await loadUser(env.DB, user.id))!.avatar).toBe(fallback);
    const html = await (await call('/', { cookie })).text();
    expect(html).toContain(`src="/avatars/${fallback}.webp"`);
    expect(html).not.toContain('javascript:');
    expect((await passFor(cookie, 'recipes'))!.user.picture).toBe(`${ORIGIN}/avatars/${fallback}.webp`);
  });

  it('can’t be written through setAvatar', async () => {
    const { user } = await signedInUser();
    const before = await storedAvatar(user.id);
    expect(await setAvatar(env.DB, user.id, 'evil')).toBe(false);
    expect(await setAvatar(env.DB, user.id, { toString: () => 'coder' })).toBe(false);
    expect(await storedAvatar(user.id)).toBe(before);
    expect(await setAvatar(env.DB, 'no-such-user', 'coder')).toBe(false);
  });
});
