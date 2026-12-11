/**
 * /admin: people × groups, grants, memberships by email, the list of apps.
 * The caller (app.ts) has already checked that the request comes from a signed-in
 * admin and, for POSTs, from one of our own pages. Plain HTML forms, no JavaScript.
 */
import type { AppConfig } from '@webecke/sdk';
import { isPublicApp } from '@webecke/sdk/access';
import {
  addByEmail,
  createGroup,
  deleteGroup,
  deletePerson,
  getPerson,
  isValidGroupName,
  listGroups,
  listPending,
  listPeople,
  normalizeEmail,
  PERMANENT_GROUPS,
  putGrant,
  removeGrant,
  removePending,
  setAdmin,
  setPersonGroups,
  type GroupInfo,
  type Person,
} from './admin-data';
import type { AccountUser } from './data';
import { adminEmails, appUrl, type Env } from './env';
import { esc, page, SECURITY_HEADERS } from './pages';
import { findApp, type Registry } from './registry';

export interface AdminDeps {
  env: Env;
  registry: Registry;
  now?: () => number;
}

/** Better Auth ids, and nothing that needs escaping in a path. */
const PERSON_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** What a finished action says on the next page. Only these keys are shown. */
const MESSAGES: Record<string, { text: string; error?: true }> = {
  'groups-saved': { text: 'Groups saved. Apps they already have open can take up to an hour to notice.' },
  'admin-on': { text: 'They’re an admin now.' },
  'admin-off': { text: 'They’re no longer an admin. Apps they already have open can take up to an hour to notice.' },
  'grant-saved': { text: 'Grant saved.' },
  'grant-removed': { text: 'Grant removed. Apps they already have open can take up to an hour to notice.' },
  deleted: { text: 'Account deleted. They can sign in again, but they’ll start with no groups.' },
  'group-created': { text: 'Group created.' },
  'group-deleted': { text: 'Group deleted.' },
  added: { text: 'Added. They already had an account, so it works now.' },
  pending: { text: 'Saved. It applies when they sign in with exactly that Google address.' },
  'pending-removed': { text: 'Removed.' },
  'bad-group': { text: 'Group names are lowercase letters, numbers and dashes, starting with a letter (not “public”).', error: true },
  'group-exists': { text: 'That group already exists.', error: true },
  'group-in-use': { text: 'Apps still use that group. Change their app.json first.', error: true },
  'group-not-empty': { text: 'Take everyone out of that group (and its waiting list) first.', error: true },
  'group-permanent': { text: 'The family group can’t be deleted: it’s every new app’s default.', error: true },
  'last-admin': { text: 'That would leave no admins, or you’re no longer an admin yourself.', error: true },
  'no-group': { text: 'That group doesn’t exist.', error: true },
  'bad-email': { text: 'That doesn’t look like an email address.', error: true },
  'bad-app': { text: 'That app doesn’t exist.', error: true },
  'bad-role': { text: 'Role must be member or admin.', error: true },
  self: { text: 'You can’t do that to your own account.', error: true },
  'confirm-delete': { text: 'Tick the box to confirm.', error: true },
};

function back(location: string, key: string): Response {
  const sep = location.includes('?') ? '&' : '?';
  return new Response(null, {
    status: 303,
    headers: { location: `${location}${sep}done=${key}`, 'cache-control': 'no-store', 'referrer-policy': 'same-origin' },
  });
}

function notFound(): Response {
  return page('Not found', '<h1>Not found</h1>', 404);
}

function badRequest(): Response {
  return page('Bad request', '<h1>That didn’t work</h1><p>Go back and try again.</p>', 400);
}

function flash(url: URL): string {
  const m = MESSAGES[url.searchParams.get('done') ?? ''];
  return m ? `<p class="flash${m.error ? ' error' : ''}" role="status">${esc(m.text)}</p>` : '';
}

function appName(app: AppConfig): string {
  return app.name ?? app.slug;
}

function accessLabel(app: AppConfig): string {
  if (isPublicApp(app)) return 'public';
  const groups = (app.access ?? ['family']) as string[];
  return groups.length ? groups.join(', ') : 'grants only';
}

/** Group names apps use in app.json (defaults to family). */
function groupsUsedByApps(registry: Registry): Map<string, string[]> {
  const used = new Map<string, string[]>();
  for (const app of registry.apps) {
    if (isPublicApp(app)) continue;
    for (const g of (app.access ?? ['family']) as string[]) used.set(g, [...(used.get(g) ?? []), app.slug]);
  }
  return used;
}

const button = (label: string, cls = 'small secondary') => `<button class="btn ${cls}" type="submit">${esc(label)}</button>`;

function personLabel(p: Pick<Person, 'name' | 'email'>): string {
  return p.name && p.name !== p.email ? `${esc(p.name)} <span class="muted">${esc(p.email)}</span>` : esc(p.email);
}

