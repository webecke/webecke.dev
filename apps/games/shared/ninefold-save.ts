/**
 * Ninefold's account save (shared/saves.ts): how many levels you've finished, in order,
 * your best on each level and day (fastest time, most stars), and for quick and classic
 * play, how many of each difficulty you've solved and your fastest. Two copies put
 * together keep the furthest level, the faster times, the more stars and the more solved.
 */
import { DIFFICULTIES, MAX_LEVEL, type Difficulty, type Size } from './ninefold';
import { whole, type SaveSpec } from './saves';

export interface Best {
  /** Fastest finish, in milliseconds. */
  ms: number;
  /** Most stars, 1 to 3. */
  stars: number;
}

/** Quick or classic play at one difficulty. */
export interface Record_ {
  /** Puzzles solved. */
  solved: number;
  /** Fastest solve, in milliseconds; 0 for none yet. */
  ms: number;
}

/** "quick:easy", "classic:expert"… */
export type Mode = `${'quick' | 'classic'}:${Difficulty}`;

export const modeOf = (size: Size, difficulty: Difficulty): Mode => `${size === 'mini' ? 'quick' : 'classic'}:${difficulty}`;

export const MODES: Mode[] = [...DIFFICULTIES.mini.map((d) => modeOf('mini', d)), ...DIFFICULTIES.classic.map((d) => modeOf('classic', d))];

export interface Progress {
  /** Levels finished, from 1. 0 means none yet. */
  done: number;
  /** Best per round: "level:12" or "daily:2026-12-24". */
  best: Record<string, Best>;
  /** Quick and classic play, per difficulty. */
  play: Partial<Record<Mode, Record_>>;
}

/** Days kept: the newest this many. Levels are all kept. */
export const DAYS_KEPT = 90;
const HOUR_MS = 3_600_000;
const MAX_SOLVED = 10_000_000;

export const emptyProgress = (): Progress => ({ done: 0, best: {}, play: {} });

const isKey = (k: string) => /^level:[1-9]\d{0,5}$/.test(k) || /^daily:\d{4}-\d{2}-\d{2}$/.test(k);

function cleanBest(raw: unknown): Best | null {
  if (!raw || typeof raw !== 'object') return null;
  const { ms, stars } = raw as { ms?: unknown; stars?: unknown };
  const t = whole(ms, 24 * HOUR_MS);
  const s = whole(stars, 3);
  return t > 0 && s >= 1 ? { ms: t, stars: s } : null;
}

function cleanRecord(raw: unknown): Record_ | null {
  if (!raw || typeof raw !== 'object') return null;
  const { solved, ms } = raw as { solved?: unknown; ms?: unknown };
  const n = whole(solved, MAX_SOLVED);
  return n > 0 ? { solved: n, ms: whole(ms, 24 * HOUR_MS) } : null;
}

/** Only the newest DAYS_KEPT days, so the save stays small. */
function trimDays(best: Record<string, Best>): Record<string, Best> {
  const days = Object.keys(best)
    .filter((k) => k.startsWith('daily:'))
    .sort()
    .reverse();
  for (const old of days.slice(DAYS_KEPT)) delete best[old];
  return best;
}

export function cleanProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return emptyProgress();
  const r = raw as { done?: unknown; best?: unknown; play?: unknown };
  const best: Record<string, Best> = {};
  if (r.best && typeof r.best === 'object')
    for (const [k, v] of Object.entries(r.best as Record<string, unknown>)) {
      const b = isKey(k) ? cleanBest(v) : null;
      if (b) best[k] = b;
    }
  const play: Progress['play'] = {};
  if (r.play && typeof r.play === 'object')
    for (const mode of MODES) {
      const rec = cleanRecord((r.play as Record<string, unknown>)[mode]);
      if (rec) play[mode] = rec;
    }
  return { done: whole(r.done, MAX_LEVEL), best: trimDays(best), play };
}

const faster = (a: number, b: number) => (a && b ? Math.min(a, b) : a || b);

export function mergeProgress(a: Progress, b: Progress): Progress {
  const best: Record<string, Best> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) {
    const mine = best[k];
    best[k] = mine ? { ms: Math.min(mine.ms, v.ms), stars: Math.max(mine.stars, v.stars) } : v;
  }
  const play: Progress['play'] = { ...a.play };
  for (const mode of MODES) {
    const x = a.play[mode];
    const y = b.play[mode];
    if (x && y) play[mode] = { solved: Math.max(x.solved, y.solved), ms: faster(x.ms, y.ms) };
    else if (y) play[mode] = y;
  }
  return { done: Math.max(a.done, b.done), best: trimDays(best), play };
}

/** Puts a finished level or day into the save: the level counts as done, and the best improves. */
export function withFinish(p: Progress, key: string, ms: number, stars: number): Progress {
  const level = /^level:(\d+)$/.exec(key);
  const done = level ? Math.max(p.done, Number(level[1])) : p.done;
  return mergeProgress({ ...p, done }, { done, best: { [key]: { ms: Math.max(1, Math.round(ms)), stars } }, play: {} });
}

/** Puts a solved quick or classic puzzle into the save: one more solved, and maybe a faster time. */
export function withSolve(p: Progress, mode: Mode, ms: number): Progress {
  const was = p.play[mode];
  const t = Math.max(1, Math.round(ms));
  return { ...p, play: { ...p.play, [mode]: { solved: (was?.solved ?? 0) + 1, ms: faster(was?.ms ?? 0, t) } } };
}

export const NINEFOLD_SAVE: SaveSpec<Progress> = { parse: cleanProgress, merge: mergeProgress };
