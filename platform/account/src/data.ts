/** D1 access for webecke.dev's own tables (Better Auth manages its own). */
import type { AccessSubject } from '@webecke/sdk/access';
import { avatarOf, isAvatar, type AvatarName } from './avatars';
import { visibilityOf, type Visibility } from './people';

export interface AccountUser {
  id: string;
  email: string;
  /** The name everyone sees: the one they chose on "your apps", or else their Google name. */
  name: string;
  /** Their name from Google. */
  googleName: string;
  /** The name they chose on "your apps", or null to use their Google name. */
  displayName: string | null;
  /** Whether people outside their groups can find them in apps (see src/people.ts). */
  visibility: Visibility;
  image: string | null;
  isAdmin: boolean;
  /** Their goat: always one of AVATARS. */
  avatar: AvatarName;
}

export interface Subject extends AccessSubject {
  groups: string[];
  isAdmin: boolean;
  grants: string[];
  /** Apps where a grant makes this person an admin. */
  adminGrants: string[];
}

export async function loadUser(db: D1Database, userId: string): Promise<AccountUser | null> {
  const row = await db
    .prepare('select "id", "email", "name", "displayName", "visibility", "image", "isAdmin", "avatar" from "user" where "id" = ?')
    .bind(userId)
    .first<{
      id: string;
      email: string;
      name: string | null;
      displayName: string | null;
      visibility: unknown;
      image: string | null;
      isAdmin: number | null;
      avatar: unknown;
    }>();
  if (!row) return null;
  const displayName = row.displayName || null;
  return {
    id: row.id,
    email: row.email,
    name: displayName ?? row.name ?? '',
    googleName: row.name ?? '',
    displayName,
    visibility: visibilityOf(row.visibility),
    image: row.image,
    isAdmin: row.isAdmin === 1,
    avatar: avatarOf(row.id, row.avatar),
  };
}

/** Sets someone's goat. Only names on the AVATARS list are accepted; returns whether it was saved. */
export async function setAvatar(db: D1Database, userId: string, avatar: unknown): Promise<boolean> {
  if (!isAvatar(avatar)) return false;
  const { meta } = await db.prepare('update "user" set "avatar" = ? where "id" = ?').bind(avatar, userId).run();
  return meta.changes === 1;
}

export async function loadSubject(db: D1Database, user: AccountUser): Promise<Subject> {
  const [groups, grants] = await db.batch([
    db.prepare('select "groupName" from "user_groups" where "userId" = ? order by "groupName"').bind(user.id),
    db.prepare('select "app", "role" from "grants" where "userId" = ?').bind(user.id),
  ]);
  const grantRows = (grants.results ?? []) as { app: string; role: string }[];
  return {
    groups: ((groups.results ?? []) as { groupName: string }[]).map((r) => r.groupName),
    isAdmin: user.isAdmin,
    grants: grantRows.map((g) => g.app),
    adminGrants: grantRows.filter((g) => g.role === 'admin').map((g) => g.app),
  };
}

/** Applies (and removes) group memberships an admin added by email before this person signed up. */
export async function applyPendingMemberships(db: D1Database, userId: string, email: string): Promise<void> {
  const e = email.toLowerCase();
  await db.batch([
    db.prepare(
      'insert or ignore into "user_groups" ("userId", "groupName") select ?, "groupName" from "pending_memberships" where "email" = ?',
    ).bind(userId, e),
    db.prepare('delete from "pending_memberships" where "email" = ?').bind(e),
  ]);
}

/**
 * Called when an account is created: apply pending memberships, and put admins
 * (ADMIN_EMAILS, checked only at sign-up) in "family".
 */
export async function onUserCreated(db: D1Database, user: { id: string; email: string }, isAdmin: boolean): Promise<void> {
  await applyPendingMemberships(db, user.id, user.email);
  if (isAdmin) {
    await db
      .prepare('insert or ignore into "user_groups" ("userId", "groupName") select ?, "name" from "groups" where "name" = \'family\'')
      .bind(user.id)
      .run();
  }
}

// ---- One-time tickets (login codes and logout tickets) ----

export type TicketKind = 'code' | 'logout';

function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface NewTicket {
  kind: TicketKind;
  app: string;
  userId?: string | null;
  /** The sign-in (Better Auth session id) a login code came from. */
  sessionId?: string | null;
  returnTo?: string | null;
  ttlMs: number;
  now?: number;
}

/** Creates a single-use ticket and returns its secret value (only its hash is stored). */
export async function createTicket(db: D1Database, t: NewTicket): Promise<string> {
  const value = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const now = t.now ?? Date.now();
  await db
    .prepare('insert into "auth_tickets" ("hash", "kind", "app", "userId", "sessionId", "returnTo", "expiresAt") values (?, ?, ?, ?, ?, ?, ?)')
    .bind(await sha256Hex(value), t.kind, t.app, t.userId ?? null, t.sessionId ?? null, t.returnTo ?? null, now + t.ttlMs)
    .run();
  return value;
}

/**
 * Uses up a ticket: succeeds once, only for the given kind and app, and only
 * before it expires. Returns its stored data, or null.
 */
export async function consumeTicket(
  db: D1Database,
  kind: TicketKind,
  value: string,
  app: string | null,
  now = Date.now(),
): Promise<{ app: string; userId: string | null; sessionId: string | null; returnTo: string | null } | null> {
  if (typeof value !== 'string' || value.length < 20 || value.length > 100) return null;
  const row = await db
    .prepare(
      `update "auth_tickets" set "usedAt" = ?
       where "hash" = ? and "kind" = ? and ("app" = ? or ? is null) and "usedAt" is null and "expiresAt" > ?
       returning "app", "userId", "sessionId", "returnTo"`,
    )
    .bind(now, await sha256Hex(value), kind, app, app, now)
    .first<{ app: string; userId: string | null; sessionId: string | null; returnTo: string | null }>();
  return row ?? null;
}

/** Deletes tickets that expired more than a day ago. */
export async function cleanupTickets(db: D1Database, now = Date.now()): Promise<void> {
  await db.prepare('delete from "auth_tickets" where "expiresAt" < ?').bind(now - 24 * 60 * 60 * 1000).run();
}

/**
 * Is this sign-in (Better Auth session) still on, and is it this person's? Signing out
 * deletes the session row; Better Auth also drops it when it expires.
 */
export async function sessionIsLive(db: D1Database, sessionId: string, userId: string, now = Date.now()): Promise<boolean> {
  const row = await db
    .prepare('select "userId", "expiresAt" from "session" where "id" = ?')
    .bind(sessionId)
    .first<{ userId: string; expiresAt: string | number }>();
  if (!row || row.userId !== userId) return false;
  return toMillis(row.expiresAt) > now;
}

/** Better Auth's dates in D1: milliseconds (as a number or digits) or an ISO string. */
function toMillis(value: string | number): number {
  if (typeof value === 'number') return value;
  if (/^\d+$/.test(value)) return Number(value);
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}
