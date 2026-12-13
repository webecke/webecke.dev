import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { exchangeCode } from '../src/app';
import { createTicket, loadSubject, loadUser } from '../src/data';
import { call, deps, location, ORIGIN, signedInUser } from './helpers';

async function adminUser(opts: Parameters<typeof signedInUser>[0] = {}) {
  const u = await signedInUser(opts);
  await env.DB.prepare('update "user" set "isAdmin" = 1 where "id" = ?').bind(u.user.id).run();
  return u;
}

function post(path: string, cookie: string, fields: Record<string, string | string[]>, headers: Record<string, string> = {}) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) body.append(k, x);
  return call(path, {
    method: 'POST',
    cookie,
    body,
    headers: { origin: ORIGIN, 'sec-fetch-site': 'same-origin', 'content-type': 'application/x-www-form-urlencoded', ...headers },
  });
}

/** A fresh group name: tests in this file share one database. */
const newGroup = () => `g${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;

async function subjectOf(id: string) {
  const user = await loadUser(env.DB, id);
  if (!user) return null;
  return loadSubject(env.DB, user);
}

describe('who can use /admin', () => {
  it('sends signed-out people to sign in, coming back to the same page', async () => {
    const res = await call('/admin/people/abc?x=1');
    expect(res.status).toBe(302);
    const loc = location(res);
    expect(loc.pathname).toBe('/login');
    expect(loc.searchParams.get('return')).toBe('/admin/people/abc?x=1');
  });

  it('refuses signed-out POSTs', async () => {
    const res = await call('/admin/groups', { method: 'POST', body: new URLSearchParams({ name: 'x' }) });
    expect(res.status).toBe(401);
  });

  it('shows non-admins a 403 and ignores their changes', async () => {
    const { cookie, user } = await signedInUser();
    expect((await call('/admin', { cookie })).status).toBe(403);
    const res = await post(`/admin/people/${user.id}/admin`, cookie, { admin: 'on' });
    expect(res.status).toBe(403);
    expect((await loadUser(env.DB, user.id))?.isAdmin).toBe(false);
    const res2 = await post(`/admin/people/${user.id}/groups`, cookie, { group: 'family' });
    expect(res2.status).toBe(403);
    expect((await subjectOf(user.id))?.groups).toEqual([]);
  });

  it('checks admin status on every request, not at sign-in', async () => {
    const { cookie, user } = await adminUser();
    expect((await call('/admin', { cookie })).status).toBe(200);
    await env.DB.prepare('update "user" set "isAdmin" = 0 where "id" = ?').bind(user.id).run();
    expect((await call('/admin', { cookie })).status).toBe(403);
  });

  it('refuses changes posted from other sites, including sibling subdomains', async () => {
    const { cookie } = await adminUser();
    const { user: target } = await signedInUser();
    const path = `/admin/people/${target.id}/admin`;
    const tries: Record<string, string>[] = [
      { origin: 'https://recipes.webecke.dev', 'sec-fetch-site': 'same-site' },
      { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      { origin: 'null', 'sec-fetch-site': 'same-site' },
      { origin: 'null', 'sec-fetch-site': 'cross-site' },
    ];
    for (const headers of tries) {
      const res = await post(path, cookie, { admin: 'on' }, headers);
      expect(res.status, JSON.stringify(headers)).toBe(403);
    }
    // No Origin and no fetch metadata (not a browser form): refused too.
    const bare = await call(path, {
      method: 'POST',
      cookie,
      body: new URLSearchParams({ admin: 'on' }),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
    });
    expect(bare.status).toBe(403);
    expect((await loadUser(env.DB, target.id))?.isAdmin).toBe(false);
  });

  it('accepts our own form posts, including ones with Origin: null', async () => {
    const { cookie } = await adminUser();
    const { user: target } = await signedInUser();
    const res = await post(`/admin/people/${target.id}/admin`, cookie, { admin: 'on' }, { origin: 'null' });
    expect(res.status).toBe(303);
    expect((await loadUser(env.DB, target.id))?.isAdmin).toBe(true);
  });

  it('rejects bodies that aren’t form posts, other methods, and unknown paths', async () => {
    const { cookie, user } = await adminUser();
    const json = await call(`/admin/people/${user.id}/groups`, {
      method: 'POST',
      cookie,
      body: JSON.stringify({ group: 'family' }),
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
    });
    expect(json.status).toBe(400);
    expect((await call('/admin', { method: 'PUT', cookie, headers: { origin: ORIGIN } })).status).toBe(405);
    expect((await call('/admin/nope', { cookie })).status).toBe(404);
    expect((await call('/admin/people/no-such-person', { cookie })).status).toBe(404);
    expect((await call('/admin/people/bad%20id', { cookie })).status).toBe(404);
    expect((await post('/admin/people/no-such-person/groups', cookie, { group: 'family' })).status).toBe(404);
    expect((await post('/admin/people/x/explode', cookie, {})).status).toBe(404);
  });
});

describe('admin overview', () => {
  it('lists people × groups, pending memberships and apps, with the usual security headers', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser({ groups: ['friends'], grants: [{ app: 'secret', role: 'admin' }] });
    await env.DB.prepare('insert or ignore into "pending_memberships" ("email", "groupName") values (?, ?)').bind('later@example.com', 'family').run();
    const res = await call('/admin', { cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('cache-control')).toBe('no-store');
    const html = await res.text();
    expect(html).toContain(`href="/admin/people/${user.id}"`);
    expect(html).toContain(user.email);
    expect(html).toMatch(/<th[^>]*>family<\/th>/);
    expect(html).toMatch(/<th[^>]*>friends<\/th>/);
    expect(html).toContain(`data-person="${user.id}"`);
    expect(html).toContain('data-in-group="friends"');
    expect(html).toContain('secret (admin)');
    expect(html).toContain('later@example.com');
    // Apps, with their access.
    expect(html).toContain('https://recipes.webecke.dev/');
    expect(html).toContain('family, friends');
    expect(html).toContain('grants only');
    // Groups apps use can't be deleted.
    expect(html).toMatch(/used by recipes, board/);
  });

  it('escapes names people chose for themselves', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser();
    await env.DB.prepare('update "user" set "name" = ? where "id" = ?').bind('<img src=x onerror=alert(1)>', user.id).run();
    const overview = await (await call('/admin', { cookie })).text();
    const person = await (await call(`/admin/people/${user.id}`, { cookie })).text();
    for (const html of [overview, person]) {
      expect(html).not.toContain('<img src=x');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    }
  });

  it('only shows known messages', async () => {
    const { cookie } = await adminUser();
    const ok = await (await call('/admin?done=group-created', { cookie })).text();
    expect(ok).toContain('Group created.');
    expect(ok).toContain('data-flash="ok"');
    expect(await (await call('/admin?done=bad-email', { cookie })).text()).toContain('data-flash="error"');
    const html = await (await call('/admin?done=%3Cscript%3E', { cookie })).text();
    expect(html).not.toContain('data-flash');
    expect(html).not.toContain('<script>');
  });

  it('warns about groups apps use that don’t exist', async () => {
    const { cookie } = await adminUser();
    const html = await (
      await call('/admin', { cookie }, { registry: { apps: [{ slug: 'cousins', name: 'Cousins', access: ['cousins'] }] } })
    ).text();
    expect(html).toContain('match nobody: cousins');
  });

  it('shows the goat each person picked', async () => {
    const { cookie } = await adminUser();
    const { user: person } = await signedInUser();
    await env.DB.prepare('update "user" set "avatar" = \'royal\' where "id" = ?').bind(person.id).run();
    const row = (await (await call('/admin', { cookie })).text()).split(`data-person="${person.id}"`)[1]!.split('</tr>')[0];
    expect(row).toContain('src="/avatars/royal.webp"');
    expect(await (await call(`/admin/people/${person.id}`, { cookie })).text()).toContain('src="/avatars/royal.webp"');
  });
});

describe('changing someone’s groups', () => {
  it('applies the checkboxes, ignoring groups that don’t exist', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser({ groups: ['friends'] });
    const res = await post(`/admin/people/${user.id}/groups`, cookie, { shown: ['family', 'friends'], group: ['family', 'nope', 'Family', 'family'] });
    expect(res.status).toBe(303);
    expect(location(res).pathname).toBe(`/admin/people/${user.id}`);
    expect(location(res).searchParams.get('done')).toBe('groups-saved');
    // Passes are re-checked with Account about once a minute (the gate's refreshPass).
    const flash = await (await call(`/admin/people/${user.id}?done=groups-saved`, { cookie })).text();
    expect(flash).toContain('Apps they already have open notice within about a minute.');
    expect(flash).not.toContain('30 minutes');
    expect((await subjectOf(user.id))?.groups).toEqual(['family']);
    // Nothing ticked: no groups.
    await post(`/admin/people/${user.id}/groups`, cookie, { shown: ['family', 'friends'] });
    expect((await subjectOf(user.id))?.groups).toEqual([]);
  });

  it('keeps a membership added since the page was shown', async () => {
    const { cookie } = await adminUser();
    const extra = newGroup();
    await post('/admin/groups', cookie, { name: extra });
    const { user } = await signedInUser({ groups: ['family'] });
    // The page showed family and friends; meanwhile they were added to another group.
    await post('/admin/pending', cookie, { email: user.email, group: extra });
    await post(`/admin/people/${user.id}/groups`, cookie, { shown: ['family', 'friends'], group: ['friends'] });
    expect((await subjectOf(user.id))?.groups).toEqual([extra, 'friends'].sort());
  });

  it('opens and closes group-only apps', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser();
    const code = () => createTicket(env.DB, { kind: 'code', app: 'recipes', userId: user.id, ttlMs: 60_000 });
    expect(await exchangeCode(deps(), await code(), 'recipes')).toBeNull();
    await post(`/admin/people/${user.id}/groups`, cookie, { shown: ['family', 'friends'], group: 'family' });
    expect((await exchangeCode(deps(), await code(), 'recipes'))?.user.groups).toEqual(['family']);
    await post(`/admin/people/${user.id}/groups`, cookie, { shown: ['family', 'friends'] });
    expect(await exchangeCode(deps(), await code(), 'recipes')).toBeNull();
  });

  it('shows their groups as ticked boxes', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser({ groups: ['friends'] });
    const html = await (await call(`/admin/people/${user.id}`, { cookie })).text();
    const box = (g: string) => new RegExp(`<input[^>]*name="group"[^>]*value="${g}"[^>]*>`).exec(html)?.[0] ?? '';
    expect(box('friends')).toContain('checked=""');
    expect(box('family')).not.toBe('');
    expect(box('family')).not.toContain('checked');
    expect(html).toContain('<input type="hidden" name="shown" value="family"/>');
  });
});

describe('admins', () => {
  it('makes and unmakes admins', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser();
    expect(location(await post(`/admin/people/${user.id}/admin`, cookie, { admin: 'on' })).searchParams.get('done')).toBe('admin-on');
    expect((await loadUser(env.DB, user.id))?.isAdmin).toBe(true);
    expect(location(await post(`/admin/people/${user.id}/admin`, cookie, { admin: 'off' })).searchParams.get('done')).toBe('admin-off');
    expect((await loadUser(env.DB, user.id))?.isAdmin).toBe(false);
    expect((await post(`/admin/people/${user.id}/admin`, cookie, { admin: 'maybe' })).status).toBe(400);
  });

  it('can’t end up with no admins when two admins remove each other at once', async () => {
    const a = await adminUser();
    const b = await adminUser();
    // Only these two are admins (other tests' admins are demoted first).
    await env.DB.prepare('update "user" set "isAdmin" = 0 where "id" not in (?, ?)').bind(a.user.id, b.user.id).run();
    const [ra, rb] = await Promise.all([
      post(`/admin/people/${b.user.id}/admin`, a.cookie, { admin: 'off' }),
      post(`/admin/people/${a.user.id}/admin`, b.cookie, { admin: 'off' }),
    ]);
    const outcomes = [location(ra).searchParams.get('done'), location(rb).searchParams.get('done')].sort();
    expect(outcomes).toEqual(['admin-off', 'last-admin']);
    const { n } = (await env.DB.prepare('select count(*) as n from "user" where "isAdmin" = 1').first<{ n: number }>())!;
    expect(n).toBe(1);
  });

  it('can’t end up with no admins when two admins delete each other at once', async () => {
    const a = await adminUser();
    const b = await adminUser();
    await env.DB.prepare('update "user" set "isAdmin" = 0 where "id" not in (?, ?)').bind(a.user.id, b.user.id).run();
    const [ra, rb] = await Promise.all([
      post(`/admin/people/${b.user.id}/delete`, a.cookie, { confirm: 'yes' }),
      post(`/admin/people/${a.user.id}/delete`, b.cookie, { confirm: 'yes' }),
    ]);
    // One goes through. The other is refused, or finds its sender already deleted (401).
    const outcomes = [ra, rb].map((r) => (r.status === 303 ? location(r).searchParams.get('done') : String(r.status)));
    expect(outcomes.filter((o) => o === 'deleted')).toHaveLength(1);
    expect(outcomes.filter((o) => o !== 'deleted')[0]).toMatch(/^(last-admin|401)$/);
    const { n } = (await env.DB.prepare('select count(*) as n from "user" where "isAdmin" = 1').first<{ n: number }>())!;
    expect(n).toBe(1);
  });

  it('warns that ADMIN_EMAILS addresses come back as admins', async () => {
    const { cookie } = await adminUser();
    const listed = await adminUser({ email: 'admin@example.com' });
    const html = await (await call(`/admin/people/${listed.user.id}`, { cookie })).text();
    expect(html).toContain('ADMIN_EMAILS');
    const other = await signedInUser();
    expect(await (await call(`/admin/people/${other.user.id}`, { cookie })).text()).not.toContain('ADMIN_EMAILS');
  });

  it('won’t let an admin remove their own admin status or delete themselves', async () => {
    const { cookie, user } = await adminUser();
    expect(location(await post(`/admin/people/${user.id}/admin`, cookie, { admin: 'off' })).searchParams.get('done')).toBe('self');
    expect(location(await post(`/admin/people/${user.id}/delete`, cookie, { confirm: 'yes' })).searchParams.get('done')).toBe('self');
    expect((await loadUser(env.DB, user.id))?.isAdmin).toBe(true);
    const html = await (await call(`/admin/people/${user.id}`, { cookie })).text();
    expect(html).not.toContain('/delete"');
    expect(html).not.toContain('Remove admin');
  });
});

describe('grants', () => {
  it('adds a grant, changes its role, and removes it', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser();
    let res = await post(`/admin/people/${user.id}/grants`, cookie, { app: 'secret', role: 'member' });
    expect(location(res).searchParams.get('done')).toBe('grant-saved');
    expect((await subjectOf(user.id))?.grants).toEqual(['secret']);
    expect((await subjectOf(user.id))?.adminGrants).toEqual([]);

    res = await post(`/admin/people/${user.id}/grants`, cookie, { app: 'secret', role: 'admin' });
    expect((await subjectOf(user.id))?.adminGrants).toEqual(['secret']);
    const code = await createTicket(env.DB, { kind: 'code', app: 'secret', userId: user.id, ttlMs: 60_000 });
    expect((await exchangeCode(deps(), code, 'secret'))?.user.role).toBe('admin');

    res = await post(`/admin/people/${user.id}/grants/remove`, cookie, { app: 'secret' });
    expect(location(res).searchParams.get('done')).toBe('grant-removed');
    expect((await subjectOf(user.id))?.grants).toEqual([]);
  });

  it('only grants apps that exist, with a known role', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser();
    expect(location(await post(`/admin/people/${user.id}/grants`, cookie, { app: 'nope' })).searchParams.get('done')).toBe('bad-app');
    expect(location(await post(`/admin/people/${user.id}/grants`, cookie, { app: 'secret', role: 'owner' })).searchParams.get('done')).toBe('bad-role');
    expect((await subjectOf(user.id))?.grants).toEqual([]);
    expect((await post('/admin/people/no-such-person/grants', cookie, { app: 'secret' })).status).toBe(404);
  });

  it('can remove grants for apps that no longer exist', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser({ grants: [{ app: 'gone' }] });
    const html = await (await call(`/admin/people/${user.id}`, { cookie })).text();
    expect(html).toContain('(no such app)');
    await post(`/admin/people/${user.id}/grants/remove`, cookie, { app: 'gone' });
    expect((await subjectOf(user.id))?.grants).toEqual([]);
  });
});

describe('deleting an account', () => {
  it('needs the confirm box, then removes the account and signs them out', async () => {
    const { cookie } = await adminUser();
    const target = await signedInUser({ groups: ['family'], grants: [{ app: 'secret' }] });
    const code = await createTicket(env.DB, { kind: 'code', app: 'recipes', userId: target.user.id, ttlMs: 60_000 });

    expect(location(await post(`/admin/people/${target.user.id}/delete`, cookie, {})).searchParams.get('done')).toBe('confirm-delete');
    expect(await loadUser(env.DB, target.user.id)).not.toBeNull();

    const res = await post(`/admin/people/${target.user.id}/delete`, cookie, { confirm: 'yes' });
    expect(location(res).pathname).toBe('/admin');
    expect(location(res).searchParams.get('done')).toBe('deleted');
    expect(await loadUser(env.DB, target.user.id)).toBeNull();
    for (const table of ['session', 'account', 'user_groups', 'grants', 'auth_tickets']) {
      const row = await env.DB.prepare(`select count(*) as n from "${table}" where "userId" = ?`).bind(target.user.id).first<{ n: number }>();
      expect(row?.n, table).toBe(0);
    }
    // Their session no longer works, and an unused login code is gone.
    const home = await (await call('/', { cookie: target.cookie })).text();
    expect(home).toContain('Sign in with Google');
    expect(await exchangeCode(deps(), code, 'recipes')).toBeNull();
  });
});

describe('groups', () => {
  it('creates groups with sensible names only', async () => {
    const { cookie } = await adminUser();
    const name = newGroup();
    expect(location(await post('/admin/groups', cookie, { name })).searchParams.get('done')).toBe('group-created');
    expect(location(await post('/admin/groups', cookie, { name })).searchParams.get('done')).toBe('group-exists');
    for (const name of ['public', 'Cousins', '1st', '', 'a b', 'x'.repeat(33), 'café', '<b>']) {
      expect(location(await post('/admin/groups', cookie, { name })).searchParams.get('done'), name).toBe('bad-group');
    }
    const { results } = await env.DB.prepare('select "name" from "groups"').all<{ name: string }>();
    const names = results.map((r) => r.name);
    expect(names).toContain(name);
    expect(names.some((n) => n === 'public' || /[^a-z0-9-]/.test(n))).toBe(false);
  });

  it('won’t delete a group an app uses', async () => {
    const { cookie } = await adminUser();
    expect(location(await post('/admin/groups/delete', cookie, { name: 'family' })).searchParams.get('done')).toBe('group-in-use');
    expect(await env.DB.prepare('select 1 from "groups" where "name" = ?').bind('family').first()).not.toBeNull();
  });

  it('only deletes empty groups', async () => {
    const { cookie } = await adminUser();
    const g = newGroup();
    await post('/admin/groups', cookie, { name: g });
    const { user } = await signedInUser({ groups: [g, 'family'] });
    await post('/admin/pending', cookie, { email: 'cousin@example.com', group: g });
    const del = () => post('/admin/groups/delete', cookie, { name: g });
    expect(location(await del()).searchParams.get('done')).toBe('group-not-empty');
    expect((await subjectOf(user.id))?.groups).toEqual(['family', g].sort());
    expect(await (await call('/admin', { cookie })).text()).toContain('not empty');

    await post(`/admin/people/${user.id}/groups`, cookie, { shown: [g, 'family'], group: 'family' });
    expect(location(await del()).searchParams.get('done')).toBe('group-not-empty');
    await post('/admin/pending/remove', cookie, { email: 'cousin@example.com', group: g });
    expect(location(await del()).searchParams.get('done')).toBe('group-deleted');
    expect(location(await del()).searchParams.get('done')).toBe('no-group');
  });

  it('never deletes family, even when no app uses it', async () => {
    const { cookie } = await adminUser();
    await env.DB.prepare('delete from "user_groups" where "groupName" = ?').bind('family').run();
    const res = await post('/admin/groups/delete', cookie, { name: 'family' }, {});
    const res2 = await call('/admin/groups/delete', {
      method: 'POST',
      cookie,
      body: new URLSearchParams({ name: 'family' }),
      headers: { origin: ORIGIN, 'content-type': 'application/x-www-form-urlencoded' },
    }, { registry: { apps: [] } });
    for (const r of [res, res2]) expect(location(r).searchParams.get('done')).not.toBe('group-deleted');
    expect(location(res2).searchParams.get('done')).toBe('group-permanent');
    expect(await env.DB.prepare('select 1 from "groups" where "name" = ?').bind('family').first()).not.toBeNull();
  });
});

describe('adding people by email', () => {
  it('saves a pending membership that applies at their first sign-in', async () => {
    const { cookie } = await adminUser();
    const email = `new-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const res = await post('/admin/pending', cookie, { email: `  ${email.toUpperCase()} `, group: 'family' });
    expect(location(res).searchParams.get('done')).toBe('pending');
    expect(await env.DB.prepare('select 1 from "pending_memberships" where "email" = ?').bind(email).first()).not.toBeNull();
    const { user } = await signedInUser({ email });
    expect((await subjectOf(user.id))?.groups).toEqual(['family']);
    expect(await env.DB.prepare('select 1 from "pending_memberships" where "email" = ?').bind(email).first()).toBeNull();
  });

  it('adds someone who already has an account straight away', async () => {
    const { cookie } = await adminUser();
    const { user } = await signedInUser();
    const res = await post('/admin/pending', cookie, { email: user.email.toUpperCase(), group: 'friends' });
    expect(location(res).searchParams.get('done')).toBe('added');
    expect((await subjectOf(user.id))?.groups).toEqual(['friends']);
  });

  it('checks the email and the group', async () => {
    const { cookie } = await adminUser();
    for (const email of ['nope', 'a@b', 'a b@c.com', '<x>@y.com', `${'a'.repeat(250)}@b.com`]) {
      expect(location(await post('/admin/pending', cookie, { email, group: 'family' })).searchParams.get('done'), email).toBe('bad-email');
    }
    expect(location(await post('/admin/pending', cookie, { email: 'ok@example.com', group: 'nope' })).searchParams.get('done')).toBe('no-group');
  });

  it('removes a pending membership', async () => {
    const { cookie } = await adminUser();
    await post('/admin/pending', cookie, { email: 'gone@example.com', group: 'friends' });
    const res = await post('/admin/pending/remove', cookie, { email: 'gone@example.com', group: 'friends' });
    expect(location(res).searchParams.get('done')).toBe('pending-removed');
    expect(await env.DB.prepare('select 1 from "pending_memberships" where "email" = ?').bind('gone@example.com').first()).toBeNull();
  });
});

describe('your apps', () => {
  it('links admins to the admin page, and shows everyone their groups', async () => {
    const admin = await adminUser({ groups: ['family'] });
    const person = await signedInUser({ groups: ['friends'] });
    const adminHome = await (await call('/', { cookie: admin.cookie })).text();
    expect(adminHome).toContain('href="/admin"');
    expect(adminHome).toContain('data-groups="family"');
    const personHome = await (await call('/', { cookie: person.cookie })).text();
    expect(personHome).not.toContain('href="/admin"');
    expect(personHome).toContain('data-groups="friends"');
    expect(personHome).toContain('Board games');
    expect(personHome).not.toContain('Recipes');
  });
});

describe('Better Auth’s own responses', () => {
  it('get the same security headers as our pages', async () => {
    const res = await call('/api/auth/error?error=whatever');
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBeTruthy();
  });
});
