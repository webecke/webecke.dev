/** Limits and checks used by both the page (to explain) and the Worker (to enforce). */
import type { FillUpInput, ServiceInput, ServiceKind, Station } from './types';

export const MAX_CAR_NAME = 40;
export const MAX_STATION_NAME = 60;
export const MAX_NOTES = 500;
export const MAX_CARS_PER_PERSON = 20;
export const MAX_PEOPLE_PER_CAR = 20;
export const MAX_ODOMETER = 2_000_000;
export const MAX_GALLONS = 200;
export const MAX_COST_CENTS = 10_000_000; // $100,000: a fill-up or a repair

/** The colors a car can be, with names for screen readers. A white car icon reads on each, in light and dark mode. */
export const CAR_COLORS = ['#c62828', '#d9480f', '#a16207', '#2e7d32', '#00838f', '#1565c0', '#6a1b9a', '#455a64', '#212121'] as const;
export const COLOR_NAMES: Record<(typeof CAR_COLORS)[number], string> = {
  '#c62828': 'Red',
  '#d9480f': 'Orange',
  '#a16207': 'Gold',
  '#2e7d32': 'Green',
  '#00838f': 'Teal',
  '#1565c0': 'Blue',
  '#6a1b9a': 'Purple',
  '#455a64': 'Gray',
  '#212121': 'Black',
};

export const SERVICE_KINDS: readonly ServiceKind[] = ['oil', 'tires', 'rotation', 'other'];
export const SERVICE_LABELS: Record<ServiceKind, string> = {
  oil: 'Oil change',
  tires: 'New tires',
  rotation: 'Tire rotation',
  other: 'Other maintenance',
};

/** Ids the phone makes with crypto.randomUUID(). */
export const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** A user id from the sign-in: opaque, but short and printable. */
const USER_ID_RE = /^[\w:.@+-]{1,128}$/;

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const text = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : null);

export const isId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);
export const isUserId = (v: unknown): v is string => typeof v === 'string' && USER_ID_RE.test(v);

export function checkCarName(v: unknown): Checked<string> {
  const name = text(v);
  if (!name) return bad('Give the car a name.');
  if (name.length > MAX_CAR_NAME) return bad(`Keep the name under ${MAX_CAR_NAME} characters.`);
  return { ok: true, value: name };
}

export function checkColor(v: unknown): Checked<string> {
  const color = typeof v === 'string' ? v.toLowerCase() : '';
  return (CAR_COLORS as readonly string[]).includes(color) ? { ok: true, value: color } : bad('Pick one of the colors.');
}

/** A time from the phone, as ISO UTC. Not before 1990, and not more than two days ahead (time zones, wrong clocks). */
export function checkTime(v: unknown, now = Date.now()): Checked<string> {
  if (typeof v !== 'string' || v.length > 40) return bad('Pick a date.');
  const t = Date.parse(v);
  if (!Number.isFinite(t)) return bad('Pick a date.');
  if (t < Date.UTC(1990, 0, 1) || t > now + 2 * 86_400_000) return bad("That date doesn't look right.");
  return { ok: true, value: new Date(t).toISOString() };
}

export function checkOdometer(v: unknown): Checked<number> {
  if (!isNum(v) || v < 0 || v > MAX_ODOMETER) return bad('Enter the odometer reading in miles.');
  return { ok: true, value: Math.round(v * 10) / 10 };
}

export function checkCost(v: unknown, what = 'cost'): Checked<number> {
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > MAX_COST_CENTS) return bad(`Enter the ${what} in dollars.`);
  return { ok: true, value: v as number };
}

export function checkStation(v: unknown): Checked<Station> {
  if (!isObj(v) || !isId(v.id)) return bad('That gas station is missing its id.');
  const name = text(v.name);
  if (!name) return bad('Name the gas station.');
  if (name.length > MAX_STATION_NAME) return bad(`Keep the station's name under ${MAX_STATION_NAME} characters.`);
  if (!isNum(v.lat) || !isNum(v.lng) || Math.abs(v.lat) > 90 || Math.abs(v.lng) > 180) return bad("The station's location doesn't look right.");
  // About a meter: plenty to find the same pumps again, and no more precise than that.
  const round = (n: number) => Math.round(n * 1e5) / 1e5;
  return { ok: true, value: { id: v.id, name, lat: round(v.lat), lng: round(v.lng) } };
}

export function checkFillUp(v: unknown, now = Date.now()): Checked<FillUpInput> {
  if (!isObj(v)) return bad('Send the fill-up as JSON.');
  if (!isId(v.carId)) return bad('Pick a car.');
  const at = checkTime(v.at, now);
  if (!at.ok) return at;
  const odometer = checkOdometer(v.odometer);
  if (!odometer.ok) return odometer;
  if (!isNum(v.gallons) || v.gallons <= 0 || v.gallons > MAX_GALLONS) return bad('Enter how many gallons you added.');
  const cost = checkCost(v.costCents, 'amount you paid');
  if (!cost.ok) return cost;
  let station: Station | null = null;
  if (v.station !== null && v.station !== undefined) {
    const s = checkStation(v.station);
    if (!s.ok) return s;
    station = s.value;
  }
  return { ok: true, value: { carId: v.carId, at: at.value, odometer: odometer.value, gallons: Math.round(v.gallons * 1000) / 1000, costCents: cost.value, station } };
}

export function checkService(v: unknown, now = Date.now()): Checked<ServiceInput> {
  if (!isObj(v)) return bad('Send the maintenance as JSON.');
  if (!isId(v.carId)) return bad('Pick a car.');
  if (!SERVICE_KINDS.includes(v.kind as ServiceKind)) return bad('Pick what was done.');
  const kind = v.kind as ServiceKind;
  const at = checkTime(v.at, now);
  if (!at.ok) return at;
  let odometer: number | null = null;
  if (v.odometer !== null && v.odometer !== undefined) {
    const o = checkOdometer(v.odometer);
    if (!o.ok) return o;
    odometer = o.value;
  }
  let costCents: number | null = null;
  if (v.costCents !== null && v.costCents !== undefined) {
    const c = checkCost(v.costCents);
    if (!c.ok) return c;
    costCents = c.value;
  }
  const notes = typeof v.notes === 'string' ? v.notes.trim() : '';
  if (notes.length > MAX_NOTES) return bad(`Keep the notes under ${MAX_NOTES} characters.`);
  if (kind === 'other' && !notes) return bad('Say what was done.');
  return { ok: true, value: { carId: v.carId, kind, at: at.value, odometer, costCents, notes } };
}

/** "12.34" or "$12.34" → 1234 cents; null if it isn't a money amount. */
export function parseDollars(s: string): number | null {
  const m = s.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$|^\.\d{1,2}$/.test(m)) return null;
  return Math.round(parseFloat(m) * 100);
}
