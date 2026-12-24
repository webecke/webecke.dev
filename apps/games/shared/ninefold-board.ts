/**
 * Ninefold's leaderboards: what the page sends and gets back, and the checks both sides
 * use. They're laid out like Waddles' (shared/waddle-board.ts).
 *
 * Boards: "furthest" (highest level finished), "level:<n>" and "daily:<yyyy-mm-dd>"
 * (fastest times). Every finish of a round is an **attempt** (a "try" on the page),
 * numbered in the order they were played. One without a hint gets a time (mistakes cost
 * only the seconds they took); a hinted one gets none but still counts as an attempt.
 * A day's puzzle takes attempts only while its
 * day is open. Every finish of a level counts toward "furthest". Times come from the
 * phone's clock.
 *
 * A time board ranks each person's first attempt (`?attempt=first`, the default), or
 * (`?attempt=best`) their first attempt and, when a later one was faster, their best one
 * too, as a second row. What every game's boards share is in shared/boards.ts.
 */
import { dailyBoardDay, type Leaderboard, type RankedEntry } from './boards';
import { isLevelNumber } from './ninefold';

export type Round = { kind: 'level'; level: number } | { kind: 'daily'; day: string };

/** "level:12" or "daily:2026-12-24" (a level or a day, which have boards), or null if it's neither. */
export function parseRound(key: unknown): Round | null {
  if (typeof key !== 'string') return null;
  const level = key.match(/^level:([1-9]\d{0,5})$/);
  if (level) return isLevelNumber(Number(level[1])) ? { kind: 'level', level: Number(level[1]) } : null;
  const day = dailyBoardDay(key);
  return day ? { kind: 'daily', day } : null;
}

/** More hints than this in one round isn't a real count. */
export const MAX_HINTS = 9_999;
/** Nor more mistakes than this. */
export const MAX_MISTAKES_COUNTED = 9_999;

/** A finished round, as the page reports it. */
export interface SolveReport {
  round: string;
  seconds: number;
  hints: number;
  /** Wrong numbers put in. */
  mistakes: number;
  /** When it was finished, by the phone's clock (ms since 1970). */
  playedAt: number;
  /**
   * Played with nobody signed in, and claimed by the person who signed in next. The
   * server keeps it only if it can't set them back: never as an earlier try than ones
   * they already have.
   */
  claimed?: true;
}

export interface SolveResult {
  /** Whether this finish got a time on the boards. */
  counted: boolean;
  /** Why not, when it didn't. `earlier`: claimed from a guest's play, but played before a try you already had. */
  reason?: 'hinted' | 'closed' | 'earlier';
  /** Which attempt at this round this was (1 for the first), when it was kept. */
  attempt?: number;
  /** Your best time on this round, which attempt set it, and your place on the best-attempt board, if you're on it. */
  best?: number;
  bestAttempt?: number;
  rank?: number;
  /** For a timed first attempt: your place on the first-attempt board. */
  firstRank?: number;
}

export interface BoardEntry extends RankedEntry {
  /** Seconds on a time board; on "furthest", the highest level they've finished. */
  value: number;
  /** On a time board: which attempt set this time (1 for the first). */
  attempt?: number;
  /** On "furthest": hints taken and mistakes made on their first finish of that level. */
  hints?: number;
  mistakes?: number;
}

/** Which attempt a time board ranks: each person's first, or their best. */
export type Attempts = 'first' | 'best';

export type Board = Leaderboard<BoardEntry>;
