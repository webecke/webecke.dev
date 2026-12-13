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
 *   PUT    /api/fillups/:id               FillUpInput                → { fillup, station }
 *   DELETE /api/fillups/:id
 *   PUT    /api/services/:id              ServiceInput               → { service }
 *   DELETE /api/services/:id
 */
import type { WebeckeUser } from '@webecke/sdk';
import type { VroomData, Car, FillUp, Member, Role, Service, Station } from '../shared/types';
import { MAX_CARS_PER_PERSON, MAX_PEOPLE_PER_CAR, checkCarName, checkColor, checkFillUp, checkService, isId, isUserId } from '../shared/validate';
import { DEFAULT_REMINDERS, checkReminders, type ReminderKind, type Reminders } from '../shared/reminders';
import type { Env } from './env';

const MAX_BODY = 16 * 1024;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const error = (status: number, message: string) => json({ error: message }, status);
const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
const NOT_YOURS = "That car isn't shared with you (anymore).";

class BadRequest extends Error {}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new BadRequest('That’s too much at once.');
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
    }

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
const FILLUP_COLS = 'id, car_id as carId, at, odometer, gallons, cost_cents as costCents, station_id as stationId, added_by as addedBy';
const SERVICE_COLS = 'id, car_id as carId, kind, at, odometer, cost_cents as costCents, notes, added_by as addedBy';
/** Stations someone sees: ones they named, and ones on fill-ups of cars they're on. */
const VISIBLE_STATION = `(created_by = ? or id in (select f.station_id from fillups f join car_members m on m.car_id = f.car_id where m.user_id = ? and f.station_id is not null))`;

async function loadData(ctx: Ctx): Promise<VroomData> {
  const { db, user } = ctx;
  const [cars, members, fillups, services, stations, reminders] = await db.batch([
    db.prepare(`select c.id, c.name, c.color, m.role from car_members m join cars c on c.id = m.car_id where m.user_id = ? order by c.created_at, c.id`).bind(user.id),
    db.prepare(`select car_id as carId, user_id as userId, role from car_members where car_id in (${MY_CARS}) order by role = 'owner' desc, added_at`).bind(user.id),
    db.prepare(`select ${FILLUP_COLS} from fillups where car_id in (${MY_CARS}) order by at desc, created_at desc`).bind(user.id),
    db.prepare(`select ${SERVICE_COLS} from services where car_id in (${MY_CARS}) order by at desc, created_at desc`).bind(user.id),
    db.prepare(`select id, name, lat, lng from stations where ${VISIBLE_STATION} order by name`).bind(user.id, user.id),
    db.prepare(`select car_id as carId, kind, every_miles as everyMiles, every_months as everyMonths from car_reminders where car_id in (${MY_CARS})`).bind(user.id),
  ]);
  const byCar = <T extends { carId: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.carId, [...(map.get(r.carId) ?? []), r]);
    return map;
  };
  const membersByCar = byCar(members!.results as (Member & { carId: string })[]);
  const fillupsByCar = byCar(fillups!.results as FillUp[]);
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
    // Named on the phone, maybe offline: create it the first time it's sent. A station
    // that already exists keeps its name; then it must be one this person can see.
    await db
      .prepare('insert or ignore into stations (id, name, lat, lng, created_by, created_at) values (?, ?, ?, ?, ?, ?)')
      .bind(f.station.id, f.station.name, f.station.lat, f.station.lng, user.id, new Date().toISOString())
      .run();
    const seen = await db.prepare(`select 1 from stations where id = ? and ${VISIBLE_STATION}`).bind(f.station.id, user.id, user.id).first();
    if (!seen) return error(400, "That gas station isn't one you've been to. Name it again.");
  }

  const now = new Date().toISOString();
  // On conflict, only on the same car (checked above; `where` keeps it so in a race).
  await db
    .prepare(
      `insert into fillups (id, car_id, at, odometer, gallons, cost_cents, station_id, added_by, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (id) do update set at = excluded.at, odometer = excluded.odometer, gallons = excluded.gallons,
         cost_cents = excluded.cost_cents, station_id = excluded.station_id, updated_at = excluded.updated_at
       where fillups.car_id = excluded.car_id`,
    )
    .bind(id, f.carId, f.at, f.odometer, f.gallons, f.costCents, f.station?.id ?? null, user.id, now, now)
    .run();
  const fillup = await db.prepare(`select ${FILLUP_COLS} from fillups where id = ? and car_id = ?`).bind(id, f.carId).first<FillUp>();
  if (!fillup) return error(409, "That fill-up is on another car. It can't move.");
  const station = f.station ? await db.prepare('select id, name, lat, lng from stations where id = ?').bind(f.station.id).first<Station>() : null;
  return json({ fillup, station }, was ? 200 : 201);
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
