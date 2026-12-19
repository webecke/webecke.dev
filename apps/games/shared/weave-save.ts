/**
 * Spellweave's account save (shared/saves.ts): the stars and best score on each level,
 * from level 1. Winning a level opens the next one on the map.
 */
import { LEVEL_COUNT } from './weave-levels';
import { maxList, type SaveSpec } from './saves';

export interface Progress {
  /** Stars on each level, from level 1 (0: not won yet). */
  stars: number[];
  /** Best score on each level, from level 1. */
  best: number[];
}

export const emptyProgress = (): Progress => ({ stars: [], best: [] });

const count = (x: unknown, most: number): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? Math.min(most, x) : 0);
const list = (x: unknown, most: number) => (Array.isArray(x) ? x.slice(0, LEVEL_COUNT).map((v) => count(v, most)) : []);

/** What's kept, checked: anything odd in it reads as not played. */
export function cleanProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return emptyProgress();
  const v = raw as { stars?: unknown; best?: unknown };
  return { stars: list(v.stars, 3), best: list(v.best, Number.MAX_SAFE_INTEGER) };
}

/** The most stars and the best score on each level either has. */
export const mergeProgress = (a: Progress, b: Progress): Progress => ({ stars: maxList(a.stars, b.stars), best: maxList(a.best, b.best) });

export const WEAVE_SAVE: SaveSpec<Progress> = { parse: cleanProgress, merge: mergeProgress };
