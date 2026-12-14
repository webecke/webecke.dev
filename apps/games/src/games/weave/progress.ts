/**
 * How far you've got in Spellweave, kept on this phone or computer: the stars and best
 * score for each level you've won. Winning a level opens the next one on the map.
 */
import { LEVEL_COUNT } from '../../../shared/weave-levels';

const KEY = 'games:weave:levels:v1';

export interface Progress {
  /** Stars on each level, from level 1 (0: not won yet). */
  stars: number[];
  /** Best score on each level, from level 1. */
  best: number[];
}

export const emptyProgress = (): Progress => ({ stars: [], best: [] });

const count = (x: unknown, most: number): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? Math.min(most, x) : 0);

/** What's kept, checked: anything odd in it reads as not played. */
export function parseProgress(text: string | null): Progress {
  try {
    const raw = JSON.parse(text ?? '') as { stars?: unknown; best?: unknown };
    const list = (x: unknown, most: number) => (Array.isArray(x) ? x.slice(0, LEVEL_COUNT).map((v) => count(v, most)) : []);
    return { stars: list(raw.stars, 3), best: list(raw.best, Number.MAX_SAFE_INTEGER) };
  } catch {
    return emptyProgress();
  }
}

export function loadProgress(): Progress {
  try {
    return parseProgress(localStorage.getItem(KEY));
  } catch {
    return emptyProgress();
  }
}

function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // It just won't remember.
  }
}

export const starsOn = (p: Progress, n: number) => p.stars[n - 1] ?? 0;
export const bestOn = (p: Progress, n: number) => p.best[n - 1] ?? 0;

/** Whether a level is open: the first always is, and each one after a level you've won. */
export const isOpen = (p: Progress, n: number) => n >= 1 && n <= LEVEL_COUNT && (n === 1 || starsOn(p, n - 1) > 0);

/** The level to play next: the first one not won yet (the last level once all are). */
export function nextLevel(p: Progress): number {
  for (let n = 1; n <= LEVEL_COUNT; n++) if (!starsOn(p, n)) return n;
  return LEVEL_COUNT;
}

export const totalStars = (p: Progress) => p.stars.reduce((a, b) => a + b, 0);

export interface Result {
  progress: Progress;
  /** Won for the first time, so the next level just opened. */
  first: boolean;
  newBest: boolean;
}

/** A level won with `stars` and `score`: keeps the most stars and the best score. */
export function withWin(p: Progress, n: number, stars: number, score: number): Result {
  const next = { stars: [...p.stars], best: [...p.best] };
  for (let i = next.stars.length; i < n; i++) next.stars[i] = 0;
  for (let i = next.best.length; i < n; i++) next.best[i] = 0;
  const first = !starsOn(p, n);
  const newBest = score > bestOn(p, n);
  next.stars[n - 1] = Math.max(starsOn(p, n), stars);
  next.best[n - 1] = Math.max(bestOn(p, n), score);
  return { progress: next, first, newBest };
}

/** Keeps a win on this device. */
export function recordWin(n: number, stars: number, score: number): Result {
  const result = withWin(loadProgress(), n, stars, score);
  saveProgress(result.progress);
  return result;
}

const JUST_KEY = 'games:weave:just-opened';

/** The level a win just opened, once (the map makes a fuss of it). */
export function markJustOpened(n: number) {
  try {
    sessionStorage.setItem(JUST_KEY, String(n));
  } catch {
    // No fuss, then.
  }
}

export function takeJustOpened(): number | null {
  try {
    const n = Number(sessionStorage.getItem(JUST_KEY));
    sessionStorage.removeItem(JUST_KEY);
    return Number.isInteger(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}
