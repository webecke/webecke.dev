/**
 * What every game's leaderboards ("leader birds" in the bird games, Waddles and Birdle) share, on the page and in the Worker: the
 * day a daily board belongs to, how long a day stays open, when a run was played, how a
 * board comes back from the server, and which rows the page shows. No React.
 *
 * Each game keeps its own rules for what counts and how a board is ranked:
 * shared/waddle-board.ts, shared/birdle-board.ts and shared/arcade.ts.
 */

/** How many people a board shows. */
export const BOARD_SIZE = 10;
/** A day: anything longer isn't a real time. */
export const MAX_SECONDS = 24 * 60 * 60;
/** How far back a phone's clock is believed: a run that waited longer to arrive is dated when it arrives. */
export const PLAYED_AT_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
/** How far ahead a phone's clock may be. */
const PLAYED_AT_AHEAD_MS = 5 * 60_000;

/** Today on this phone, as 2026-12-13. */
export function today(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A real date written as 2026-12-13. */
export function isDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** The day in a daily board's name, "daily:2026-12-13", or null if it isn't one. */
export function dailyBoardDay(name: unknown): string | null {
  if (typeof name !== 'string' || !name.startsWith('daily:')) return null;
  const day = name.slice(6);
  return isDay(day) ? day : null;
}

/**
 * Whether a day's board still takes results: phones name the day by their own clock, so
 * it's open from the day before to the day after, in UTC.
 */
export function dailyIsOpen(day: string, now = new Date()): boolean {
  const at = Date.parse(`${day}T00:00:00Z`);
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.abs(at - midnight) <= 24 * 60 * 60 * 1000;
}

/**
 * When a run was played, for the database: the phone's clock (ms since 1970) if it's
 * believable, else now. One from too long ago, or from the future, is dated now; one a
 * few minutes ahead is taken as now.
 */
export function playedAtFrom(played: number | undefined, now: Date): string {
  const t = now.getTime();
  if (played === undefined || played > t + PLAYED_AT_AHEAD_MS || played < t - PLAYED_AT_WINDOW_MS) return now.toISOString();
  return new Date(Math.min(played, t)).toISOString();
}

/** A person on a board: who, and their place. Each game adds what it shows. */
export interface RankedEntry {
  userId: string;
  rank: number;
}

/** A board as the server sends it: the top, and you, if you're on it (even below the top). */
export interface Leaderboard<E extends RankedEntry> {
  board: string;
  entries: E[];
  me: E | null;
}

/**
 * The rows a page shows: the top (`limit` of them, or all the server sent), then you, if
 * you're not among them. `top` is how many are the top, so the page can mark the gap.
 */
export function boardRows<E extends RankedEntry>(board: Leaderboard<E>, limit?: number): { rows: E[]; top: number } {
  const top = board.entries.slice(0, limit ?? board.entries.length);
  const me = board.me;
  const rows = me && !top.some((e) => e.userId === me.userId) ? [...top, me] : top;
  return { rows, top: top.length };
}

/** 75 → "1:15"; an hour or more → "1:02:03". */
export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
