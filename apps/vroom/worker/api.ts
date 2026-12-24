/**
 * Vroom's API. Everything is about cars, and a car is seen and changed only by the people
 * on it (car_members). The owner shares it and can delete it; anyone on it logs fill-ups
 * and maintenance, and can fix or delete them.
 *
 * Fill-ups and maintenance are saved with PUT and an id made on the phone, so the page
 * can keep them while offline and send them later, more than once if it must: the same
 * id saves the same row.
 *
 *   GET    /api/data                      everything this person can see (VroomData)
 *   POST   /api/cars                      { name, color }            → { car }
 *   PATCH  /api/cars/:id                  { name?, color? }          → { car }   anyone on it
 *   DELETE /api/cars/:id                                                         owner only
 *   POST   /api/cars/:id/members          { userId }                 → { members } owner only
 *   DELETE /api/cars/:id/members/:userId  the owner removes someone, or someone leaves
 *   PUT    /api/cars/:id/reminders        Reminders                  → { car }   anyone on it
 *   POST   /api/cars/:id/import           ImportInput                → { imported, car } anyone on it
 *   POST   /api/stations/locations        LocationsInput             → { placed }
 *   PUT    /api/fillups/:id               FillUpInput                → { fillup, station }
 *   DELETE /api/fillups/:id
 *   PUT    /api/services/:id              ServiceInput               → { service }
 *   DELETE /api/services/:id
 *
 * Gas stations: someone sees the ones they named, ones on fill-ups of cars they're on, and
 * ones named by people in their groups. Only the fill-ups say who went where, and those
 * stay with the car. A station imported from a spreadsheet has no location until someone
 * picks it at the pump or imports its location; once set, a location never moves.
 */
import type { WebeckeUser } from '@webecke/sdk';
import type { VroomData, Car, FillUp, Member, Role, Service, Station } from '../shared/types';
import { MAX_CARS_PER_PERSON, MAX_PEOPLE_PER_CAR, checkCarName, checkColor, checkFillUp, checkImport, checkLocations, checkService, isId, isUserId } from '../shared/validate';
import { DEFAULT_REMINDERS, checkReminders, type ReminderKind, type Reminders } from '../shared/reminders';
import type { Env } from './env';

const MAX_BODY = 16 * 1024;
/** An import: up to 2000 fill-ups at about 200 bytes each. */
const MAX_IMPORT_BODY = 1024 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const error = (status: number, message: string) => json({ error: message }, status);
const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
const NOT_YOURS = "That car isn't shared with you (anymore).";

class BadRequest extends Error {}

async function readJson(request: Request, max = MAX_BODY): Promise<unknown> {
  const text = await request.text();
  if (text.length > max) throw new BadRequest('That’s too much at once.');
  try {
    return JSON.parse(text);
  } catch {
    throw new BadRequest('Send JSON.');
  }
}

interface Ctx {
  db: D1Database;
  user: WebeckeUser;
}

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  // Family-only (app.json): the SDK has already turned away anyone the gate didn't sign in.
  if (!user) return error(401, 'Sign in first.');
  const ctx: Ctx = { db: env.DB, user };
  const { pathname } = new URL(request.url);
  const parts = pathname.split('/').slice(2); // ['', 'api', ...]
  const [a, b, c, d, e] = parts;
  const m = request.method;

  try {
    if (a === 'data' && !b && m === 'GET') return json(await loadData(ctx));

    if (a === 'cars') {
      if (!b && m === 'POST') return await createCar(ctx, await readJson(request));
      if (!isId(b)) return error(404, 'Not found');
      if (!c && m === 'PATCH') return await updateCar(ctx, b, await readJson(request));
      if (!c && m === 'DELETE') return await deleteCar(ctx, b);
      if (c === 'members' && !d && m === 'POST') return await addMember(ctx, b, await readJson(request));
      if (c === 'members' && d && !e && m === 'DELETE') return await removeMember(ctx, b, decodeURIComponent(d));
      if (c === 'reminders' && !d && m === 'PUT') return await setReminders(ctx, b, await readJson(request));
      if (c === 'import' && !d && m === 'POST') return await importFillUps(ctx, b, await readJson(request, MAX_IMPORT_BODY));
    }

    if (a === 'stations' && b === 'locations' && !c && m === 'POST') return await placeStations(ctx, await readJson(request, MAX_IMPORT_BODY));

    if ((a === 'fillups' || a === 'services') && isId(b) && !c) {
      if (m === 'PUT') return a === 'fillups' ? await putFillUp(ctx, b, await readJson(request)) : await putService(ctx, b, await readJson(request));
      if (m === 'DELETE') return await deleteEntry(ctx, a, b);
    }
  } catch (err) {
    if (err instanceof BadRequest) return error(400, err.message);
    throw err;
  }
  return error(404, 'Not found');
}

