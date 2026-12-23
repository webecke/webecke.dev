/**
 * Maki Loop's leaderboards, for the page and the Worker. No React.
 *
 * - "levels": the farthest level each person has reached, a tie to whoever got there first.
 * - "level:12" and "daily:2026-12-15": the fastest clear of that round, each person's best,
 *   a tie to whoever set it first. A clear is sent as its taps, and the Worker replays them
 *   (shared/maki.ts) to check it was cleared and to time it, so a time can't be made up.
 */
import type { Leaderboard, RankedEntry } from './boards';
import type { Tap } from './maki';

/** The farthest-level board. */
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

/** A person on a round's board: their fastest clear, in ms of round time (its ticks). */
export interface MakiTimeEntry extends RankedEntry {
  ms: number;
}

export type MakiTimeBoard = Leaderboard<MakiTimeEntry>;

/** A cleared round, as the page sends it: its name and every tap. */
export interface MakiClear {
  round: string;
  taps: Tap[];
}

/** What the server says back: this clear's time, and your best on the round. */
export interface MakiClearResult {
  ms: number;
  best: number;
}

/** No round's taps go past an hour of belt (at TICK_MS a tick): longer isn't a real clear. */
export const MAX_TICKS = 24_000;
/** More taps than any clear needs. */
export const MAX_TAPS = 2_000;

/**
 * A round's taps as the page keeps them: [tick, box] pairs of whole numbers, in the order
 * they were played (ticks never go back), no more than MAX_TAPS, none past MAX_TICKS.
 * Which boxes there are is the level's to say: tapping one that isn't there does nothing.
 */
export function isTaps(v: unknown): v is Tap[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_TAPS) return false;
  let last = 0;
  for (const t of v) {
    if (!Array.isArray(t) || t.length !== 2) return false;
    const [tick, box] = t as unknown[];
    if (!Number.isInteger(tick) || (tick as number) < last || (tick as number) > MAX_TICKS) return false;
    if (!Number.isInteger(box) || (box as number) < 0 || (box as number) > 31) return false;
    last = tick as number;
  }
  return true;
}
