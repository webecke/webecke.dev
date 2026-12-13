// The API through the Worker's real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the gate
// would have signed in.
import { beforeEach, describe, expect, it } from 'vitest';
import type { VroomData, Car, FillUpInput, ServiceInput } from '../shared/types';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

let db: D1Database;
let raw: ReturnType<typeof testDb>['raw'];
beforeEach(() => ({ db, raw } = testDb()));

const SAM = { id: 'usr_sam', name: 'Sam Example', email: 'sam@example.com', groups: ['family'] };
const ALEX = { id: 'usr_alex', name: 'Alex Example', email: 'alex@example.com', groups: ['family'] };
const ROBIN = { id: 'usr_robin', name: 'Robin Example', email: 'robin@example.com', groups: ['family'] };
type Person = typeof SAM | 'anonymous';

async function call(as: Person, method: string, path: string, body?: unknown, host = 'http://localhost:8787') {
  const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: as === 'anonymous' ? 'anonymous' : JSON.stringify(as) } as unknown as Env;
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await worker.fetch!(new Request(host + path, init) as Request<unknown, IncomingRequestCfProperties>, env, ctx);
  const text = await res.text();
  return { status: res.status, body: (text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null) as any, headers: res.headers };
}

const count = (sql: string, ...args: (string | number)[]) => (raw.prepare(sql).get(...args) as { n: number }).n;
const data = async (as: Person): Promise<VroomData> => (await call(as, 'GET', '/api/data')).body;
const uuid = () => crypto.randomUUID();

async function newCar(as: Person = SAM, name = 'The Bean', color = '#2e7d32'): Promise<Car> {
  const r = await call(as, 'POST', '/api/cars', { name, color });
  expect(r.status).toBe(201);
  return r.body.car;
}

const COSTCO = { id: uuid(), name: 'Costco Orem', lat: 40.296_712_3, lng: -111.694_112_9 };
const fill = (carId: string, extra: Partial<FillUpInput> = {}): FillUpInput => ({
  carId,
  at: '2026-12-01T17:30:00.000Z',
  odometer: 41_200,
  gallons: 11.4,
  costCents: 3456,
  station: null,
  ...extra,
});
const service = (carId: string, extra: Partial<ServiceInput> = {}): ServiceInput => ({
  carId,
  kind: 'oil',
  at: '2026-11-20T12:00:00.000Z',
  odometer: 40_900,
  costCents: 6999,
  notes: '',
  ...extra,
});

describe('signing in', () => {
  it('needs a sign-in for every API path, without touching the database', async () => {
    for (const [method, path] of [
      ['GET', '/api/data'],
      ['POST', '/api/cars'],
      ['PUT', `/api/fillups/${uuid()}`],
    ] as const) {
      expect((await call('anonymous', method, path, method === 'GET' ? undefined : {})).status).toBe(401);
    }
    // In production nothing but the gate's pass counts: no pass, no user.
    expect((await call(SAM, 'POST', '/api/cars', { name: 'x', color: '#2e7d32' }, 'https://vroom.webecke.dev')).status).toBe(401);
    expect(count('select count(*) as n from cars')).toBe(0);
  });

  it('serves the page with its security headers', async () => {
    const r = await call(SAM, 'GET', '/');
    expect(r.status).toBe(200);
    const csp = r.headers.get('content-security-policy')!;
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    // Sign out posts to the gate, which redirects to Account: form-action must allow it.
    expect(csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('form-action'))?.split(/\s+/)).toEqual(['form-action', "'self'", 'https://account.webecke.dev']);
  });

  it('answers no-store, so a shared phone never shows a cached answer', async () => {
    expect((await call(SAM, 'GET', '/api/data')).headers.get('cache-control')).toBe('no-store');
  });
});

