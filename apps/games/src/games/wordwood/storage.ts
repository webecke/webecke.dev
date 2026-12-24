/**
 * What Wordwood keeps:
 * - how far you've got and your best on each level and day (`games:wordwood:v1`), an
 *   account save (src/saves.ts, shared/wordwood-save.ts): on the phone for each person,
 *   and in their account once they're signed in;
 * - the round you're partway through (the words found, hints, the clock), in
 *   sessionStorage, so it's gone once the browser closes;
 * - whether sound is on, on this phone.
 */
import { isLevelNumber } from '../../../shared/wordwood';
import { WORDWOOD_SAVE, withFinish, type Progress } from '../../../shared/wordwood-save';
import { localSave } from '../../saves';

export { emptyProgress, type Progress, type Best } from '../../../shared/wordwood-save';

const save = localSave('wordwood', WORDWOOD_SAVE);

export const loadProgress = (): Progress => save.load();

/** The next level to play: the first not finished. There is no last level. */
export const nextLevel = (p: Progress) => p.done + 1;

export const isOpen = (p: Progress, n: number) => isLevelNumber(n) && n <= p.done + 1;

/** How many levels the list shows at least, and how many locked ones it always shows ahead. */
export const LEVELS_SHOWN = 20;
export const LEVELS_AHEAD = 10;
export const levelsListed = (next: number) => Math.max(LEVELS_SHOWN, next + LEVELS_AHEAD - 1);

/** Keeps a finished round: the level counts as done, and the best only improves. */
export function recordFinish(key: string, ms: number, stars: number): Progress {
  return save.store(withFinish(loadProgress(), key, ms, stars));
}

// ── The round in progress ──────────────────────────────────────────────────────────────

export interface Round {
  /** Words found, in the order they were found. */
  found: string[];
  /** Hints taken this round. */
  hints: number;
  /** Time on the clock so far. */
  ms: number;
}

const ROUND = 'games:wordwood:v1:round:';

export function loadRound(key: string): Round | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(ROUND + key) ?? 'null') as Partial<Round> | null;
    if (!raw || !Array.isArray(raw.found)) return null;
    return {
      found: raw.found.filter((w): w is string => typeof w === 'string'),
      hints: typeof raw.hints === 'number' && raw.hints >= 0 ? Math.floor(raw.hints) : 0,
      ms: typeof raw.ms === 'number' && raw.ms >= 0 ? raw.ms : 0,
    };
  } catch {
    return null;
  }
}

export function saveRound(key: string, round: Round) {
  try {
    sessionStorage.setItem(ROUND + key, JSON.stringify(round));
  } catch {
    // Private mode or full: the round just won't survive a reload.
  }
}

export function clearRound(key: string) {
  try {
    sessionStorage.removeItem(ROUND + key);
  } catch {
    // Nothing to clear.
  }
}

// ── Sound ──────────────────────────────────────────────────────────────────────────────

const SOUND = 'games:wordwood:v1:sound';

export function loadSound(): boolean {
  try {
    return localStorage.getItem(SOUND) !== 'off';
  } catch {
    return true;
  }
}

export function saveSound(on: boolean) {
  try {
    localStorage.setItem(SOUND, on ? 'on' : 'off');
  } catch {
    // Can't keep it; it's on again next time.
  }
}
