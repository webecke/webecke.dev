/**
 * Gem Nook's account save (shared/saves.ts): how many levels you have finished, in
 * order. Finishing a level opens the next one.
 */
import { LEVEL_COUNT } from './gemnook-levels';
import { whole, type SaveSpec } from './saves';

export interface Progress {
  /** Levels finished, from 1. 0 means none yet. */
  done: number;
}

export const emptyProgress = (): Progress => ({ done: 0 });

export function cleanProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return emptyProgress();
  return { done: whole((raw as { done?: unknown }).done, LEVEL_COUNT) };
}

export const mergeProgress = (a: Progress, b: Progress): Progress => ({ done: Math.max(a.done, b.done) });

export const GEMNOOK_SAVE: SaveSpec<Progress> = { parse: cleanProgress, merge: mergeProgress };