/** This person's role on a car, or null if they aren't on it. */
async function roleOn(ctx: Ctx, carId: string): Promise<Role | null> {
  const row = await ctx.db.prepare('select role from car_members where car_id = ? and user_id = ?').bind(carId, ctx.user.id).first<{ role: Role }>();
  return row?.role ?? null;
}

const MY_CARS = 'select car_id from car_members where user_id = ?';
const FILLUP_COLS = 'id, car_id as carId, at, odometer, gallons, cost_cents as costCents, station_id as stationId, added_by as addedBy, missed_before as missedBefore';
const SERVICE_COLS = 'id, car_id as carId, kind, at, odometer, cost_cents as costCents, notes, added_by as addedBy';
/** SQLite has no booleans: missed_before comes back 0 or 1. */
const toFillUp = (row: Omit<FillUp, 'missedBefore'> & { missedBefore: number | boolean }): FillUp => ({ ...row, missedBefore: !!row.missedBefore });

/**
 * Stations someone sees: ones they named, ones on fill-ups of cars they're on, and ones
 * named by people in their groups. Bind visibleTo(user) for its three `?`.
 */
const VISIBLE_STATION = `(created_by = ?
  or id in (select f.station_id from fillups f join car_members m on m.car_id = f.car_id where m.user_id = ? and f.station_id is not null)
  or id in (select station_id from station_groups where grp in (select value from json_each(?))))`;
const visibleTo = (user: WebeckeUser) => [user.id, user.id, JSON.stringify(user.groups)];

/**
 * Brings the groups on this person's stations in step with their groups now. The Worker
 * only knows the signed-in person's groups, so this runs whenever they open Vroom or name
 * a station: someone who leaves a group stops sharing their stations with it then.
 */
function syncStationGroups(ctx: Ctx): D1PreparedStatement[] {
  const groups = JSON.stringify(ctx.user.groups);
  return [
    ctx.db.prepare('delete from station_groups where station_id in (select id from stations where created_by = ?) and grp not in (select value from json_each(?))').bind(ctx.user.id, groups),
    ctx.db.prepare('insert or ignore into station_groups (station_id, grp) select s.id, g.value from stations s join json_each(?) g where s.created_by = ?').bind(groups, ctx.user.id),
  ];
}