// ---------- pages ----------

async function overview(url: URL, deps: AdminDeps): Promise<Response> {
  const { env, registry } = deps;
  const [people, groups, pending] = await Promise.all([listPeople(env.DB), listGroups(env.DB), listPending(env.DB)]);
  const usedBy = groupsUsedByApps(registry);
  const groupNames = groups.map((g) => g.name);

  const peopleRows = people
    .map(
      (p) => `<tr>
        <td><a href="/admin/people/${esc(p.id)}">${personLabel(p)}</a>${p.isAdmin ? ' <span class="tag">admin</span>' : ''}</td>
        ${groupNames.map((g) => `<td class="c">${p.groups.includes(g) ? '<span aria-label="yes">✓</span>' : ''}</td>`).join('')}
        <td>${p.grants.map((g) => esc(g.role === 'admin' ? `${g.app} (admin)` : g.app)).join(', ')}</td>
      </tr>`,
    )
    .join('');
  const peopleCard = `<section class="card"><h2>People</h2>
    <p>Everyone who has signed in. Pick someone to change their groups, grants or admin status.</p>
    <div class="scroll"><table>
      <thead><tr><th>Person</th>${groupNames.map((g) => `<th class="c">${esc(g)}</th>`).join('')}<th>Grants</th></tr></thead>
      <tbody>${peopleRows || `<tr><td colspan="${groupNames.length + 2}">Nobody yet.</td></tr>`}</tbody>
    </table></div></section>`;

  const groupOptions = groupNames.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join('');
  const pendingRows = pending
    .map(
      (p) => `<tr><td>${esc(p.email)}</td><td>${esc(p.groupName)}</td><td class="r">
        <form method="post" action="/admin/pending/remove">
          <input type="hidden" name="email" value="${esc(p.email)}"><input type="hidden" name="group" value="${esc(p.groupName)}">
          ${button('Remove')}</form></td></tr>`,
    )
    .join('');
  const addCard = `<section class="card"><h2>Add someone by email</h2>
    <p>Use the exact Google address they’ll sign in with (for Gmail, with the dots exactly as they write it). If they already have an account it works now; otherwise when they first sign in.</p>
    <form method="post" action="/admin/pending" class="row">
      <input type="email" name="email" required maxlength="254" placeholder="name@gmail.com" aria-label="Email">
      <select name="group" aria-label="Group">${groupOptions}</select>
      ${button('Add', '')}
    </form>
    ${pending.length ? `<h3>Waiting for first sign-in</h3><table><tbody>${pendingRows}</tbody></table>` : ''}
  </section>`;

  const groupRows = groups
    .map((g: GroupInfo) => {
      const apps = usedBy.get(g.name) ?? [];
      const del = apps.length
        ? `<span class="muted">used by ${esc(apps.join(', '))}</span>`
        : PERMANENT_GROUPS.has(g.name)
          ? '<span class="muted">default for new apps</span>'
          : g.members || g.pending
            ? '<span class="muted">not empty</span>'
            : `<form method="post" action="/admin/groups/delete"><input type="hidden" name="name" value="${esc(g.name)}">${button('Delete')}</form>`;
      return `<tr><td>${esc(g.name)}</td><td>${g.members} ${g.members === 1 ? 'person' : 'people'}${g.pending ? `, ${g.pending} waiting` : ''}</td><td class="r">${del}</td></tr>`;
    })
    .join('');
  const missing = [...usedBy.keys()].filter((g) => !groupNames.includes(g));
  const groupsCard = `<section class="card"><h2>Groups</h2>
    <table><tbody>${groupRows}</tbody></table>
    ${missing.length ? `<p class="flash error">Apps use groups that don’t exist yet, so they match nobody: ${esc(missing.join(', '))}.</p>` : ''}
    <form method="post" action="/admin/groups" class="row">
      <input name="name" required maxlength="32" pattern="[a-z][a-z0-9\\-]{0,31}" placeholder="new-group" aria-label="New group name">
      ${button('Create group', '')}
    </form></section>`;

  const appRows = registry.apps
    .slice()
    .sort((a, b) => appName(a).localeCompare(appName(b)))
    .map((app) => {
      const grantees = people.flatMap((p) =>
        p.grants.filter((g) => g.app === app.slug).map((g) => `${esc(p.email)}${g.role === 'admin' ? ' (admin)' : ''}`),
      );
      return `<tr><td><a href="${esc(appUrl(env, app.slug))}/">${esc(appName(app))}</a> <span class="muted">${esc(app.slug)}</span></td>
        <td>${esc(accessLabel(app))}</td><td>${grantees.join(', ')}</td></tr>`;
    })
    .join('');
  const appsCard = `<section class="card"><h2>Apps</h2>
    <p>Who can open an app is set in its <code>app.json</code>. Grants add one person to one app.</p>
    <table><thead><tr><th>App</th><th>Access</th><th>Grants</th></tr></thead>
    <tbody>${appRows || '<tr><td colspan="3">No apps yet.</td></tr>'}</tbody></table></section>`;

  return page(
    'Admin',
    `<nav><a href="/">← Your apps</a></nav><h1>Admin</h1>${flash(url)}${peopleCard}${addCard}${groupsCard}${appsCard}`,
    200,
    {},
    { wide: true },
  );
}

