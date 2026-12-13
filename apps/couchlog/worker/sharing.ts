/**
 * Finding and joining other people's couches.
 *
 * - Each couch is private (only the people on it see it), invite (people in a group
 *   with the owner see it and ask to join; the owner says yes or no) or open (they see
 *   it and join in one tap). Each person's first couch starts private; couches they
 *   start later start as invite.
 * - "In a group with the owner": the owner's webecke.dev groups as of the last time they
 *   opened Couch Log (`person_groups`, saved by /api/me), against the finder's groups on
 *   this request. The Worker only ever learns someone's groups from their own requests.
 * - Someone who can't find a couch gets the same 404 as for a couch that doesn't exist.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIMITS, type CouchSummary, type FoundCouch } from '../shared/types';
import { loadCouch, roleIn, roomFor, type Ctx, type Role } from './api';
import { error, json, noContent, now } from './http';

/** The signed-in person's groups, as JSON for `json_each`. */
function groupsJson(user: WebeckeUser): string {
  const groups = Array.isArray(user.groups) ? user.groups.filter((g): g is string => typeof g === 'string' && g.length > 0 && g.length <= 100) : [];
  return JSON.stringify(groups.slice(0, 100));
}

/** Replaces the person's saved groups with the ones they have now. For /api/me's batch. */
export function saveGroupsStatements(db: D1Database, user: WebeckeUser): D1PreparedStatement[] {
  return [
    db.prepare('delete from person_groups where user_id = ?').bind(user.id),
    db.prepare('insert or ignore into person_groups (user_id, group_name) select ?, value from json_each(?)').bind(user.id, groupsJson(user)),
  ];
}

/** SQL: couch `c` isn't private and its owner shares one of the groups bound as JSON. */
const FINDABLE = `c.visibility in ('invite', 'open')
  and exists (select 1 from person_groups g where g.user_id = c.owner_id and g.group_name in (select value from json_each(?)))`;

/**
 * GET /api/discover: couches the person could join or ask to join, but isn't on.
 * `inGroups` says whether they're in any group at all, so the page can say why it's empty.
 */
export async function findCouches({ db, user }: Ctx): Promise<Response> {
  const groups = groupsJson(user);
  if (groups === '[]') return json({ couches: [], inGroups: false });
  const { results } = await db
    .prepare(
      `select c.id, c.name, c.visibility, c.owner_id as ownerId,
         (select count(*) from couch_members x where x.couch_id = c.id) as people,
         exists (select 1 from couch_requests r where r.couch_id = c.id and r.user_id = ?) as requested
       from couches c
       where ${FINDABLE}
         and not exists (select 1 from couch_members m where m.couch_id = c.id and m.user_id = ?)
       order by c.name, c.id limit 50`,
    )
    .bind(user.id, groups, user.id)
    .all<Omit<FoundCouch, 'requested'> & { requested: number }>();
  return json({ couches: results.map((r) => ({ ...r, requested: !!r.requested }) satisfies FoundCouch), inGroups: true });
}

async function couchCount(db: D1Database, userId: string): Promise<number> {
  return (await db.prepare('select count(*) as n from couch_members where user_id = ?').bind(userId).first<{ n: number }>())?.n ?? 0;
}

async function summary(db: D1Database, couchId: string): Promise<CouchSummary> {
  const row = await db
    .prepare('select id, name, (select count(*) from couch_members x where x.couch_id = c.id) as people from couches c where id = ?')
    .bind(couchId)
    .first<{ id: string; name: string; people: number }>();
  return { ...row!, role: 'member', requests: 0 };
}

/**
 * POST /api/couches/<id>/join: joins an open couch at once, or asks to join an invite
 * couch. Answers { joined: true, couch } or { joined: false, requested: true }.
 */
export async function joinCouch(ctx: Ctx, couchId: string): Promise<Response> {
  const { db, user } = ctx;
  if (await roleIn(ctx, couchId)) return json({ joined: true, couch: await summary(db, couchId) });
  const found = await db.prepare(`select c.visibility from couches c where c.id = ? and ${FINDABLE}`).bind(couchId, groupsJson(user)).first<{ visibility: 'invite' | 'open' }>();
  if (!found) return error("That couch doesn't exist, or you can't join it.", 404);
  if ((await couchCount(db, user.id)) >= LIMITS.couchesPerPerson) return error(`You can be on up to ${LIMITS.couchesPerPerson} couches.`);

  if (found.visibility === 'open') {
    if (!(await roomFor(db, couchId))) return error(`That couch is full: it has ${LIMITS.peoplePerCouch} people.`);
    await db.batch([
      db
        .prepare(`insert or ignore into couch_members (couch_id, user_id, name, picture, role, joined_at) values (?, ?, ?, ?, 'member', ?)`)
        .bind(couchId, user.id, user.name, user.picture, now()),
      db.prepare('delete from couch_requests where couch_id = ? and user_id = ?').bind(couchId, user.id),
    ]);
    return json({ joined: true, couch: await summary(db, couchId) }, 201);
  }

  const already = await db.prepare('select 1 from couch_requests where couch_id = ? and user_id = ?').bind(couchId, user.id).first();
  if (!already) {
    const waiting = await db.prepare('select count(*) as n from couch_requests where couch_id = ?').bind(couchId).first<{ n: number }>();
    if ((waiting?.n ?? 0) >= LIMITS.requestsPerCouch) return error('That couch has too many people asking to join. Try again later.');
    await db.prepare('insert or ignore into couch_requests (couch_id, user_id, created_at) values (?, ?, ?)').bind(couchId, user.id, now()).run();
  }
  return json({ joined: false, requested: true }, already ? 200 : 202);
}

/** DELETE /api/couches/<id>/join: takes back the person's own request. */
export async function cancelRequest({ db, user }: Ctx, couchId: string): Promise<Response> {
  await db.prepare('delete from couch_requests where couch_id = ? and user_id = ?').bind(couchId, user.id).run();
  return noContent();
}

/**
 * POST (yes) or DELETE (no) /api/couches/<id>/requests/<userId>: the owner answers
 * someone asking to join. Yes puts them on the couch; either way the request goes.
 */
export async function answerRequest(ctx: Ctx, couchId: string, role: Role, userId: string, yes: boolean): Promise<Response> {
  const { db } = ctx;
  if (role !== 'owner') return error('Only the couch owner can let people in.', 403);
  if (yes) {
    const asked = await db.prepare('select 1 from couch_requests where couch_id = ? and user_id = ?').bind(couchId, userId).first();
    if (!asked) return error("They're not asking to join any more.", 404);
    if (!(await roomFor(db, couchId))) return error(`A couch can have up to ${LIMITS.peoplePerCouch} people.`);
    if ((await couchCount(db, userId)) >= LIMITS.couchesPerPerson) return error(`They're on ${LIMITS.couchesPerPerson} couches already, the most anyone can be on.`);
    await db.batch([
      db.prepare(`insert or ignore into couch_members (couch_id, user_id, name, picture, role, joined_at) values (?, ?, '', null, 'member', ?)`).bind(couchId, userId, now()),
      db.prepare('delete from couch_requests where couch_id = ? and user_id = ?').bind(couchId, userId),
    ]);
  } else {
    await db.prepare('delete from couch_requests where couch_id = ? and user_id = ?').bind(couchId, userId).run();
  }
  return json({ couch: await loadCouch(ctx, couchId, role) });
}