async function loadData(ctx: Ctx): Promise<VroomData> {
  const { db, user } = ctx;
  const [, , cars, members, fillups, services, stations, reminders] = await db.batch([
    ...syncStationGroups(ctx),
    db.prepare(`select c.id, c.name, c.color, m.role from car_members m join cars c on c.id = m.car_id where m.user_id = ? order by c.created_at, c.id`).bind(user.id),
    db.prepare(`select car_id as carId, user_id as userId, role from car_members where car_id in (${MY_CARS}) order by role = 'owner' desc, added_at`).bind(user.id),
    db.prepare(`select ${FILLUP_COLS} from fillups where car_id in (${MY_CARS}) order by at desc, created_at desc`).bind(user.id),
    db.prepare(`select ${SERVICE_COLS} from services where car_id in (${MY_CARS}) order by at desc, created_at desc`).bind(user.id),
    db.prepare(`select id, name, lat, lng from stations where ${VISIBLE_STATION} order by name`).bind(...visibleTo(user)),
    db.prepare(`select car_id as carId, kind, every_miles as everyMiles, every_months as everyMonths from car_reminders where car_id in (${MY_CARS})`).bind(user.id),
  ]);
  const byCar = <T extends { carId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.carId, [...(map.get(r.carId) ?? []), r]);
    return map;
  };
  const membersByCar = byCar(members!.results as (Member & { carId: string })[]);
  const fillupsByCar = byCar((fillups!.results as Parameters<typeof toFillUp>[0][]).map(toFillUp));
  const servicesByCar = byCar(services!.results as Service[]);
  const remindersByCar = byCar(reminders!.results as { carId: string; kind: ReminderKind; everyMiles: number | null; everyMonths: number | null }[]);
  const resolve = (carId: string): Reminders => {
    const out = structuredClone(DEFAULT_REMINDERS);
    for (const r of remindersByCar.get(carId) ?? []) out[r.kind] = { everyMiles: r.everyMiles, everyMonths: r.everyMonths };
    return out;
  };
  return {
    cars: (cars!.results as { id: string; name: string; color: string; role: Role }[]).map((car) => ({
      ...car,
      members: (membersByCar.get(car.id) ?? []).map(({ userId, role }) => ({ userId, role })),
      fillups: fillupsByCar.get(car.id) ?? [],
      services: servicesByCar.get(car.id) ?? [],
      reminders: resolve(car.id),
    })),
    stations: stations!.results as Station[],
  };
}

async function oneCar(ctx: Ctx, carId: string): Promise<Car | undefined> {
  return (await loadData(ctx)).cars.find((c) => c.id === carId);
}

async function createCar(ctx: Ctx, body: unknown): Promise<Response> {
  const o = (body ?? {}) as { name?: unknown; color?: unknown };
  const name = checkCarName(o.name);
  if (!name.ok) return error(400, name.error);
  const color = checkColor(o.color);
  if (!color.ok) return error(400, color.error);
  const count = await ctx.db.prepare('select count(*) as n from car_members where user_id = ?').bind(ctx.user.id).first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_CARS_PER_PERSON) return error(400, `That's ${MAX_CARS_PER_PERSON} cars already. Delete or leave one first.`);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await ctx.db.batch([
    ctx.db.prepare('insert into cars (id, name, color, owner_id, created_at) values (?, ?, ?, ?, ?)').bind(id, name.value, color.value, ctx.user.id, now),
    ctx.db.prepare(`insert into car_members (car_id, user_id, role, added_at) values (?, ?, 'owner', ?)`).bind(id, ctx.user.id, now),
  ]);
  return json({ car: await oneCar(ctx, id) }, 201);
}

async function updateCar(ctx: Ctx, carId: string, body: unknown): Promise<Response> {
  if (!(await roleOn(ctx, carId))) return error(404, NOT_YOURS);
  const o = (body ?? {}) as { name?: unknown; color?: unknown };
  if (o.name !== undefined) {
    const name = checkCarName(o.name);
    if (!name.ok) return error(400, name.error);
    await ctx.db.prepare('update cars set name = ? where id = ?').bind(name.value, carId).run();
  }
  if (o.color !== undefined) {
    const color = checkColor(o.color);
    if (!color.ok) return error(400, color.error);
    await ctx.db.prepare('update cars set color = ? where id = ?').bind(color.value, carId).run();
  }
  return json({ car: await oneCar(ctx, carId) });
}

async function setReminders(ctx: Ctx, carId: string, body: unknown): Promise<Response> {
  if (!(await roleOn(ctx, carId))) return error(404, NOT_YOURS);
  const checked = checkReminders(body);
  if (!checked.ok) return error(400, checked.error);
  await ctx.db.batch(
    Object.entries(checked.value).map(([kind, r]) =>
      ctx.db
        .prepare(
          `insert into car_reminders (car_id, kind, every_miles, every_months) values (?, ?, ?, ?)
           on conflict (car_id, kind) do update set every_miles = excluded.every_miles, every_months = excluded.every_months`,
        )
        .bind(carId, kind, r.everyMiles, r.everyMonths),
    ),
  );
  return json({ car: await oneCar(ctx, carId) });
}

