// The outbox: what the phone keeps while offline, and the rules for sending it.
import { describe, expect, it } from 'vitest';
import {
  OUTBOX_KEY,
  dropItem,
  enqueue,
  flush,
  forgetUser,
  itemsFor,
  lastUser,
  readOutbox,
  rememberUser,
  requestFor,
  saveData,
  savedData,
  withPending,
  type KV,
  type OutboxItem,
  type WhoAmI,
} from '../shared/outbox';
import { DEFAULT_REMINDERS } from '../shared/reminders';
import type { VroomData, FillUpInput } from '../shared/types';

function memory(): KV & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

const CAR = '11111111-1111-4111-8111-111111111111';
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const body = (extra: Partial<FillUpInput> = {}): FillUpInput => ({ carId: CAR, at: '2026-12-01T17:30:00.000Z', odometer: 41_200, gallons: 11.4, costCents: 3456, station: null, ...extra });
const fillup = (userId: string, extra: Partial<OutboxItem> = {}): OutboxItem => ({ id: id(), userId, savedAt: new Date().toISOString(), kind: 'fillup', body: body(), ...extra }) as OutboxItem;

const SAM = { id: 'usr_sam' };
const ALEX = { id: 'usr_alex' };
const me = (who: WhoAmI) => async () => who;
const ok = () => new Response(JSON.stringify({}), { status: 201 });

describe('saving to the outbox', () => {
  it('keeps entries, and an edit before sending replaces the waiting one', () => {
    const kv = memory();
    const a = fillup(SAM.id);
    enqueue(kv, a);
    enqueue(kv, fillup(SAM.id));
    enqueue(kv, { ...a, body: body({ gallons: 9 }), error: 'old problem' } as OutboxItem);
    const items = readOutbox(kv);
    expect(items).toHaveLength(2);
    const edited = items.find((i) => i.id === a.id)!;
    expect(edited.body).toMatchObject({ gallons: 9 });
    // A fresh save clears an earlier refusal: it gets sent again.
    expect(edited.error).toBeUndefined();
    dropItem(kv, a.id);
    expect(readOutbox(kv)).toHaveLength(1);
  });

  it('survives junk in storage', () => {
    const kv = memory();
    kv.setItem(OUTBOX_KEY, 'not json');
    expect(readOutbox(kv)).toEqual([]);
    kv.setItem(OUTBOX_KEY, JSON.stringify([{ id: 'nope' }, fillup(SAM.id), null]));
    expect(readOutbox(kv)).toHaveLength(1);
  });

  it('sends each entry as a PUT to its own id, so sending twice saves it once', () => {
    const item = fillup(SAM.id);
    expect(requestFor(item)).toMatchObject({ path: `/api/fillups/${item.id}`, init: { method: 'PUT' } });
    expect(requestFor({ ...item, kind: 'service' } as OutboxItem).path).toBe(`/api/services/${item.id}`);
  });
});