describe('cars', () => {
  it('starts with none, and a new car is the owner’s', async () => {
    expect(await data(SAM)).toEqual({ cars: [], stations: [] });
    const car = await newCar();
    expect(car).toMatchObject({ name: 'The Bean', color: '#2e7d32', role: 'owner', members: [{ userId: SAM.id, role: 'owner' }], fillups: [], services: [] });
    expect((await data(SAM)).cars.map((c) => c.id)).toEqual([car.id]);
    expect((await data(ALEX)).cars).toEqual([]);
  });

  it('refuses a car without a name, or in a color that isn’t on the list', async () => {
    for (const body of [{ name: '  ', color: '#2e7d32' }, { name: 'x'.repeat(41), color: '#2e7d32' }, { name: 'Bean', color: '#123456' }, { name: 'Bean' }, 'nope']) {
      expect((await call(SAM, 'POST', '/api/cars', body)).status).toBe(400);
    }
    expect(count('select count(*) as n from cars')).toBe(0);
  });

  it('lets anyone on the car rename or recolor it, and no one else', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    const r = await call(ALEX, 'PATCH', `/api/cars/${car.id}`, { name: '  Bean   Machine ', color: '#C62828' });
    expect(r.status).toBe(200);
    expect(r.body.car).toMatchObject({ name: 'Bean Machine', color: '#c62828', role: 'member' });
    expect((await call(ROBIN, 'PATCH', `/api/cars/${car.id}`, { name: 'Mine now' })).status).toBe(404);
    expect((await data(SAM)).cars[0]!.name).toBe('Bean Machine');
  });

  it('lets only the owner delete a car, and takes everything on it along', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: COSTCO }));
    await call(SAM, 'PUT', `/api/services/${uuid()}`, service(car.id));
    expect((await call(ALEX, 'DELETE', `/api/cars/${car.id}`)).status).toBe(403);
    expect((await call(ROBIN, 'DELETE', `/api/cars/${car.id}`)).status).toBe(404);
    expect((await call(SAM, 'DELETE', `/api/cars/${car.id}`)).status).toBe(204);
    for (const t of ['cars', 'car_members', 'fillups', 'services', 'car_reminders']) expect(count(`select count(*) as n from ${t}`), t).toBe(0);
    // The station stays with the person who named it.
    expect((await data(SAM)).stations.map((s) => s.name)).toEqual(['Costco Orem']);
    expect((await data(ALEX)).stations).toEqual([]);
  });
});

describe('sharing a car', () => {
  it('lets the owner add someone, who then sees the car and can log on it', async () => {
    const car = await newCar();
    const r = await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    expect(r.status).toBe(200);
    expect(r.body.members).toEqual([
      { userId: SAM.id, role: 'owner' },
      { userId: ALEX.id, role: 'member' },
    ]);
    // Adding them again changes nothing.
    expect((await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id })).body.members).toHaveLength(2);
    const alexCar = (await data(ALEX)).cars[0]!;
    expect(alexCar).toMatchObject({ id: car.id, role: 'member' });
    expect((await call(ALEX, 'PUT', `/api/fillups/${uuid()}`, fill(car.id))).status).toBe(201);
    expect((await data(SAM)).cars[0]!.fillups[0]!.addedBy).toBe(ALEX.id);
  });

  it('stores only the person’s id', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    const dump = JSON.stringify(raw.prepare('select * from car_members').all());
    expect(dump).not.toContain('example.com');
    expect(dump).not.toContain('Alex');
  });

  it('lets only the owner share, and not with themselves or a made-up id', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    expect((await call(ALEX, 'POST', `/api/cars/${car.id}/members`, { userId: ROBIN.id })).status).toBe(403);
    expect((await call(ROBIN, 'POST', `/api/cars/${car.id}/members`, { userId: ROBIN.id })).status).toBe(404);
    for (const userId of [SAM.id, '', 'has spaces', 'x'.repeat(200), 42]) {
      expect((await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId })).status).toBe(400);
    }
    expect(count('select count(*) as n from car_members')).toBe(2);
  });

  it('stops at 20 people on a car', async () => {
    const car = await newCar();
    for (let i = 0; i < 19; i++) expect((await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: `usr_${i}` })).status).toBe(200);
    expect((await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: 'usr_one_too_many' })).status).toBe(400);
    expect(count('select count(*) as n from car_members')).toBe(20);
  });

  it('lets someone leave, and the owner remove people, but never the owner', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ROBIN.id });
    expect((await call(ALEX, 'DELETE', `/api/cars/${car.id}/members/${ROBIN.id}`)).status).toBe(403);
    expect((await call(ALEX, 'DELETE', `/api/cars/${car.id}/members/${SAM.id}`)).status).toBe(403);
    expect((await call(SAM, 'DELETE', `/api/cars/${car.id}/members/${SAM.id}`)).status).toBe(400);
    expect((await call(ALEX, 'DELETE', `/api/cars/${car.id}/members/${ALEX.id}`)).status).toBe(204);
    expect((await data(ALEX)).cars).toEqual([]);
    const r = await call(SAM, 'DELETE', `/api/cars/${car.id}/members/${ROBIN.id}`);
    expect(r.body.members).toEqual([{ userId: SAM.id, role: 'owner' }]);
    expect((await call(ROBIN, 'PUT', `/api/fillups/${uuid()}`, fill(car.id))).status).toBe(404);
  });
});

