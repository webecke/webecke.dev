/**
 * Birdle's leader birds: what the page sends and gets back.
 *
 * Boards: "daily:<yyyy-mm-dd>" (that day's word: winners first, by fewest tries, then
 * fastest, then whoever finished first) and "wins" (every day's word: most wins, then
 * fewest tries on average). Only each person's first finished result for a day counts,
 * and only while that day is open (the day before to the day after, as for Waddles).
 */

export interface BirdleReport {
  /** The day's word that was played, as 2026-12-13. */
  day: string;
  /** Every guess, in order: the server checks them and works out the result. */
  guesses: string[];
  /** From the first letter typed to the last guess. Left out when the phone didn't time it. */
  seconds?: number;
  /** When it finished, by the phone's clock (ms since 1970). */
  playedAt?: number;
}

export interface BirdleResult {
  /** Whether it went on the day's board. */
  counted: boolean;
  /** Why not: the day isn't open any more, or you'd sent a result for it before. */
  reason?: 'closed' | 'repeat';
  /** Your place on the day's board. */
  rank?: number;
}

export interface BirdleEntry {
  userId: string;
  rank: number;
  /** Daily board: whether they got it, in how many tries, and how long it took. */
  won?: boolean;
  tries?: number;
  seconds?: number;
  /** Wins board: days won, days played, and the average tries of the wins. */
  wins?: number;
  played?: number;
  average?: number;
}

export interface BirdleBoard {
  board: string;
  entries: BirdleEntry[];
  /** You, if you're on this board (even below the top). */
  me: BirdleEntry | null;
}

/** "wins" or "daily:2026-12-13" (a real date), or null. */
export function parseBirdleBoard(name: unknown): { kind: 'wins' } | { kind: 'daily'; day: string } | null {
  if (name === 'wins') return { kind: 'wins' };
  if (typeof name !== 'string') return null;
  const m = name.match(/^daily:(\d{4}-\d{2}-\d{2})$/);
  return m && isDay(m[1]!) ? { kind: 'daily', day: m[1]! } : null;
}

/** A real date written as 2026-12-13. */
export function isDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