describe('sending: only as the person who saved it', () => {
  it('sends only the signed-in person’s entries, and holds everyone else’s', async () => {
    const kv = memory();
    const sams = [fillup(SAM.id), fillup(SAM.id)];
    const alexs = fillup(ALEX.id);
    [sams[0]!, alexs, sams[1]!].forEach((i) => enqueue(kv, i));
    const sent: string[] = [];
    const r = await flush(kv, me(SAM), async (i) => (sent.push(i.id), ok()));
    expect(r).toEqual({ state: 'done', userId: SAM.id });
    expect(sent).toEqual(sams.map((i) => i.id)); // oldest first
    expect(readOutbox(kv).map((i) => i.id)).toEqual([alexs.id]);
    // Alex's goes when Alex is the one signed in.
    expect(await flush(kv, me(ALEX), async () => ok())).toEqual({ state: 'done', userId: ALEX.id });
    expect(readOutbox(kv)).toEqual([]);
  });

  it('asks who’s signed in before sending anything', async () => {
    const kv = memory();
    enqueue(kv, fillup(SAM.id));
    let sends = 0;
    const send = async () => (sends++, ok());
    expect(await flush(kv, me('offline'), send)).toEqual({ state: 'offline' });
    expect(await flush(kv, me(null), send)).toEqual({ state: 'signed-out' });
    expect(sends).toBe(0);
    expect(readOutbox(kv)).toHaveLength(1);
  });

  it('doesn’t even ask when nothing’s waiting', async () => {
    const asked: string[] = [];
    expect(await flush(memory(), async () => (asked.push('me'), SAM), async () => ok())).toEqual({ state: 'idle' });
    expect(asked).toEqual([]);
  });

  it('keeps everything when the signal drops or the sign-in has ended mid-way', async () => {
    const kv = memory();
    [fillup(SAM.id), fillup(SAM.id), fillup(SAM.id)].forEach((i) => enqueue(kv, i));
    let calls = 0;
    const r = await flush(kv, me(SAM), async () => {
      if (++calls === 2) throw new TypeError('Failed to fetch');
      return ok();
    });
    expect(r).toEqual({ state: 'offline' });
    expect(readOutbox(kv)).toHaveLength(2);

    const signedOut = await flush(kv, me(SAM), async () => new Response('{"error":"login_required"}', { status: 401 }));
    expect(signedOut).toEqual({ state: 'signed-out' });
    expect(readOutbox(kv)).toHaveLength(2);
  });

  it('tries again later when the server has trouble', async () => {
    const kv = memory();
    enqueue(kv, fillup(SAM.id));
    for (const status of [500, 503, 429]) {
      expect(await flush(kv, me(SAM), async () => new Response('', { status }))).toEqual({ state: 'retry' });
    }
    expect(readOutbox(kv)[0]!.error).toBeUndefined();
  });

  it('marks an entry the server turns down, keeps it for the person, and sends the rest', async () => {
    const kv = memory();
    const refused = fillup(SAM.id);
    const fine = fillup(SAM.id);
    enqueue(kv, refused);
    enqueue(kv, fine);
    const r = await flush(kv, me(SAM), async (i) =>
      i.id === refused.id ? new Response(JSON.stringify({ error: "That car isn't shared with you (anymore)." }), { status: 404 }) : ok(),
    );
    expect(r.state).toBe('done');
    expect(readOutbox(kv)).toEqual([{ ...refused, error: "That car isn't shared with you (anymore)." }]);
    // It isn't sent again on its own.
    let sends = 0;
    expect(await flush(kv, me(SAM), async () => (sends++, ok()))).toEqual({ state: 'idle' });
    expect(sends).toBe(0);
  });

  it('keeps an entry edited while it was on its way, to send the edit', async () => {
    const kv = memory();
    const item = fillup(SAM.id, { savedAt: '2026-12-01T00:00:00.000Z' });
    enqueue(kv, item);
    await flush(kv, me(SAM), async () => {
      enqueue(kv, { ...item, savedAt: '2026-12-01T00:00:05.000Z', body: body({ gallons: 12 }) } as OutboxItem);
      return ok();
    });
    expect(readOutbox(kv).map((i) => i.body)).toEqual([body({ gallons: 12 })]);
  });

  it('lists a person’s own waiting entries, and nobody’s when no one is known', () => {
    const items = [fillup(SAM.id), fillup(ALEX.id)];
    expect(itemsFor(items, SAM.id)).toEqual([items[0]]);
    expect(itemsFor(items, null)).toEqual([]);
  });
});

