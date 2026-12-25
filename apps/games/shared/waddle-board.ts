/**
 * Waddles' leaderboards: what the page sends and gets back, and the checks both sides use.
 *
 * Boards: "furthest" (highest level solved), "level:<n>" and "daily:<yyyy-mm-dd>"
 * (fastest times). Every solve of a round is an **attempt**, numbered in the order they
 * were played, with super penguin or without. A solve gets a time if it was in 3-lives
 * mode without a hint, however many lives were lost; a Relaxed or hinted one gets none
 * but still counts as an attempt. A daily puzzle takes attempts only while its day is
 * open. Every solve of a level counts toward "furthest". Times come from the phone's clock.
 *
 * A time board ranks each person's first attempt (`?attempt=first`, the default), or
 * (`?attempt=best`) their first attempt and, when a later one was faster, their best one
 * too, as a second row. It shows every run or only "organic" ones, without super penguin
 * (`?without=super`). On the organic first-attempt board, someone whose first
 * attempt used super penguin isn't on it. On the page these are the "leader birds". What
 * every game's boards share (the day, the clock, how a board comes back) is in
 * shared/boards.ts.
 */

import { dailyBoardDay, type Leaderboard, type RankedEntry } from './boards';

export const MAX_LEVEL = 99_999;

export type Round = { kind: 'level'; level: number } | { kind: 'daily'; day: string };

/** "level:12" or "daily:2026-12-13", or null if it's neither. */
export function parseRound(key: unknown): Round | null {
  if (typeof key !== 'string') return null;
  const level = key.match(/^level:([1-9]\d{0,4})$/);
  if (level) return { kind: 'level', level: Number(level[1]) };
  const day = dailyBoardDay(key);
  return day ? { kind: 'daily', day } : null;
}

/** A finished round, as the page reports it. */
export interface SolveReport {
  round: string;
  seconds: number;
  mode: 'lives' | 'relaxed';
  /** Lives left at the end (lives mode). */
  lives: number;
  hinted: boolean;
  /** Played with super penguin (it marks what each penguin rules out). Pages from before it existed leave it out. */
  superPenguin?: boolean;
  /** When it was solved, by the phone's clock (ms since 1970). Pages from before it existed leave it out. */
  playedAt?: number;
  /**
   * The last wipe the page knew of when it was played (shared/waddle-save.ts). A solve of a
   * level wiped since, or from a page from before the wipe, is turned away.
   */
  wipe?: string;
  /**
   * Played with nobody signed in, and claimed by the person who signed in next. The
   * server keeps it only if it can't set them back: never as an earlier try than ones
   * they already have.
   */
  claimed?: true;
}

export interface SolveResult {
  /** Whether this solve got a time on the boards. */
  counted: boolean;
  /** Why not, when it didn't. */
  /** `earlier`: claimed from a guest's play, but played before a try you already had. */
  reason?: 'relaxed' | 'hinted' | 'closed' | 'earlier';
  /** Which attempt at this round this was (1 for the first), unless the day was closed. */
  attempt?: number;
  /** Your best time on this round, which attempt set it, and your place on the best-attempt board (every run), if you're on it. */
  best?: number;
  bestAttempt?: number;
  rank?: number;
  /** For a timed organic solve: your place on the organic best-attempt board. */
  rankWithout?: number;
  /** For a timed first attempt: your place on the first-attempt board (every run). */
  firstRank?: number;
  /** The highest level you've solved, everywhere. */
  solved: number;
}

export interface BoardEntry extends RankedEntry {
  /** Seconds on a time board; on "furthest", the highest level they've solved. */
  value: number;
  /** On a time board: this time was set with super penguin. */
  superPenguin?: boolean;
  /**
   * Lives left: on a time board, when that time was set; on "furthest", on the solve that
   * reached that level. Missing for Relaxed solves and ones from before lives were kept.
   */
  lives?: number;
  /** On a time board: which attempt set this time (1 for the first). */
  attempt?: number;
}

/** Which attempt a time board ranks: each person's first, or their best. */
export type Attempts = 'first' | 'best';

export interface Board extends Leaderboard<BoardEntry> {
  /** Only runs without super penguin (time boards). */
  withoutSuper?: boolean;
  /** Each person's best attempt as well as their first (time boards). */
  best?: boolean;
}

/** Whether a solve gets a time on the boards, and why not. */
export function countsForTime(report: Pick<SolveReport, 'mode' | 'hinted'>): { counted: boolean; reason?: 'relaxed' | 'hinted' } {
  if (report.mode !== 'lives') return { counted: false, reason: 'relaxed' };
  if (report.hinted) return { counted: false, reason: 'hinted' };
  return { counted: true };
}