async function personPage(url: URL, deps: AdminDeps, me: AccountUser, id: string): Promise<Response> {
  const { env, registry } = deps;
  const [person, groups] = await Promise.all([getPerson(env.DB, id), listGroups(env.DB)]);
  if (!person) return notFound();
  const self = person.id === me.id;
  const autoAdmin = adminEmails(env).has(person.email.toLowerCase());
  const autoAdminNote = autoAdmin
    ? '<p class="flash error">This address is in <code>ADMIN_EMAILS</code>, so if their account is deleted and they sign in again, they’re an admin (and in family) again. Remove it from <code>ADMIN_EMAILS</code> first.</p>'
    : '';
  const base = `/admin/people/${esc(person.id)}`;

  const groupBoxes = groups
    .map(
      (g) => `<label class="check"><input type="checkbox" name="group" value="${esc(g.name)}"${person.groups.includes(g.name) ? ' checked' : ''}> ${esc(g.name)}</label>`,
    )
    .join('');
  const shown = groups.map((g) => `<input type="hidden" name="shown" value="${esc(g.name)}">`).join('');
  const groupsCard = `<section class="card"><h2>Groups</h2>
    <form method="post" action="${base}/groups">${shown}${groupBoxes || '<p>No groups yet.</p>'}<div>${button('Save groups', '')}</div></form></section>`;

  const adminCard = `<section class="card"><h2>Admin</h2>
    <p>${person.isAdmin ? 'An admin can open every app (as an admin) and use this page.' : 'Admins can open every app (as an admin) and use this page.'}</p>
    ${
      self
        ? '<p class="muted">This is you, so you can’t change it here.</p>'
        : `${person.isAdmin ? autoAdminNote : ''}<form method="post" action="${base}/admin"><input type="hidden" name="admin" value="${person.isAdmin ? 'off' : 'on'}">${button(person.isAdmin ? 'Remove admin' : 'Make admin')}</form>`
    }</section>`;

  const grantRows = person.grants
    .map((g) => {
      const app = findApp(registry, g.app);
      return `<tr><td>${app ? esc(appName(app)) : `${esc(g.app)} <span class="muted">(no such app)</span>`}</td><td>${esc(g.role)}</td><td class="r">
        <form method="post" action="${base}/grants/remove"><input type="hidden" name="app" value="${esc(g.app)}">${button('Remove')}</form></td></tr>`;
    })
    .join('');
  const appOptions = registry.apps
    .slice()
    .sort((a, b) => appName(a).localeCompare(appName(b)))
    .map((a) => `<option value="${esc(a.slug)}">${esc(appName(a))}</option>`)
    .join('');
  const grantsCard = `<section class="card"><h2>Grants</h2>
    <p>One app for one person, on top of their groups. <em>admin</em> makes them an admin inside that app.</p>
    ${grantRows ? `<table><thead><tr><th>App</th><th>Role</th><th></th></tr></thead><tbody>${grantRows}</tbody></table>` : ''}
    ${
      appOptions
        ? `<form method="post" action="${base}/grants" class="row">
            <select name="app" aria-label="App">${appOptions}</select>
            <select name="role" aria-label="Role"><option value="member">member</option><option value="admin">admin</option></select>
            ${button('Add grant', '')}</form>`
        : '<p class="muted">No apps yet.</p>'
    }</section>`;

  const deleteCard = self
    ? ''
    : `<section class="card"><h2>Delete account</h2>
      <p>Removes their account, groups and grants, and signs them out of webecke.dev. Apps they already have open can take up to an hour to notice. They can sign in again later, with no groups.</p>${autoAdminNote}
      <form method="post" action="${base}/delete">
        <label class="check"><input type="checkbox" name="confirm" value="yes" required> Delete ${esc(person.email)}</label>
        <div>${button('Delete account', 'danger')}</div></form></section>`;

  const joined = person.createdAt ? `Joined ${esc(String(person.createdAt).slice(0, 10))}` : '';
  return page(
    person.name || person.email,
    `<nav><a href="/admin">← Admin</a></nav>
     <h1>${esc(person.name || person.email)}${person.isAdmin ? ' <span class="tag">admin</span>' : ''}</h1>
     <p>${esc(person.email)}${joined ? ` · ${joined}` : ''}</p>${flash(url)}
     ${groupsCard}${grantsCard}${adminCard}${deleteCard}`,
    200,
    {},
    { wide: true },
  );
}

