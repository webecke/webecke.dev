/**
 * The outbox: fill-ups and maintenance saved on the phone, waiting to be sent.
 *
 * Every save goes here first, online or not, then gets sent. Each entry is stamped with
 * the id of the person who saved it, and is only ever sent while that same person is
 * signed in, so a phone that changes hands never files one person's entries under
 * someone else. The server doesn't trust the stamp: it saves under whoever the gate
 * signed in. The stamp only decides what this phone sends, and when.
 *
 * Plain functions over a small key-value store (localStorage in the page), so tests can
 * run them without a browser.
 */
import type { VroomData, FillUp, FillUpInput, Service, ServiceInput, Station } from './types';
import { DEFAULT_REMINDERS } from './reminders';
import { isId } from './validate';

export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface Base {
  /** The fill-up's or maintenance's own id, made on the phone. Saving it again replaces it. */
  id: string;
  /** Who saved it: only sent while they're the one signed in. */
  userId: string;
  savedAt: string;
  /** Set when the server turned it down (say, the car was unshared). It waits for the person to fix or drop it. */
  error?: string;
}
export type OutboxItem = (Base & { kind: 'fillup'; body: FillUpInput }) | (Base & { kind: 'service'; body: ServiceInput });

export const OUTBOX_KEY = 'vroom:outbox:v1';

function isItem(v: unknown): v is OutboxItem {
  const o = v as Partial<OutboxItem> | null;
  return !!o && isId(o.id) && typeof o.userId === 'string' && !!o.userId && (o.kind === 'fillup' || o.kind === 'service') && typeof o.body === 'object' && o.body !== null;
}