describe('who was signed in last, and their data', () => {
  const data: VroomData = { cars: [], stations: [] };
  const sam = { id: SAM.id, name: 'Sam', picture: null };

  it('remembers the person and their data for opening offline', () => {
    const kv = memory();
    rememberUser(kv, sam);
    saveData(kv, SAM.id, data);
    expect(lastUser(kv)).toEqual(sam);
    expect(savedData(kv, SAM.id)).toEqual(data);
    expect(savedData(kv, ALEX.id)).toBeNull();
  });

  it('fills in default reminders for data saved before cars had them', () => {
    const kv = memory();
    const old = { cars: [{ id: CAR, name: 'Bean', color: '#2e7d32', role: 'owner', members: [], fillups: [], services: [] }], stations: [] };
    kv.setItem(`vroom:data:v1:${SAM.id}`, JSON.stringify(old));
    expect(savedData(kv, SAM.id)!.cars[0]!.reminders).toEqual(DEFAULT_REMINDERS);
  });

  it('drops the last person’s data when someone else signs in, but not their outbox', () => {
    const kv = memory();
    rememberUser(kv, sam);
    saveData(kv, SAM.id, data);
    enqueue(kv, fillup(SAM.id));
    rememberUser(kv, { id: ALEX.id, name: 'Alex', picture: null });
    expect(savedData(kv, SAM.id)).toBeNull();
    expect(itemsFor(readOutbox(kv), SAM.id)).toHaveLength(1);
  });

  it('forgets the person and their data on sign-out, but keeps their waiting entries for them', () => {
    const kv = memory();
    rememberUser(kv, sam);
    saveData(kv, SAM.id, data);
    enqueue(kv, fillup(SAM.id));
    forgetUser(kv);
    expect(lastUser(kv)).toBeNull();
    expect(savedData(kv, SAM.id)).toBeNull();
    expect(readOutbox(kv)).toHaveLength(1);
  });
});

describe('showing waiting entries', () => {
  const base: VroomData = {
    cars: [
      {
        id: CAR,
        name: 'Bean',
        color: '#2e7d32',
        role: 'owner',
        members: [],
        fillups: [{ id: 'old', carId: CAR, at: '2026-11-01T00:00:00.000Z', odometer: 40_000, gallons: 10, costCents: 3000, stationId: null, addedBy: ALEX.id, missedBefore: false }],
        services: [],
        reminders: DEFAULT_REMINDERS,
      },
    ],
    stations: [],
  };

  it('adds new ones in date order, replaces edited ones, and lists stations named offline', () => {
    const station = { id: '22222222-2222-4222-8222-222222222222', name: 'Maverik', lat: 40.3, lng: -111.7 };
    const added = fillup(SAM.id, { body: body({ station }) });
    const edit = { ...fillup(SAM.id), id: 'old', body: body({ at: '2026-11-01T00:00:00.000Z', odometer: 40_000, gallons: 10.5 }) } as OutboxItem;
    const out = withPending(base, [added, edit]);
    const fillups = out.cars[0]!.fillups;
    expect(fillups.map((f) => f.id)).toEqual([added.id, 'old']);
    expect(fillups[0]).toMatchObject({ stationId: station.id, addedBy: SAM.id });
    // An edit keeps who logged it first.
    expect(fillups[1]).toMatchObject({ gallons: 10.5, addedBy: ALEX.id });
    expect(out.stations).toEqual([station]);
  });

  it('shows a missed fill-up, and a station learning where it is, before they send', () => {
    const imported = { id: '44444444-4444-4444-8444-444444444444', name: 'Alpine Junction', lat: null, lng: null };
    const withImported = { ...base, stations: [imported] };
    const picked = fillup(SAM.id, { body: body({ station: { ...imported, lat: 40.45, lng: -111.78 }, missedBefore: true }) });
    const out = withPending(withImported, [picked]);
    expect(out.cars[0]!.fillups[0]).toMatchObject({ stationId: imported.id, missedBefore: true });
    expect(out.stations).toEqual([{ ...imported, lat: 40.45, lng: -111.78 }]);
    // A station that knows where it is keeps it, whatever a waiting entry carries.
    const located = { ...imported, lat: 40.1, lng: -111.1 };
    expect(withPending({ ...base, stations: [located] }, [picked]).stations).toEqual([located]);
    // Saved before the flag existed: not missed.
    expect(withPending(base, [fillup(SAM.id)]).cars[0]!.fillups[0]!.missedBefore).toBe(false);
  });

  it('leaves out entries for cars that aren’t in the data', () => {
    const elsewhere = fillup(SAM.id, { body: body({ carId: '33333333-3333-4333-8333-333333333333' }) });
    expect(withPending(base, [elsewhere]).cars[0]!.fillups).toHaveLength(1);
  });
});