describe('fill-ups', () => {
  it('saves one, with the person who logged it', async () => {
    const car = await newCar();
    const id = uuid();
    const r = await call(SAM, 'PUT', `/api/fillups/${id}`, fill(car.id, { at: '2026-12-01T10:30:00-07:00' }));
    expect(r.status).toBe(201);
    expect(r.body.fillup).toEqual({ id, carId: car.id, at: '2026-12-01T17:30:00.000Z', odometer: 41_200, gallons: 11.4, costCents: 3456, stationId: null, addedBy: SAM.id });
    expect((await data(SAM)).cars[0]!.fillups).toEqual([r.body.fillup]);
  });

  it('saves the same fill-up once, however often the phone sends it', async () => {
    const car = await newCar();
    const id = uuid();
    expect((await call(SAM, 'PUT', `/api/fillups/${id}`, fill(car.id))).status).toBe(201);
    expect((await call(SAM, 'PUT', `/api/fillups/${id}`, fill(car.id))).status).toBe(200);
    expect(count('select count(*) as n from fillups')).toBe(1);
  });

  it('lets anyone on the car fix one, keeping who logged it', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    const id = uuid();
    await call(SAM, 'PUT', `/api/fillups/${id}`, fill(car.id));
    const r = await call(ALEX, 'PUT', `/api/fillups/${id}`, fill(car.id, { gallons: 12.1 }));
    expect(r.status).toBe(200);
    expect(r.body.fillup).toMatchObject({ gallons: 12.1, addedBy: SAM.id });
  });

  it('never moves one to another car, or lets someone off the car touch it', async () => {
    const bean = await newCar();
    const other = await newCar(ROBIN, 'Robin’s');
    const id = uuid();
    await call(SAM, 'PUT', `/api/fillups/${id}`, fill(bean.id));
    // Robin can't overwrite Sam's fill-up by sending its id on Robin's own car…
    expect((await call(ROBIN, 'PUT', `/api/fillups/${id}`, fill(other.id, { gallons: 1 }))).status).toBe(409);
    // …nor log on, or delete from, a car Robin isn't on.
    expect((await call(ROBIN, 'PUT', `/api/fillups/${uuid()}`, fill(bean.id))).status).toBe(404);
    expect((await call(ROBIN, 'DELETE', `/api/fillups/${id}`)).status).toBe(404);
    expect((await data(SAM)).cars[0]!.fillups[0]!.gallons).toBe(11.4);
    expect((await call(SAM, 'DELETE', `/api/fillups/${id}`)).status).toBe(204);
    expect(count('select count(*) as n from fillups')).toBe(0);
  });

  it('refuses numbers that don’t make sense', async () => {
    const car = await newCar();
    for (const bad of [
      { odometer: -1 },
      { odometer: 3_000_000 },
      { gallons: 0 },
      { gallons: 500 },
      { costCents: 12.5 },
      { costCents: -100 },
      { at: 'yesterday' },
      { at: '1980-01-01T00:00:00Z' },
      { at: new Date(Date.now() + 5 * 86_400_000).toISOString() },
      { carId: 'not-an-id' },
    ]) {
      expect((await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, bad as Partial<FillUpInput>))).status, JSON.stringify(bad)).toBe(400);
    }
    expect((await call(SAM, 'PUT', '/api/fillups/not-an-id', fill(car.id))).status).toBe(404);
    expect(count('select count(*) as n from fillups')).toBe(0);
  });
});