export function readOutbox(kv: KV): OutboxItem[] {
  try {
    const parsed = JSON.parse(kv.getItem(OUTBOX_KEY) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.filter(isItem) : [];
  } catch {
    return [];
  }
}

function write(kv: KV, items: OutboxItem[]): void {
  if (items.length) kv.setItem(OUTBOX_KEY, JSON.stringify(items));
  else kv.removeItem(OUTBOX_KEY);
}

/** Adds an entry, or replaces the waiting one with the same id (an edit before it was sent). */
export function enqueue(kv: KV, item: OutboxItem): void {
  const items = readOutbox(kv).filter((i) => i.id !== item.id);
  const { error: _drop, ...fresh } = item;
  write(kv, [...items, fresh as OutboxItem]);
}

export function dropItem(kv: KV, id: string): void {
  write(kv, readOutbox(kv).filter((i) => i.id !== id));
}

function markItem(kv: KV, id: string, error: string): void {
  write(kv, readOutbox(kv).map((i) => (i.id === id ? { ...i, error } : i)));
}

export const itemsFor = (items: OutboxItem[], userId: string | null | undefined) => (userId ? items.filter((i) => i.userId === userId) : []);

/** Who's signed in right now: a user id, null for nobody, or 'offline' if we couldn't ask. */
export type WhoAmI = { id: string } | null | 'offline';

export type FlushResult =
  | { state: 'idle' } // nothing waiting for this person
  | { state: 'offline' }
  | { state: 'signed-out' } // the gate says nobody's signed in, or the API said 401
  | { state: 'retry' } // the server had trouble: try again later
  | { state: 'done'; userId: string };

/**
 * Sends what the signed-in person has waiting, oldest first. Asks who's signed in first,
 * and sends only entries stamped with that id. Stops at the first sign of no signal, a
 * sign-in that ended, or a server problem, so the order is kept. An entry the server
 * turns down is marked with why, and the rest go on.
 */
export async function flush(kv: KV, whoAmI: () => Promise<WhoAmI>, send: (item: OutboxItem) => Promise<Response>): Promise<FlushResult> {
  if (readOutbox(kv).every((i) => i.error)) return { state: 'idle' };
  const who = await whoAmI();
  if (who === 'offline') return { state: 'offline' };
  if (!who) return { state: 'signed-out' };

  for (const item of itemsFor(readOutbox(kv), who.id)) {
    if (item.error) continue;
    let res: Response;
    try {
      res = await send(item);
    } catch {
      return { state: 'offline' };
    }
    if (res.ok) {
      // Only if it wasn't edited again while this was on its way.
      const now = readOutbox(kv).find((i) => i.id === item.id);
      if (now && now.savedAt === item.savedAt) dropItem(kv, item.id);
      continue;
    }
    if (res.status === 401) return { state: 'signed-out' };
    if (res.status === 408 || res.status === 429 || res.status >= 500) return { state: 'retry' };
    const body = (await res.json().catch(() => ({}))) as { error?: unknown };
    markItem(kv, item.id, typeof body.error === 'string' ? body.error : `It wasn't saved (${res.status}).`);
  }
  return { state: 'done', userId: who.id };
}

/** The request that sends an entry. */
export function requestFor(item: OutboxItem): { path: string; init: RequestInit } {
  return {
    path: `/api/${item.kind === 'fillup' ? 'fillups' : 'services'}/${item.id}`,
    init: { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(item.body) },
  };
}

/**
 * What the page shows: the server's data with this person's waiting entries laid over it
 * (new ones added, edited ones replaced), and stations named offline added to the list.
 */
export function withPending(data: VroomData, items: OutboxItem[]): VroomData {
  if (!items.length) return data;
  const stations = new Map<string, Station>(data.stations.map((s) => [s.id, s]));
  const cars = data.cars.map((car) => {
    let fillups = car.fillups;
    let services = car.services;
    for (const item of items) {
      if (item.body.carId !== car.id) continue;
      if (item.kind === 'fillup') {
        const { station, missedBefore, ...rest } = item.body;
        const old = fillups.find((f) => f.id === item.id);
        const f: FillUp = { ...rest, id: item.id, stationId: station?.id ?? null, addedBy: old?.addedBy ?? item.userId, missedBefore: missedBefore ?? false };
        fillups = [f, ...fillups.filter((x) => x.id !== item.id)];
        // A station named offline, or one that learns its location when this sends.
        const known = station && stations.get(station.id);
        if (station && (!known || (known.lat === null && station.lat !== null))) stations.set(station.id, known ? { ...known, lat: station.lat, lng: station.lng } : station);
      } else {
        const old = services.find((s) => s.id === item.id);
        const s: Service = { ...item.body, id: item.id, addedBy: old?.addedBy ?? item.userId };
        services = [s, ...services.filter((x) => x.id !== item.id)];
      }
    }
    const newest = <T extends { at: string }>(a: T, b: T) => b.at.localeCompare(a.at);
    return { ...car, fillups: [...fillups].sort(newest), services: [...services].sort(newest) };
  });
  return { cars, stations: [...stations.values()] };
}

// ---------- Who was signed in last, and their data, for opening with no signal ----------

export interface KnownUser {
  id: string;
  name: string;
  picture: string | null;
}
const USER_KEY = 'vroom:user:v1';
const dataKey = (userId: string) => `vroom:data:v1:${userId}`;

export function lastUser(kv: KV): KnownUser | null {
  try {
    const u = JSON.parse(kv.getItem(USER_KEY) ?? 'null') as KnownUser | null;
    return u && typeof u.id === 'string' && u.id ? { id: u.id, name: String(u.name ?? ''), picture: typeof u.picture === 'string' ? u.picture : null } : null;
  } catch {
    return null;
  }
}

/**
 * Remembers who the gate says is signed in. Someone else signing in on this phone drops
 * the last person's saved data (not their outbox, which waits for them, unseen).
 */
export function rememberUser(kv: KV, user: KnownUser): void {
  const before = lastUser(kv);
  if (before && before.id !== user.id) kv.removeItem(dataKey(before.id));
  kv.setItem(USER_KEY, JSON.stringify({ id: user.id, name: user.name, picture: user.picture }));
}

/** Signing out: forget who it was and their saved data. Their waiting entries stay, for them. */
export function forgetUser(kv: KV): void {
  const before = lastUser(kv);
  if (before) kv.removeItem(dataKey(before.id));
  kv.removeItem(USER_KEY);
}

export function savedData(kv: KV, userId: string): VroomData | null {
  try {
    const d = JSON.parse(kv.getItem(dataKey(userId)) ?? 'null') as VroomData | null;
    if (!d || !Array.isArray(d.cars) || !Array.isArray(d.stations)) return null;
    // Saved before cars had reminder intervals, or fill-ups a missed flag: the defaults.
    return { ...d, cars: d.cars.map((c) => ({ ...c, reminders: c.reminders ?? DEFAULT_REMINDERS, fillups: c.fillups.map((f) => ({ ...f, missedBefore: f.missedBefore ?? false })) })) };
  } catch {
    return null;
  }
}

export function saveData(kv: KV, userId: string, data: VroomData): void {
  try {
    kv.setItem(dataKey(userId), JSON.stringify(data));
  } catch {
    // Full: the app still works online; it just can't open offline with this.
  }
}
