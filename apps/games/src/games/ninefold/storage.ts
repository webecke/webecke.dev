/**
 * What Ninefold keeps:
 * - how far you've got, your best on each level and day, and what you've solved in quick
 *   and classic play (`games:ninefold:v1`), an account save (src/saves.ts,
 *   shared/ninefold-save.ts): on the phone for each person, and in their account once
 *   they're signed in;
 * - the puzzle you're partway through in each place (the level you're on, today's, and
 *   each quick and classic difficulty), on the phone, each person's own;
 * - finishes waiting for the leaderboards, in the outbox (`ninefold-solves`), each stamped
 *   with whoever played it, until sync.ts gets them there;
 * - sound, the mistake limit, and which tries the leaderboards show, on this phone.
 */
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import { createOutbox } from '@webecke/sdk/outbox';
import { isDifficulty, isLevelNumber, isSize, type Difficulty, type Size } from '../../../shared/ninefold';
import type { Attempts } from '../../../shared/ninefold-board';
import { NINEFOLD_SAVE, withFinish, withSolve, type Mode, type Progress } from '../../../shared/ninefold-save';
import { localSave } from '../../saves';

export { emptyProgress, modeOf, type Progress, type Best, type Mode } from '../../../shared/ninefold-save';

const PREFIX = 'games:ninefold:v1:';
const save = localSave('ninefold', NINEFOLD_SAVE);

export const loadProgress = (): Progress => save.load();

/** The next level to play: the first not finished. There is no last level. */
export const nextLevel = (p: Progress) => p.done + 1;

export const isOpen = (p: Progress, n: number) => isLevelNumber(n) && n <= p.done + 1;

/** How many levels the list shows at least, and how many locked ones it always shows ahead. */
export const LEVELS_SHOWN = 20;
export const LEVELS_AHEAD = 10;
export const levelsListed = (next: number) => Math.max(LEVELS_SHOWN, next + LEVELS_AHEAD - 1);

/** Keeps a finished level or day: the level counts as done, and the best only improves. */
export function recordFinish(key: string, ms: number, stars: number): Progress {
  return save.store(withFinish(loadProgress(), key, ms, stars));
}

/** Keeps a solved quick or classic puzzle. */
export function recordSolve(mode: Mode, ms: number): Progress {
  return save.store(withSolve(loadProgress(), mode, ms));
}

// ── Puzzles in progress ─────────────────────────────────────────────────────────────────

/**
 * Where a puzzle in progress is kept: one for the levels (the one you're on), one for
 * today's, and one for each quick and classic difficulty.
 */
export type Slot = 'level' | 'daily' | Mode;

export interface Round {
  /** The puzzle's key: "level:12", "daily:2026-12-24", "classic:hard:k3x9". */
  key: string;
  size: Size;
  difficulty: Difficulty;
  /** The puzzle, as digits row by row (0 for empty), so it needn't be made again. */
  givens: string;
  solution: string;
  /** What's in each cell now. */
  values: string;
  /** Notes in each cell, a bit for each number. */
  notes: number[];
  mistakes: number;
  hints: number;
  /** Time on the clock. */
  ms: number;
  /** Ran out of mistakes. */
  lost?: boolean;
}

const digits = (s: unknown, len: number) => typeof s === 'string' && s.length === len && /^[0-9]+$/.test(s);

function slotName(slot: Slot): string {
  const base = `round:${slot}`;
  const owner = knownUser()?.id ?? null;
  if (owner) claimGuestSlot(PREFIX + base, owner, (mine, guest) => mine ?? guest);
  return PREFIX + slotKey(base, owner);
}

export function loadRound(slot: Slot): Round | null {
  try {
    const raw = JSON.parse(localStorage.getItem(slotName(slot)) ?? 'null') as Partial<Round> | null;
    if (!raw || typeof raw.key !== 'string' || !isSize(raw.size) || !isDifficulty(raw.size, raw.difficulty)) return null;
    const cells = raw.size === 'mini' ? 36 : 81;
    if (!digits(raw.givens, cells) || !digits(raw.solution, cells) || !digits(raw.values, cells)) return null;
    const notes = Array.isArray(raw.notes) && raw.notes.length === cells ? raw.notes.map((m) => (Number.isInteger(m) && m >= 0 && m < 512 ? m : 0)) : new Array<number>(cells).fill(0);
    const count = (v: unknown) => (typeof v === 'number' && v >= 0 ? Math.floor(v) : 0);
    return {
      key: raw.key,
      size: raw.size,
      difficulty: raw.difficulty,
      givens: raw.givens!,
      solution: raw.solution!,
      values: raw.values!,
      notes,
      mistakes: count(raw.mistakes),
      hints: count(raw.hints),
      ms: typeof raw.ms === 'number' && raw.ms >= 0 ? raw.ms : 0,
      ...(raw.lost === true && { lost: true }),
    };
  } catch {
    return null;
  }
}

export function saveRound(slot: Slot, round: Round) {
  try {
    localStorage.setItem(slotName(slot), JSON.stringify(round));
  } catch {
    // Private mode or full: the puzzle just won't survive a reload.
  }
}

export function clearRound(slot: Slot) {
  try {
    localStorage.removeItem(slotName(slot));
  } catch {
    // Nothing to clear.
  }
}

// ── Finishes waiting for the leaderboards ───────────────────────────────────────────────

/** A finished level or day, as the leaderboards need to know it. */
export interface Solve {
  /** "level:12" or "daily:2026-12-24". */
  key: string;
  seconds: number;
  hints: number;
  mistakes: number;
  /** When it was finished, by the phone's clock (ms). */
  playedAt: number;
}

const isSolve = (v: unknown): v is Solve => {
  const s = v as Partial<Solve> | null;
  return !!s && typeof s.key === 'string' && Number.isInteger(s.seconds) && Number.isInteger(s.hints) && Number.isInteger(s.mistakes) && Number.isInteger(s.playedAt);
};

export const solves = createOutbox<Solve>('ninefold-solves', { isBody: isSolve });

/** The outbox's id for a finish: the same one always gets the same id. */
export const solveId = (s: Solve) => [s.key, s.seconds, s.hints, s.mistakes, s.playedAt].join('|');

/** Keeps a finish on the phone until the leaderboards have it. */
export function queueSolve(s: Solve) {
  solves.add(solveId(s), s, { at: s.playedAt });
}

// ── Settings on this phone ─────────────────────────────────────────────────────────────

function flag(name: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(PREFIX + name);
    return v === null ? fallback : v === 'on';
  } catch {
    return fallback;
  }
}

function setFlag(name: string, on: boolean) {
  try {
    localStorage.setItem(PREFIX + name, on ? 'on' : 'off');
  } catch {
    // Can't keep it; it's back to how it was next time.
  }
}

export const loadSound = () => flag('sound', true);
export const saveSound = (on: boolean) => setFlag('sound', on);

/** Three mistakes ends a puzzle. On unless turned off. */
export const loadLimit = () => flag('limit', true);
export const saveLimit = (on: boolean) => setFlag('limit', on);

/** Which try the time boards rank: each person's best unless you've picked their first. */
export function loadAttempts(): Attempts {
  try {
    return localStorage.getItem(PREFIX + 'attempts') === 'first' ? 'first' : 'best';
  } catch {
    return 'best';
  }
}

export function saveAttempts(attempts: Attempts) {
  try {
    localStorage.setItem(PREFIX + 'attempts', attempts);
  } catch {
    // Can't keep it; it's best tries again next time.
  }
}
