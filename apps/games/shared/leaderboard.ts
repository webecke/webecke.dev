/**
 * Floes' leaderboards: what the page sends and gets back, and the checks both sides use.
 *
 * Boards: "furthest" (highest level solved), "level:<n>" and "daily:<yyyy-mm-dd>"
 * (fastest times). Only 3-lives rounds without a hint go on the time boards; every solve
 * of a level counts toward "furthest". Times come from the phone's clock.
 */

export const MAX_LEVEL = 99_999;
/** A day: anything longer isn't a real solve time. */
export const MAX_SECONDS = 24 * 60 * 60;
/** How many people a board shows. */
export const BOARD_SIZE = 10;

export type Round = { kind: 'level'; level: number } | { kind: 'daily'; day: string };

/** "level:12" or "daily:2026-12-13", or null if it's neither. */
export function parseRound(key: unknown): Round | null {
  if (typeof key !== 'string') return null;
  const level = key.match(/^level:([1-9]\d{0,4})$/);
  if (level) return { kind: 'level', level: Number(level[1]) };
  const daily = key.match(/^daily:(\d{4})-(\d{2})-(\d{2})$/);
  if (daily) {
    const [y, m, d] = daily.slice(1).map(Number) as [number, number, number];
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d) return { kind: 'daily', day: key.slice(6) };
  }
  return null;
}

/**
 * Whether a daily puzzle can still take times: phones name the day by their own clock,
 * so it's open from the day before to the day after, in UTC.
 */
export function dailyIsOpen(day: string, now = new Date()): boolean {
  const at = Date.parse(`${day}T00:00:00Z`);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.abs(at - today) <= 24 * 60 * 60 * 1000;
}

/** A finished round, as the page reports it. */
export interface SolveReport {
  round: string;
  seconds: number;
  mode: 'lives' | 'relaxed';
  /** Lives left at the end (lives mode). */
  lives: number;
  hinted: boolean;
}

export interface SolveResult {
  /** Whether the time went on the board. */
  counted: boolean;
  /** Why not, when it didn't. */
  reason?: 'relaxed' | 'hinted' | 'closed';
  /** Your best time on this round and your place, if you're on its board. */
  best?: number;
  rank?: number;
  /** The highest level you've solved, everywhere. */
  solved: number;
}

export interface BoardEntry {
  userId: string;
  /** Seconds on a time board; a level on "furthest". */
  value: number;
  rank: number;
}

export interface Board {
  board: string;
  entries: BoardEntry[];
  /** You, if you're on this board (even below the top). */
  me: BoardEntry | null;
}

/** Whether a solve goes on the time board, and why not. */
export function countsForTime(report: Pick<SolveReport, 'mode' | 'hinted'>): { counted: boolean; reason?: 'relaxed' | 'hinted' } {
  if (report.mode !== 'lives') return { counted: false, reason: 'relaxed' };
  if (report.hinted) return { counted: false, reason: 'hinted' };
  return { counted: true };
}