describe('gas stations', () => {
  it('creates a station named on the phone, the first time a fill-up with it arrives', async () => {
    const car = await newCar();
    const r = await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: COSTCO }));
    expect(r.status).toBe(201);
    expect(r.body.fillup.stationId).toBe(COSTCO.id);
    // Kept to about a meter.
    expect(r.body.station).toEqual({ id: COSTCO.id, name: 'Costco Orem', lat: 40.29671, lng: -111.69411 });
    expect((await data(SAM)).stations).toEqual([r.body.station]);
  });

  it('keeps a station’s first name when it’s sent again', async () => {
    const car = await newCar();
    await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: COSTCO }));
    await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: { ...COSTCO, name: 'Renamed' } }));
    expect(count('select count(*) as n from stations')).toBe(1);
    expect((await data(SAM)).stations[0]!.name).toBe('Costco Orem');
  });

  it('shows a station to the people on a car that used it, and to no one else', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: COSTCO }));
    expect((await data(ALEX)).stations.map((s) => s.id)).toEqual([COSTCO.id]);
    expect((await data(ROBIN)).stations).toEqual([]);
    // Alex can use it on another car of theirs.
    const alexCar = await newCar(ALEX, 'Alex’s');
    expect((await call(ALEX, 'PUT', `/api/fillups/${uuid()}`, fill(alexCar.id, { station: COSTCO }))).status).toBe(201);
    // Once Alex leaves Sam's car, the station still shows through Alex's own fill-up.
    await call(ALEX, 'DELETE', `/api/cars/${car.id}/members/${ALEX.id}`);
    expect((await data(ALEX)).stations.map((s) => s.id)).toEqual([COSTCO.id]);
  });

  it('won’t let someone attach a station they’ve never seen by guessing its id', async () => {
    const car = await newCar();
    await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: COSTCO }));
    const robinCar = await newCar(ROBIN, 'Robin’s');
    const r = await call(ROBIN, 'PUT', `/api/fillups/${uuid()}`, fill(robinCar.id, { station: { ...COSTCO, name: 'Mine' } }));
    expect(r.status).toBe(400);
    expect(count('select count(*) as n from fillups where car_id = ?', robinCar.id)).toBe(0);
    expect((await data(ROBIN)).stations).toEqual([]);
  });

  it('refuses a station without a name or with a location off the map', async () => {
    const car = await newCar();
    for (const station of [
      { ...COSTCO, name: ' ' },
      { ...COSTCO, lat: 91 },
      { ...COSTCO, lng: 'west' },
      { ...COSTCO, id: 'nope' },
    ]) {
      expect((await call(SAM, 'PUT', `/api/fillups/${uuid()}`, fill(car.id, { station: station as never }))).status).toBe(400);
    }
    expect(count('select count(*) as n from stations')).toBe(0);
  });
});

