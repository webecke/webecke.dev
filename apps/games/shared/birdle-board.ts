/**
 * Birdle's leaderboards: what the page sends and gets back.
 *
 * Boards: "daily:<yyyy-mm-dd>" (that day's word: winners first, by fewest tries, then
 * fastest, then whoever finished first) and "wins" (every day's word: most wins, then
 * fewest tries on average). Only each person's first finished result for a day counts,
 * and only while that day is open (the day before to the day after, as for Waddles).
 * What every game's boards share is in shared/boards.ts.
 */

import { dailyBoardDay, type Leaderboard, type RankedEntry } from './boards';

export interface BirdleReport {
  /** The day's word that was played, as 2026-12-13. */
  day: string;
  /** Every guess, in order: the server checks them and works out the result. */
  guesses: string[];
  /** From the first letter typed to the last guess. Left out when the phone didn't time it. */
  seconds?: number;
  /** When it finished, by the phone's clock (ms since 1970). */
  playedAt?: number;
  /** Played with nobody signed in, and claimed by the person who signed in next. */
  claimed?: true;
}

export interface BirdleResult {
  /** Whether it went on the day's board. */
  counted: boolean;
  /**
   * Why not: the day isn't open any more, you'd sent a result for it before, or it was a
   * loss played signed out and claimed when you signed in (it would only set you back).
   */
  reason?: 'closed' | 'repeat' | 'claimed-loss';
  /** Your place on the day's board. */
  rank?: number;
}

export interface BirdleEntry extends RankedEntry {
  /** Daily board: whether they got it, in how many tries, and how long it took. */
  won?: boolean;
  tries?: number;
  seconds?: number;
  /** Wins board: days won, days played, and the average tries of the wins. */
  wins?: number;
  played?: number;
  average?: number;
}

export type BirdleBoard = Leaderboard<BirdleEntry>;

/** "wins" or "daily:2026-12-13" (a real date), or null. */
export function parseBirdleBoard(name: unknown): { kind: 'wins' } | { kind: 'daily'; day: string } | null {
  if (name === 'wins') return { kind: 'wins' };
  const day = dailyBoardDay(name);
  return day ? { kind: 'daily', day } : null;
}