async function deleteCar(ctx: Ctx, carId: string): Promise<Response> {
  const role = await roleOn(ctx, carId);
  if (!role) return error(404, NOT_YOURS);
  if (role !== 'owner') return error(403, 'Only the owner can delete this car. You can leave it instead.');
  // One batch: all of it goes, or none. Stations stay with whoever named them.
  await ctx.db.batch([
    ctx.db.prepare('delete from fillups where car_id = ?').bind(carId),
    ctx.db.prepare('delete from services where car_id = ?').bind(carId),
    ctx.db.prepare('delete from car_members where car_id = ?').bind(carId),
    ctx.db.prepare('delete from car_reminders where car_id = ?').bind(carId),
    ctx.db.prepare('delete from cars where id = ?').bind(carId),
  ]);
  return noContent();
}

async function members(ctx: Ctx, carId: string): Promise<Member[]> {
  const { results } = await ctx.db
    .prepare(`select user_id as userId, role from car_members where car_id = ? order by role = 'owner' desc, added_at`)
    .bind(carId)
    .all<Member>();
  return results;
}

async function addMember(ctx: Ctx, carId: string, body: unknown): Promise<Response> {
  const role = await roleOn(ctx, carId);
  if (!role) return error(404, NOT_YOURS);
  if (role !== 'owner') return error(403, 'Only the owner can share this car.');
  const userId = (body as { userId?: unknown } | null)?.userId;
  if (!isUserId(userId)) return error(400, 'Pick someone to share with.');
  if (userId === ctx.user.id) return error(400, "It's already yours.");
  const now = new Date().toISOString();
  // One statement, so two quick taps can't go past the limit together.
  const r = await ctx.db
    .prepare(
      `insert or ignore into car_members (car_id, user_id, role, added_at)
       select ?, ?, 'member', ? where (select count(*) from car_members where car_id = ?) < ?`,
    )
    .bind(carId, userId, now, carId, MAX_PEOPLE_PER_CAR)
    .run();
  if (!r.meta.changes) {
    const already = await ctx.db.prepare('select 1 from car_members where car_id = ? and user_id = ?').bind(carId, userId).first();
    if (!already) return error(400, `A car can have up to ${MAX_PEOPLE_PER_CAR} people.`);
  }
  return json({ members: await members(ctx, carId) });
}

async function removeMember(ctx: Ctx, carId: string, userId: string): Promise<Response> {
  const role = await roleOn(ctx, carId);
  if (!role) return error(404, NOT_YOURS);
  const leaving = userId === ctx.user.id;
  if (leaving && role === 'owner') return error(400, "The owner can't leave. Delete the car instead.");
  if (!leaving && role !== 'owner') return error(403, 'Only the owner can remove people.');
  // `role = 'member'`: the owner is never removed. What they logged stays with the car.
  await ctx.db.prepare(`delete from car_members where car_id = ? and user_id = ? and role = 'member'`).bind(carId, userId).run();
  return leaving ? noContent() : json({ members: await members(ctx, carId) });
}

/** The car an existing fill-up or maintenance row is on, if the row exists. */
async function existingCar(ctx: Ctx, table: 'fillups' | 'services', id: string): Promise<string | null> {
  const row = await ctx.db.prepare(`select car_id as carId from ${table} where id = ?`).bind(id).first<{ carId: string }>();
  return row?.carId ?? null;
}