// ---------- actions ----------

async function form(request: Request): Promise<FormData | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.startsWith('application/x-www-form-urlencoded') && !type.startsWith('multipart/form-data')) return null;
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

const str = (f: FormData, key: string): string => {
  const v = f.get(key);
  return typeof v === 'string' ? v : '';
};

async function personAction(deps: AdminDeps, me: AccountUser, id: string, action: string, f: FormData): Promise<Response> {
  const { env, registry } = deps;
  const db = env.DB;
  const base = `/admin/people/${id}`;
  switch (action) {
    case 'groups': {
      const list = (key: string) => f.getAll(key).filter((g): g is string => typeof g === 'string');
      return (await setPersonGroups(db, id, list('shown'), list('group'))) ? back(base, 'groups-saved') : notFound();
    }
    case 'admin': {
      const value = str(f, 'admin');
      if (value !== 'on' && value !== 'off') return badRequest();
      if (id === me.id) return back(base, 'self');
      const result = await setAdmin(db, me.id, id, value === 'on');
      if (result === 'not-found') return notFound();
      return back(base, result === 'refused' ? 'last-admin' : value === 'on' ? 'admin-on' : 'admin-off');
    }
    case 'grants': {
      const app = findApp(registry, str(f, 'app'));
      if (!app) return back(base, 'bad-app');
      const role = str(f, 'role') || 'member';
      if (role !== 'member' && role !== 'admin') return back(base, 'bad-role');
      return (await putGrant(db, id, app.slug, role)) ? back(base, 'grant-saved') : notFound();
    }
    case 'grants/remove': {
      // Any app name, so grants for apps that were since removed can be cleaned up.
      const app = str(f, 'app');
      if (!app) return badRequest();
      await removeGrant(db, id, app);
      return back(base, 'grant-removed');
    }
    case 'delete': {
      if (id === me.id) return back(base, 'self');
      if (str(f, 'confirm') !== 'yes') return back(base, 'confirm-delete');
      const result = await deletePerson(db, me.id, id);
      if (result === 'not-found') return notFound();
      return result === 'refused' ? back(base, 'last-admin') : back('/admin', 'deleted');
    }
    default:
      return notFound();
  }
}

async function adminAction(path: string, deps: AdminDeps, me: AccountUser, f: FormData): Promise<Response> {
  const { env, registry } = deps;
  const db = env.DB;
  switch (path) {
    case '/admin/groups': {
      const name = str(f, 'name').trim();
      const result = await createGroup(db, name, (deps.now ?? Date.now)());
      return back('/admin', result === 'created' ? 'group-created' : result === 'exists' ? 'group-exists' : 'bad-group');
    }
    case '/admin/groups/delete': {
      const name = str(f, 'name');
      if (!isValidGroupName(name)) return back('/admin', 'bad-group');
      if (groupsUsedByApps(registry).has(name)) return back('/admin', 'group-in-use');
      const result = await deleteGroup(db, name);
      const keys = { deleted: 'group-deleted', 'not-empty': 'group-not-empty', permanent: 'group-permanent', 'no-group': 'no-group' } as const;
      return back('/admin', keys[result]);
    }
    case '/admin/pending': {
      const result = await addByEmail(db, str(f, 'email'), str(f, 'group'));
      return back('/admin', result);
    }
    case '/admin/pending/remove': {
      const email = normalizeEmail(str(f, 'email'));
      if (!email) return back('/admin', 'bad-email');
      await removePending(db, email, str(f, 'group'));
      return back('/admin', 'pending-removed');
    }
  }
  const m = /^\/admin\/people\/([^/]+)\/(groups|admin|grants|grants\/remove|delete)$/.exec(path);
  if (m && PERSON_ID_RE.test(m[1]!)) return personAction(deps, me, m[1]!, m[2]!, f);
  return notFound();
}

/** Handles everything under /admin for a signed-in admin. */
export async function handleAdmin(request: Request, deps: AdminDeps, me: AccountUser): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  if (request.method === 'GET' || request.method === 'HEAD') {
    if (path === '/admin') return overview(url, deps);
    const m = /^\/admin\/people\/([^/]+)$/.exec(path);
    if (m && PERSON_ID_RE.test(m[1]!)) return personPage(url, deps, me, m[1]!);
    return notFound();
  }
  if (request.method === 'POST') {
    const f = await form(request);
    if (!f) return badRequest();
    return adminAction(path, deps, me, f);
  }
  return new Response('Method not allowed', { status: 405, headers: { ...SECURITY_HEADERS, allow: 'GET, POST' } });
}
