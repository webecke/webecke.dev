/**
 * What Wordwood keeps:
 * - how far you've got and your best on each level and day (`games:wordwood:v1`), an
 *   account save (src/saves.ts, shared/wordwood-save.ts): on the phone for each person,
 *   and in their account once they're signed in;
 * - the round you're partway through (the words found, hints, the clock), in
 *   sessionStorage, so it's gone once the browser closes;
 * - finishes waiting for the leaderboards, in the outbox (`wordwood-solves`), each stamped
 *   with whoever played it, until sync.ts gets them there;
 * - whether sound is on, and which tries the leaderboards show, on this phone.
 */
import { createOutbox } from '@webecke/sdk/outbox';
import { isLevelNumber } from '../../../shared/wordwood';
import type { Attempts } from '../../../shared/wordwood-board';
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

// ── Finishes waiting for the leaderboards ───────────────────────────────────────────────

/** A finished round, as the leaderboards need to know it. */
export interface Solve {
  /** "level:12" or "daily:2026-12-24". */
  key: string;
  seconds: number;
  hints: number;
  /** When it was finished, by the phone's clock (ms). */
  playedAt: number;
}

const isSolve = (v: unknown): v is Solve => {
  const s = v as Partial<Solve> | null;
  return !!s && typeof s.key === 'string' && Number.isInteger(s.seconds) && Number.isInteger(s.hints) && Number.isInteger(s.playedAt);
};

export const solves = createOutbox<Solve>('wordwood-solves', { isBody: isSolve });

/** The outbox's id for a finish: the same one always gets the same id. */
export const solveId = (s: Solve) => [s.key, s.seconds, s.hints, s.playedAt].join('|');

/** Keeps a finish on the phone until the leaderboards have it. */
export function queueSolve(s: Solve) {
  solves.add(solveId(s), s, { at: s.playedAt });
}

const ATTEMPTS = 'games:wordwood:v1:attempts';

/** Which try the time boards rank: each person's best unless you've picked their first. */
export function loadAttempts(): Attempts {
  try {
    return localStorage.getItem(ATTEMPTS) === 'first' ? 'first' : 'best';
  } catch {
    return 'best';
  }
}

export function saveAttempts(attempts: Attempts) {
  try {
    localStorage.setItem(ATTEMPTS, attempts);
  } catch {
    // Can't keep it; it's best tries again next time.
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
