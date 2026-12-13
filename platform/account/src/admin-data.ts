/**
 * D1 reads and writes behind the admin page. Callers check that the signed-in
 * person is an admin; these functions only validate their inputs.
 */
import { avatarOf, type AvatarName } from './avatars';

/** The name people chose on "your apps", or else their Google name: what everyone sees. */
const SHOWN_NAME = `coalesce(nullif("displayName", ''), "name")`;

/** Group names: lowercase, start with a letter, ≤ 32 chars. "public" means something else in app.json. */
export const GROUP_NAME_RE = /^[a-z][a-z0-9-]{0,31}$/;
const RESERVED_GROUP_NAMES = new Set(['public']);
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

export function isValidGroupName(name: string): boolean {
  return GROUP_NAME_RE.test(name) && !RESERVED_GROUP_NAMES.has(name);
}

/** A normalized email address, or null if it doesn't look like one. */
export function normalizeEmail(value: string): string | null {
  const e = value.trim().toLowerCase();
  return e.length <= 254 && EMAIL_RE.test(e) ? e : null;
}

export interface Person {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  avatar: AvatarName;
  createdAt: string;
  groups: string[];
  grants: { app: string; role: 'member' | 'admin' }[];
}

export interface GroupInfo {
  name: string;
  members: number;
  pending: number;
}

export interface Pending {
  email: string;
  groupName: string;
}

type UserRow = { id: string; email: string; name: string; isAdmin: number | null; avatar: unknown; createdAt: string };

function toPerson(u: UserRow, groups: string[], grants: Person['grants']): Person {
  const avatar = avatarOf(u.id, u.avatar);
  return { id: u.id, email: u.email, name: u.name, isAdmin: u.isAdmin === 1, avatar, createdAt: u.createdAt, groups, grants };
}

/** Everyone, with their groups and grants. Family-sized: no paging. */
export async function listPeople(db: D1Database): Promise<Person[]> {
  const [users, memberships, grants] = await db.batch([
    db.prepare(`select "id", "email", ${SHOWN_NAME} as "name", "isAdmin", "avatar", "createdAt" from "user" order by lower(${SHOWN_NAME}), "email"`),
    db.prepare('select "userId", "groupName" from "user_groups" order by "groupName"'),
    db.prepare('select "userId", "app", "role" from "grants" order by "app"'),
  ]);
  const groupsOf = new Map<string, string[]>();
  for (const m of (memberships.results ?? []) as { userId: string; groupName: string }[]) {
    groupsOf.set(m.userId, [...(groupsOf.get(m.userId) ?? []), m.groupName]);
  }
  const grantsOf = new Map<string, Person['grants']>();
  for (const g of (grants.results ?? []) as { userId: string; app: string; role: 'member' | 'admin' }[]) {
    grantsOf.set(g.userId, [...(grantsOf.get(g.userId) ?? []), { app: g.app, role: g.role }]);
  }
  return ((users.results ?? []) as UserRow[]).map((u) => toPerson(u, groupsOf.get(u.id) ?? [], grantsOf.get(u.id) ?? []));
}

export async function getPerson(db: D1Database, id: string): Promise<Person | null> {
  const [users, memberships, grants] = await db.batch([
    db.prepare(`select "id", "email", ${SHOWN_NAME} as "name", "isAdmin", "avatar", "createdAt" from "user" where "id" = ?`).bind(id),
    db.prepare('select "groupName" from "user_groups" where "userId" = ? order by "groupName"').bind(id),
    db.prepare('select "app", "role" from "grants" where "userId" = ? order by "app"').bind(id),
  ]);
  const u = (users.results ?? [])[0] as UserRow | undefined;
  if (!u) return null;
  return toPerson(
    u,
    ((memberships.results ?? []) as { groupName: string }[]).map((r) => r.groupName),
    (grants.results ?? []) as Person['grants'],
  );
}

export async function listGroups(db: D1Database): Promise<GroupInfo[]> {
  const { results } = await db
    .prepare(
      `select g."name",
              (select count(*) from "user_groups" ug where ug."groupName" = g."name") as "members",
              (select count(*) from "pending_memberships" p where p."groupName" = g."name") as "pending"
       from "groups" g order by g."name"`,
    )
    .all<GroupInfo>();
  return results ?? [];
}

export async function listPending(db: D1Database): Promise<Pending[]> {
  const { results } = await db
    .prepare('select "email", "groupName" from "pending_memberships" order by "email", "groupName"')
    .all<Pending>();
  return results ?? [];
}

/**
 * Applies the group checkboxes from someone's page in one batch (D1 batches are
 * atomic). Only the groups that were `shown` change, so a membership added elsewhere
 * since the page loaded is kept. Names that aren't existing groups are ignored.
 * Returns false if there's no such person.
 */
export async function setPersonGroups(db: D1Database, userId: string, shown: string[], ticked: string[]): Promise<boolean> {
  const exists = await db.prepare('select 1 from "user" where "id" = ?').bind(userId).first();
  if (!exists) return false;
  const wanted = [...new Set(ticked)].filter(isValidGroupName);
  const unticked = [...new Set(shown)].filter((g) => isValidGroupName(g) && !wanted.includes(g));
  await db.batch([
    ...unticked.map((g) => db.prepare('delete from "user_groups" where "userId" = ? and "groupName" = ?').bind(userId, g)),
    ...wanted.map((g) =>
      db
        .prepare('insert or ignore into "user_groups" ("userId", "groupName") select ?, "name" from "groups" where "name" = ?')
        .bind(userId, g),
    ),
  ]);
  return true;
}

