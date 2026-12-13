/**
 * When oil changes, tire rotations and new tires are due, worked out from the last one
 * logged and the car's intervals: by miles, by time, whichever comes first.
 *
 * Defaults are common guidance for a modern car on synthetic oil (each car can change
 * them, and its owner's manual is the authority):
 * - oil: 7,500 miles or 12 months
 * - tire rotation: 6,000 miles or 6 months (new tires start this count over too)
 * - new tires: 50,000 miles or 6 years
 *
 * "Soon" is within 15% of the interval, but no earlier than 1,000 miles or 30 days ahead.
 */
import { lastOdometer } from './stats';
import type { Car, Service } from './types';

export type ReminderKind = 'oil' | 'rotation' | 'tires';
export const REMINDER_KINDS: readonly ReminderKind[] = ['oil', 'rotation', 'tires'];

export interface Interval {
  /** Due after this many miles; null to not count miles. */
  everyMiles: number | null;
  /** Due after this many months; null to not count time. */
  everyMonths: number | null;
}
export type Reminders = Record<ReminderKind, Interval>;

export const DEFAULT_REMINDERS: Reminders = {
  oil: { everyMiles: 7500, everyMonths: 12 },
  rotation: { everyMiles: 6000, everyMonths: 6 },
  tires: { everyMiles: 50_000, everyMonths: 72 },
};

export const REMINDER_LABELS: Record<ReminderKind, string> = { oil: 'Oil change', rotation: 'Tire rotation', tires: 'New tires' };

export const MAX_EVERY_MILES = 500_000;
export const MAX_EVERY_MONTHS = 240;

const SOON_SHARE = 0.15;
const SOON_MAX_MILES = 1000;
const SOON_MAX_DAYS = 30;
const DAY = 86_400_000;

export type ReminderState = 'off' | 'unknown' | 'ok' | 'soon' | 'overdue';

export interface ReminderStatus {
  kind: ReminderKind;
  state: ReminderState;
  /** The maintenance that started the count, if any. */
  last: Service | null;
  /** Odometer reading when it's due, and miles from the latest reading (negative: past). */
  dueOdometer: number | null;
  milesLeft: number | null;
  /** When it's due (ISO), and days from now (negative: past). */
  dueAt: string | null;
  daysLeft: number | null;
  /** True when miles are on but the last one has no odometer reading, so only time counts. */
  missingOdometer: boolean;
}

/** The kinds of maintenance that start each count over. */
const RESETS: Record<ReminderKind, Service['kind'][]> = { oil: ['oil'], rotation: ['rotation', 'tires'], tires: ['tires'] };

/** Same day of the month, `months` later (the 31st becomes the last day of a shorter month). */
export function addMonths(iso: string, months: number): string {
  const d = new Date(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString();
}

export function reminderStatus(car: Pick<Car, 'fillups' | 'services' | 'reminders'>, kind: ReminderKind, now = Date.now()): ReminderStatus {
  const interval = car.reminders[kind];
  const base: ReminderStatus = { kind, state: 'off', last: null, dueOdometer: null, milesLeft: null, dueAt: null, daysLeft: null, missingOdometer: false };
  if (interval.everyMiles === null && interval.everyMonths === null) return base;

  const last = car.services.filter((s) => RESETS[kind].includes(s.kind)).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
  if (!last) return { ...base, state: 'unknown' };
  const out: ReminderStatus = { ...base, state: 'ok', last };
  const states: ReminderState[] = [];

  if (interval.everyMiles !== null) {
    const odo = lastOdometer(car);
    if (last.odometer === null || odo === null) out.missingOdometer = true;
    else {
      out.dueOdometer = last.odometer + interval.everyMiles;
      out.milesLeft = out.dueOdometer - odo;
      const soon = Math.min(interval.everyMiles * SOON_SHARE, SOON_MAX_MILES);
      states.push(out.milesLeft <= 0 ? 'overdue' : out.milesLeft <= soon ? 'soon' : 'ok');
    }
  }

  if (interval.everyMonths !== null) {
    out.dueAt = addMonths(last.at, interval.everyMonths);
    out.daysLeft = Math.ceil((Date.parse(out.dueAt) - now) / DAY);
    const soon = Math.min(interval.everyMonths * 30.44 * SOON_SHARE, SOON_MAX_DAYS);
    states.push(out.daysLeft <= 0 ? 'overdue' : out.daysLeft <= soon ? 'soon' : 'ok');
  }

  // Miles only, and the last one has no odometer reading: nothing to count from.
  if (!states.length) return { ...out, state: 'unknown' };
  out.state = states.includes('overdue') ? 'overdue' : states.includes('soon') ? 'soon' : 'ok';
  return out;
}

const RANK: Record<ReminderState, number> = { overdue: 0, soon: 1, unknown: 2, ok: 3, off: 4 };

/** Every reminder for a car, the most urgent first. */
export function reminderStatuses(car: Pick<Car, 'fillups' | 'services' | 'reminders'>, now = Date.now()): ReminderStatus[] {
  return REMINDER_KINDS.map((k) => reminderStatus(car, k, now)).sort((a, b) => RANK[a.state] - RANK[b.state]);
}

/** Only the ones to warn about: due soon or overdue. */
export const warnings = (car: Pick<Car, 'fillups' | 'services' | 'reminders'>, now = Date.now()) => reminderStatuses(car, now).filter((s) => s.state === 'soon' || s.state === 'overdue');

/** Checks a car's intervals from the page. Each number is a whole number in range, or null. */
export function checkReminders(v: unknown): { ok: true; value: Reminders } | { ok: false; error: string } {
  if (typeof v !== 'object' || v === null) return { ok: false, error: 'Send the reminders as JSON.' };
  const out = {} as Reminders;
  for (const kind of REMINDER_KINDS) {
    const r = (v as Record<string, unknown>)[kind] as Partial<Record<keyof Interval, unknown>> | undefined;
    if (typeof r !== 'object' || r === null) return { ok: false, error: `Missing the ${REMINDER_LABELS[kind].toLowerCase()} reminder.` };
    const num = (x: unknown, max: number) => (x === null ? null : Number.isInteger(x) && (x as number) >= 1 && (x as number) <= max ? (x as number) : undefined);
    const everyMiles = num(r.everyMiles, MAX_EVERY_MILES);
    const everyMonths = num(r.everyMonths, MAX_EVERY_MONTHS);
    if (everyMiles === undefined) return { ok: false, error: `${REMINDER_LABELS[kind]}: miles must be a whole number up to ${MAX_EVERY_MILES.toLocaleString('en-US')}, or blank.` };
    if (everyMonths === undefined) return { ok: false, error: `${REMINDER_LABELS[kind]}: months must be a whole number up to ${MAX_EVERY_MONTHS}, or blank.` };
    out[kind] = { everyMiles, everyMonths };
  }
  return { ok: true, value: out };
}
