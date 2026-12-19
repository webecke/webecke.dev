/**
 * How far you've got in Spellweave (`games:weave:levels:v1`): the stars and best score
 * for each level you've won (shared/weave-save.ts). Winning a level opens the next one on
 * the map. It's an account save (src/saves.ts): on the phone for each person, and in
 * their account once they're signed in.
 */
import { LEVEL_COUNT } from '../../../shared/weave-levels';
import { WEAVE_SAVE, emptyProgress, type Progress } from '../../../shared/weave-save';
import { localSave } from '../../saves';

export { emptyProgress, type Progress } from '../../../shared/weave-save';

const save = localSave('weave', WEAVE_SAVE);

/** What's kept, as text, checked: anything odd in it reads as not played. */
export function parseProgress(text: string | null): Progress {
  try {
    return WEAVE_SAVE.parse(JSON.parse(text ?? ''));
  } catch {
    return emptyProgress();
  }
}

export const loadProgress = (): Progress => save.load();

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

/** Keeps a win: on this phone, and in your account once you're signed in. */
export function recordWin(n: number, stars: number, score: number): Result {
  const result = withWin(loadProgress(), n, stars, score);
  return { ...result, progress: save.store(result.progress) };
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