async function putFillUp(ctx: Ctx, id: string, body: unknown): Promise<Response> {
  const checked = checkFillUp(body);
  if (!checked.ok) return error(400, checked.error);
  const f = checked.value;
  if (!(await roleOn(ctx, f.carId))) return error(404, NOT_YOURS);
  const was = await existingCar(ctx, 'fillups', id);
  if (was && was !== f.carId) return error(409, "That fill-up is on another car. It can't move.");

  const { db, user } = ctx;
  if (f.station) {
    // Named on the phone, maybe offline: create it the first time it's sent, shared with
    // this person's groups. A station that already exists keeps its name; then it must be
    // one this person can see.
    await db.batch([
      db.prepare('insert or ignore into stations (id, name, lat, lng, created_by, created_at) values (?, ?, ?, ?, ?, ?)').bind(f.station.id, f.station.name, f.station.lat, f.station.lng, user.id, new Date().toISOString()),
      ...syncStationGroups(ctx),
    ]);
    const seen = await db.prepare(`select 1 from stations where id = ? and ${VISIBLE_STATION}`).bind(f.station.id, ...visibleTo(user)).first();
    if (!seen) return error(400, "That gas station isn't one you can see. Pick it again.");
    // Picked at the pump, and it didn't know where it is yet: now it does. Never moved after.
    if (f.station.lat !== null) await db.prepare('update stations set lat = ?, lng = ? where id = ? and lat is null').bind(f.station.lat, f.station.lng, f.station.id).run();
  }

  const now = new Date().toISOString();
  // On conflict, only on the same car (checked above; `where` keeps it so in a race).
  await db
    .prepare(
      `insert into fillups (id, car_id, at, odometer, gallons, cost_cents, station_id, missed_before, added_by, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (id) do update set at = excluded.at, odometer = excluded.odometer, gallons = excluded.gallons,
         cost_cents = excluded.cost_cents, station_id = excluded.station_id, missed_before = excluded.missed_before,
         updated_at = excluded.updated_at
       where fillups.car_id = excluded.car_id`,
    )
    .bind(id, f.carId, f.at, f.odometer, f.gallons, f.costCents, f.station?.id ?? null, f.missedBefore ? 1 : 0, user.id, now, now)
    .run();
  const row = await db.prepare(`select ${FILLUP_COLS} from fillups where id = ? and car_id = ?`).bind(id, f.carId).first<Parameters<typeof toFillUp>[0]>();
  if (!row) return error(409, "That fill-up is on another car. It can't move.");
  const fillup = toFillUp(row);
  const station = f.station ? await db.prepare('select id, name, lat, lng from stations where id = ?').bind(f.station.id).first<Station>() : null;
  return json({ fillup, station }, was ? 200 : 201);
}

/**
 * Fill-ups from a spreadsheet, all at once: every row saves, or none does. Rows keep the
 * ids the phone made from them, so importing the same file again updates them instead of
 * adding them twice. Stations it names start with no location.
 */
async function importFillUps(ctx: Ctx, carId: string, body: unknown): Promise<Response> {
  if (!(await roleOn(ctx, carId))) return error(404, NOT_YOURS);
  const checked = checkImport(body);
  if (!checked.ok) return error(400, checked.error);
  const { db, user } = ctx;
  const { fillups } = checked.value;
  const used = new Set(fillups.flatMap((f) => (f.stationId ? [f.stationId] : [])));
  const stations = checked.value.stations.filter((s) => used.has(s.id));
  const named = new Set(stations.map((s) => s.id));

  // Every station a row uses is new, or one this person can already see. A new one's id
  // mustn't already belong to someone else's station.
  const { results: found } = await db
    .prepare(`select id, ${VISIBLE_STATION} as seen from stations where id in (select value from json_each(?))`)
    .bind(...visibleTo(user), JSON.stringify([...used]))
    .all<{ id: string; seen: number }>();
  const seen = new Map(found.map((r) => [r.id, !!r.seen]));
  for (const id of used) {
    if (seen.has(id) ? !seen.get(id) : !named.has(id)) return error(400, "One of those gas stations isn't one you can see. Check them and import again.");
  }
  // Ids are made from the car too, so one on another car means something's wrong.
  const clash = await db.prepare('select 1 from fillups where id in (select value from json_each(?)) and car_id != ? limit 1').bind(JSON.stringify(fillups.map((f) => f.id)), carId).first();
  if (clash) return error(409, "Some of those fill-ups are on another car. They can't move.");

  const now = new Date().toISOString();
  const rows = fillups.map((f) => ({ ...f, missedBefore: f.missedBefore ? 1 : 0 }));
  // One batch: three statements, however many rows.
  await db.batch([
    db
      .prepare(`insert or ignore into stations (id, name, lat, lng, created_by, created_at) select json_extract(value, '$.id'), json_extract(value, '$.name'), null, null, ?, ? from json_each(?)`)
      .bind(user.id, now, JSON.stringify(stations.filter((s) => !seen.has(s.id)))),
    ...syncStationGroups(ctx),
    db
      .prepare(
        `insert into fillups (id, car_id, at, odometer, gallons, cost_cents, station_id, missed_before, added_by, created_at, updated_at)
         select json_extract(value, '$.id'), ?, json_extract(value, '$.at'), json_extract(value, '$.odometer'), json_extract(value, '$.gallons'),
           json_extract(value, '$.costCents'), json_extract(value, '$.stationId'), json_extract(value, '$.missedBefore'), ?, ?, ?
         from json_each(?) where true
         on conflict (id) do update set at = excluded.at, odometer = excluded.odometer, gallons = excluded.gallons,
           cost_cents = excluded.cost_cents, station_id = excluded.station_id, missed_before = excluded.missed_before,
           updated_at = excluded.updated_at
         where fillups.car_id = excluded.car_id`,
      )
      .bind(carId, user.id, now, now, JSON.stringify(rows)),
  ]);
  return json({ imported: fillups.length, car: await oneCar(ctx, carId) });
}

