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
} from './admin-data';
import type { AccountUser } from './data';
import { adminEmails, appUrl, type Env } from './env';
import { badRequestPage, notFoundPage, render, SECURITY_HEADERS } from './pages';
import { AdminOverview, PersonPage, type AppRow, type Flash, type GroupRow } from './ui/admin-pages';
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
  'groups-saved': { text: 'Groups saved. Apps they already have open can take up to 30 minutes to notice.' },
  'admin-on': { text: 'They’re an admin now.' },
  'admin-off': { text: 'They’re no longer an admin. Apps they already have open can take up to 30 minutes to notice.' },
  'grant-saved': { text: 'Grant saved.' },
  'grant-removed': { text: 'Grant removed. Apps they already have open can take up to 30 minutes to notice.' },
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
  return notFoundPage();
}

function badRequest(): Response {
  return badRequestPage();
}

function flash(url: URL): Flash | null {
  return MESSAGES[url.searchParams.get('done') ?? ''] ?? null;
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

const byName = (a: AppConfig, b: AppConfig) => appName(a).localeCompare(appName(b));

// ---------- pages ----------

async function overview(url: URL, deps: AdminDeps, me: AccountUser): Promise<Response> {
  const { env, registry } = deps;
  const [people, groups, pending] = await Promise.all([listPeople(env.DB), listGroups(env.DB), listPending(env.DB)]);
  const usedBy = groupsUsedByApps(registry);
  const groupNames = groups.map((g) => g.name);
  const groupRows: GroupRow[] = groups.map((g: GroupInfo) => {
    const apps = usedBy.get(g.name) ?? [];
    const keep = apps.length
      ? `used by ${apps.join(', ')}`
      : PERMANENT_GROUPS.has(g.name)
        ? 'default for new apps'
        : g.members || g.pending
          ? 'not empty'
          : null;
    return { ...g, keep };
  });
  const apps: AppRow[] = registry.apps
    .slice()
    .sort(byName)
    .map((app) => ({
      name: appName(app),
      slug: app.slug,
      url: appUrl(env, app.slug),
      access: accessLabel(app),
      grantees: people.flatMap((p) => p.grants.filter((g) => g.app === app.slug).map((g) => ({ email: p.email, admin: g.role === 'admin' }))),
    }));
  return render(
    <AdminOverview
      me={me}
      flash={flash(url)}
      people={people}
      groupNames={groupNames}
      pending={pending}
      groups={groupRows}
      missingGroups={[...usedBy.keys()].filter((g) => !groupNames.includes(g))}
      apps={apps}
    />,
  );
}

async function personPage(url: URL, deps: AdminDeps, me: AccountUser, id: string): Promise<Response> {
  const { env, registry } = deps;
  const [person, groups] = await Promise.all([getPerson(env.DB, id), listGroups(env.DB)]);
  if (!person) return notFound();
  return render(
    <PersonPage
      me={me}
      flash={flash(url)}
      person={person}
      self={person.id === me.id}
      autoAdmin={adminEmails(env).has(person.email.toLowerCase())}
      groupNames={groups.map((g) => g.name)}
      grants={person.grants.map((g) => {
        const app = findApp(registry, g.app);
        return { app: g.app, name: app ? appName(app) : null, role: g.role };
      })}
      appOptions={registry.apps.slice().sort(byName).map((a) => ({ slug: a.slug, name: appName(a) }))}
    />,
  );
}

// ---------- actions ----------

/** A form POST's fields, or null if it isn't a form. */
export async function form(request: Request): Promise<FormData | null> {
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
    if (path === '/admin') return overview(url, deps, me);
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
