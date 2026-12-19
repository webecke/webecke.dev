/**
 * Maki Loop's leaderboard, for the page and the Worker: the farthest level each person has
 * reached, a tie to whoever got there first. No React.
 */
import type { Leaderboard, RankedEntry } from './boards';

/** The one board: farthest level reached. */
export const MAKI_BOARD = 'levels';

/**
 * The farthest level a link can open is 99999 (/maki/<n>), so clearing it reaches 100000.
 * Anything higher isn't a real level.
 */
export const MAX_LEVEL_REACHED = 100000;

export interface MakiEntry extends RankedEntry {
  /** The farthest level reached, 2 or more. */
  reached: number;
}

export type MakiBoard = Leaderboard<MakiEntry>;

/** What the server says back about your progress: the account's farthest level reached (1 if none yet). */
export interface MakiProgress {
  reached: number;
}

/** A farthest level reached, as the phone keeps it: a whole number from 1 (nothing cleared) to MAX_LEVEL_REACHED. */
export function isLevelReached(v: unknown): v is number {
  return Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_LEVEL_REACHED;
}