/**
 * SQL that's true while `actor` is still an admin and, after `target` stops being
 * one, at least one admin is left. Part of the write itself, so two admins removing
 * each other at the same moment can't leave nobody in charge (D1 runs writes one at a time).
 * Binds: actor id, then target id.
 */
const STILL_SAFE = `exists (select 1 from "user" where "id" = ? and "isAdmin" = 1)
  and (select count(*) from "user" where "isAdmin" = 1 and "id" != ?) >= 1`;

export type AdminChange = 'done' | 'not-found' | 'refused';

async function outcome(db: D1Database, changes: number, userId: string): Promise<AdminChange> {
  if (changes > 0) return 'done';
  const exists = await db.prepare('select 1 from "user" where "id" = ?').bind(userId).first();
  return exists ? 'refused' : 'not-found';
}

/** Makes or unmakes an admin, on behalf of `actorId` (who must still be one). */
export async function setAdmin(db: D1Database, actorId: string, userId: string, isAdmin: boolean): Promise<AdminChange> {
  const res = await db
    .prepare(`update "user" set "isAdmin" = ? where "id" = ? and ${STILL_SAFE}`)
    .bind(isAdmin ? 1 : 0, userId, actorId, userId)
    .run();
  return outcome(db, res.meta.changes, userId);
}

/** Adds a grant, or changes its role. */
export async function putGrant(db: D1Database, userId: string, app: string, role: 'member' | 'admin'): Promise<boolean> {
  const res = await db
    .prepare(
      `insert into "grants" ("userId", "app", "role") select "id", ?, ? from "user" where "id" = ?
       on conflict ("userId", "app") do update set "role" = excluded."role"`,
    )
    .bind(app, role, userId)
    .run();
  return res.meta.changes > 0;
}

export async function removeGrant(db: D1Database, userId: string, app: string): Promise<void> {
  await db.prepare('delete from "grants" where "userId" = ? and "app" = ?').bind(userId, app).run();
}

/**
 * Deletes an account: sessions, Google link, groups and grants go with it (foreign
 * keys cascade), and so do any unused login codes. They can sign up again, with no groups.
 */
export async function deletePerson(db: D1Database, actorId: string, userId: string): Promise<AdminChange> {
  const [res] = await db.batch([
    db.prepare(`delete from "user" where "id" = ? and ${STILL_SAFE}`).bind(userId, actorId, userId),
    db.prepare('delete from "auth_tickets" where "userId" = ? and not exists (select 1 from "user" where "id" = ?)').bind(userId, userId),
  ]);
  return outcome(db, res?.meta.changes ?? 0, userId);
}

export type CreateGroupResult = 'created' | 'invalid' | 'exists';

export async function createGroup(db: D1Database, name: string, now = Date.now()): Promise<CreateGroupResult> {
  if (!isValidGroupName(name)) return 'invalid';
  const res = await db
    .prepare('insert or ignore into "groups" ("name", "createdAt") values (?, ?)')
    .bind(name, now)
    .run();
  return res.meta.changes > 0 ? 'created' : 'exists';
}

/** Groups that are never deleted: `family` is every new app's default access. */
export const PERMANENT_GROUPS = new Set(['family']);

export type DeleteGroupResult = 'deleted' | 'not-empty' | 'permanent' | 'no-group';

/**
 * Deletes an empty group (no members, nobody waiting). Members are removed one by one
 * first, so a slip can't wipe a group's memberships. The caller refuses groups apps use.
 */
export async function deleteGroup(db: D1Database, name: string): Promise<DeleteGroupResult> {
  if (PERMANENT_GROUPS.has(name)) return 'permanent';
  const res = await db
    .prepare(
      `delete from "groups" where "name" = ?
       and not exists (select 1 from "user_groups" where "groupName" = ?)
       and not exists (select 1 from "pending_memberships" where "groupName" = ?)`,
    )
    .bind(name, name, name)
    .run();
  if (res.meta.changes > 0) return 'deleted';
  const exists = await db.prepare('select 1 from "groups" where "name" = ?').bind(name).first();
  return exists ? 'not-empty' : 'no-group';
}

export type AddByEmailResult = 'added' | 'pending' | 'no-group' | 'bad-email';

/**
 * Puts an email address in a group: straight away if they have an account,
 * otherwise as a pending membership applied when they first sign in.
 */
export async function addByEmail(db: D1Database, rawEmail: string, group: string): Promise<AddByEmailResult> {
  const email = normalizeEmail(rawEmail);
  if (!email) return 'bad-email';
  const groupRow = isValidGroupName(group)
    ? await db.prepare('select 1 from "groups" where "name" = ?').bind(group).first()
    : null;
  if (!groupRow) return 'no-group';
  // One atomic batch, so someone signing up at this moment gets one or the other.
  const [user] = await db.batch([
    db.prepare('select "id" from "user" where "email" = ?').bind(email),
    db
      .prepare('insert or ignore into "user_groups" ("userId", "groupName") select "id", ? from "user" where "email" = ?')
      .bind(group, email),
    db
      .prepare(
        `insert or ignore into "pending_memberships" ("email", "groupName")
         select ?, ? where not exists (select 1 from "user" where "email" = ?)`,
      )
      .bind(email, group, email),
  ]);
  return (user?.results ?? []).length ? 'added' : 'pending';
}

export async function removePending(db: D1Database, email: string, group: string): Promise<void> {
  await db.prepare('delete from "pending_memberships" where "email" = ? and "groupName" = ?').bind(email, group).run();
}
