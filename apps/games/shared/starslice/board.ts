/**
 * Star Slice's leaderboard, for the page and the Worker: how many levels each person has
 * finished, a tie to whoever got there first. No React.
 */
import type { Leaderboard, RankedEntry } from '../boards';
import { MAX_LEVEL } from './levels';

/** The one board: furthest level finished. */
export const STARSLICE_BOARD = 'levels';

export interface StarsliceEntry extends RankedEntry {
  /** Levels finished, 1 and up. */
  done: number;
}

export type StarsliceBoard = Leaderboard<StarsliceEntry>;

/** What the server says back about your progress: the account's levels finished. */
export interface StarsliceProgress {
  done: number;
}

/** A count of levels finished, 0 to MAX_LEVEL. */
export function isLevelsDone(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_LEVEL;
}