describe('reminders', () => {
  const custom = { oil: { everyMiles: 10_000, everyMonths: null }, rotation: { everyMiles: 5000, everyMonths: 6 }, tires: { everyMiles: null, everyMonths: null } };

  it('starts every car on the default intervals', async () => {
    const car = await newCar();
    expect(car.reminders).toEqual({ oil: { everyMiles: 7500, everyMonths: 12 }, rotation: { everyMiles: 6000, everyMonths: 6 }, tires: { everyMiles: 50_000, everyMonths: 72 } });
  });

  it('lets anyone on the car change them, for everyone on it', async () => {
    const car = await newCar();
    await call(SAM, 'POST', `/api/cars/${car.id}/members`, { userId: ALEX.id });
    const r = await call(ALEX, 'PUT', `/api/cars/${car.id}/reminders`, custom);
    expect(r.status).toBe(200);
    expect(r.body.car.reminders).toEqual(custom);
    expect((await data(SAM)).cars[0]!.reminders).toEqual(custom);
    // Changing them again replaces them.
    expect((await call(SAM, 'PUT', `/api/cars/${car.id}/reminders`, { ...custom, oil: { everyMiles: 5000, everyMonths: 6 } })).body.car.reminders.oil).toEqual({ everyMiles: 5000, everyMonths: 6 });
    expect(count('select count(*) as n from car_reminders')).toBe(3);
  });

  it('keeps them to the people on the car, and refuses ones that don’t make sense', async () => {
    const car = await newCar();
    expect((await call(ROBIN, 'PUT', `/api/cars/${car.id}/reminders`, custom)).status).toBe(404);
    expect((await call(SAM, 'PUT', `/api/cars/${car.id}/reminders`, { ...custom, oil: { everyMiles: -5, everyMonths: 6 } })).status).toBe(400);
    expect((await call(SAM, 'PUT', `/api/cars/${car.id}/reminders`, { oil: custom.oil })).status).toBe(400);
    expect(count('select count(*) as n from car_reminders')).toBe(0);
  });

  it('go with the car when it’s deleted', async () => {
    const car = await newCar();
    await call(SAM, 'PUT', `/api/cars/${car.id}/reminders`, custom);
    await call(SAM, 'DELETE', `/api/cars/${car.id}`);
    expect(count('select count(*) as n from car_reminders')).toBe(0);
  });
});

describe('maintenance', () => {
  it('saves each kind, once per id', async () => {
    const car = await newCar();
    const id = uuid();
    const r = await call(SAM, 'PUT', `/api/services/${id}`, service(car.id));
    expect(r.status).toBe(201);
    expect(r.body.service).toEqual({ id, carId: car.id, kind: 'oil', at: '2026-11-20T12:00:00.000Z', odometer: 40_900, costCents: 6999, notes: '', addedBy: SAM.id });
    expect((await call(SAM, 'PUT', `/api/services/${id}`, service(car.id))).status).toBe(200);
    for (const kind of ['tires', 'rotation'] as const) expect((await call(SAM, 'PUT', `/api/services/${uuid()}`, service(car.id, { kind, odometer: null, costCents: null }))).status).toBe(201);
    expect((await call(SAM, 'PUT', `/api/services/${uuid()}`, service(car.id, { kind: 'other', notes: 'New wipers' }))).status).toBe(201);
    expect((await data(SAM)).cars[0]!.services).toHaveLength(4);
  });

  it('needs a note for other maintenance, and a kind it knows', async () => {
    const car = await newCar();
    expect((await call(SAM, 'PUT', `/api/services/${uuid()}`, service(car.id, { kind: 'other' }))).status).toBe(400);
    expect((await call(SAM, 'PUT', `/api/services/${uuid()}`, service(car.id, { kind: 'wash' as never }))).status).toBe(400);
    expect((await call(SAM, 'PUT', `/api/services/${uuid()}`, service(car.id, { notes: 'x'.repeat(501) }))).status).toBe(400);
    expect(count('select count(*) as n from services')).toBe(0);
  });

  it('keeps maintenance to the people on the car', async () => {
    const car = await newCar();
    const id = uuid();
    await call(SAM, 'PUT', `/api/services/${id}`, service(car.id));
    expect((await call(ROBIN, 'PUT', `/api/services/${uuid()}`, service(car.id))).status).toBe(404);
    expect((await call(ROBIN, 'DELETE', `/api/services/${id}`)).status).toBe(404);
    expect((await call(SAM, 'DELETE', `/api/services/${id}`)).status).toBe(204);
  });
});