/**
 * Where stations are, from a spreadsheet: each one must be a station this person can
 * see. Only stations with no location yet take one, as when someone picks one at the
 * pump; a location already set never moves. One statement, so all of it saves or none.
 */
async function placeStations(ctx: Ctx, body: unknown): Promise<Response> {
  const checked = checkLocations(body);
  if (!checked.ok) return error(400, checked.error);
  const { db, user } = ctx;
  const list = JSON.stringify(checked.value.locations);
  const ids = JSON.stringify(checked.value.locations.map((l) => l.stationId));
  const seen = await db
    .prepare(`select count(*) as n from stations where id in (select value from json_each(?)) and ${VISIBLE_STATION}`)
    .bind(ids, ...visibleTo(user))
    .first<{ n: number }>();
  if ((seen?.n ?? 0) !== checked.value.locations.length) return error(400, "One of those gas stations isn't one you can see. Check them and try again.");
  const pick = (field: 'lat' | 'lng') => `(select json_extract(value, '$.${field}') from json_each(?) where json_extract(value, '$.stationId') = stations.id)`;
  const r = await db
    .prepare(`update stations set lat = ${pick('lat')}, lng = ${pick('lng')} where lat is null and id in (select value from json_each(?)) and ${VISIBLE_STATION}`)
    .bind(list, list, ids, ...visibleTo(user))
    .run();
  return json({ placed: r.meta.changes });
}

async function putService(ctx: Ctx, id: string, body: unknown): Promise<Response> {
  const checked = checkService(body);
  if (!checked.ok) return error(400, checked.error);
  const s = checked.value;
  if (!(await roleOn(ctx, s.carId))) return error(404, NOT_YOURS);
  const was = await existingCar(ctx, 'services', id);
  if (was && was !== s.carId) return error(409, "That maintenance is on another car. It can't move.");

  const now = new Date().toISOString();
  await ctx.db
    .prepare(
      `insert into services (id, car_id, kind, at, odometer, cost_cents, notes, added_by, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (id) do update set kind = excluded.kind, at = excluded.at, odometer = excluded.odometer,
         cost_cents = excluded.cost_cents, notes = excluded.notes, updated_at = excluded.updated_at
       where services.car_id = excluded.car_id`,
    )
    .bind(id, s.carId, s.kind, s.at, s.odometer, s.costCents, s.notes, ctx.user.id, now, now)
    .run();
  const service = await ctx.db.prepare(`select ${SERVICE_COLS} from services where id = ? and car_id = ?`).bind(id, s.carId).first<Service>();
  if (!service) return error(409, "That maintenance is on another car. It can't move.");
  return json({ service }, was ? 200 : 201);
}

async function deleteEntry(ctx: Ctx, table: 'fillups' | 'services', id: string): Promise<Response> {
  // Only on a car this person is on: guessing an id deletes nothing.
  const r = await ctx.db.prepare(`delete from ${table} where id = ? and car_id in (${MY_CARS})`).bind(id, ctx.user.id).run();
  return r.meta.changes ? noContent() : error(404, 'Already gone.');
}
