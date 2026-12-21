/**
 * Play counts, for the page and the Worker alike. No React.
 *
 * A play is one go at a game: a level, a run, a match, a party game, a talk session.
 * Every game calls `trackPlay` (src/plays.ts) when a go starts. The Worker keeps a row per
 * play (worker/plays.ts), and the stats page (/stats, admins only) counts them by day,
 * week or month.
 *
 * Days are the family's days, in Utah: a play at 11pm Mountain time is that day's, not
 * the next one's in UTC. Weeks start on Sunday.
 */
import type { GameId } from './games';

export const PLAYS_TIME_ZONE = 'America/Denver';

/** How many plays of one game one person can add in a day: more than anyone plays (quick arcade runs included), so it only stops a stuck page or a script running the counts up. */
export const MAX_PLAYS_A_DAY = 300;

/** How long plays are kept: a little over a year, so a month can be compared with the same month last year. */
export const KEEP_DAYS = 400;

export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];

export function isPeriod(p: unknown): p is Period {
  return typeof p === 'string' && (PERIODS as readonly string[]).includes(p);
}

/** What the page sends: which game, and (signed out) this phone's random id. */
export interface PlayBody {
  game: GameId;
  device?: string;
}

/** A phone's id: random, made on the phone, and nothing else about it. */
export function isDevice(d: unknown): d is string {
  return typeof d === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(d);
}

/** The counts for one game, or for every game together. */
export interface PlayCounts {
  /** Every play. */
  plays: number;
  /** Plays by someone signed in. */
  registeredPlays: number;
  /** Different people: each signed-in person once, and each signed-out phone once. */
  users: number;
  /** Different signed-in people. */
  registeredUsers: number;
}

export const NO_PLAYS: PlayCounts = { plays: 0, registeredPlays: 0, users: 0, registeredUsers: 0 };

/** What GET /api/plays/stats answers. */
export interface PlayStats {
  period: Period;
  /** First and last day of the period, as 2026-12-14. */
  from: string;
  to: string;
  /** Every game together: someone who played three games is one user here, not three. */
  all: PlayCounts;
  /** Only games with at least one play in the period. */
  games: ({ game: GameId } & PlayCounts)[];
}

/** The day a moment falls on in Utah, as 2026-12-20. */
export function playDay(now: Date): string {
  // en-CA writes dates as 2026-12-20.
  return new Intl.DateTimeFormat('en-CA', { timeZone: PLAYS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);

/** A day plus some days, as 2026-12-20. */
export function addDays(day: string, n: number): string {
  const d = toDate(day);
  d.setUTCDate(d.getUTCDate() + n);
  return toDay(d);
}

/** The first and last day of the day, week (Sunday to Saturday) or month that `day` is in. */
export function periodRange(period: Period, day: string): { from: string; to: string } {
  if (period === 'day') return { from: day, to: day };
  if (period === 'week') {
    const from = addDays(day, -toDate(day).getUTCDay());
    return { from, to: addDays(from, 6) };
  }
  const d = toDate(day);
  const from = toDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)));
  const to = toDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
  return { from, to };
}

/** A day in the period before (-1) or after (+1) the one `day` is in: its first day. */
export function shiftPeriod(period: Period, day: string, by: -1 | 1): string {
  const { from, to } = periodRange(period, day);
  return periodRange(period, by < 0 ? addDays(from, -1) : addDays(to, 1)).from;
}

/** What the page calls a period: "Sun, Dec 20, 2026", "Dec 14 – 20, 2026", "December 2026". */
export function periodLabel(period: Period, day: string): string {
  const { from, to } = periodRange(period, day);
  const f = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(toDate(d));
  if (period === 'day') return f(from, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  if (period === 'month') return f(from, { month: 'long', year: 'numeric' });
  const monthDay = (d: string) => f(d, { month: 'short', day: 'numeric' });
  const year = (d: string) => d.slice(0, 4);
  if (year(from) !== year(to)) return `${monthDay(from)}, ${year(from)} – ${monthDay(to)}, ${year(to)}`;
  const end = from.slice(0, 7) === to.slice(0, 7) ? String(Number(to.slice(8))) : monthDay(to);
  return `${monthDay(from)} – ${end}, ${year(to)}`;
}
