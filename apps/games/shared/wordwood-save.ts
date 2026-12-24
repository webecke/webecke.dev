/**
 * Wordwood's account save (shared/saves.ts): how many levels you've finished, in order,
 * and your best on each level and day (fastest time, most stars). Two copies put
 * together keep the furthest level, the faster time and the more stars of each.
 */
import { MAX_LEVEL } from './wordwood';
import { whole, type SaveSpec } from './saves';

export interface Best {
  /** Fastest finish, in milliseconds. */
  ms: number;
  /** Most stars, 1 to 3. */
  stars: number;
}

export interface Progress {
  /** Levels finished, from 1. 0 means none yet. */
  done: number;
  /** Best per round: "level:12" or "daily:2026-12-24". */
  best: Record<string, Best>;
}

/** Days kept: the newest this many. Levels are all kept. */
export const DAYS_KEPT = 90;
const HOUR_MS = 3_600_000;

export const emptyProgress = (): Progress => ({ done: 0, best: {} });

const isKey = (k: string) => /^level:[1-9]\d{0,5}$/.test(k) || /^daily:\d{4}-\d{2}-\d{2}$/.test(k);

function cleanBest(raw: unknown): Best | null {
  if (!raw || typeof raw !== 'object') return null;
  const { ms, stars } = raw as { ms?: unknown; stars?: unknown };
  const t = whole(ms, 24 * HOUR_MS);
  const s = whole(stars, 3);
  return t > 0 && s >= 1 ? { ms: t, stars: s } : null;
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
  const r = raw as { done?: unknown; best?: unknown };
  const best: Record<string, Best> = {};
  if (r.best && typeof r.best === 'object')
    for (const [k, v] of Object.entries(r.best as Record<string, unknown>)) {
      const b = isKey(k) ? cleanBest(v) : null;
      if (b) best[k] = b;
    }
  return { done: whole(r.done, MAX_LEVEL), best: trimDays(best) };
}

export function mergeProgress(a: Progress, b: Progress): Progress {
  const best: Record<string, Best> = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) {
    const mine = best[k];
    best[k] = mine ? { ms: Math.min(mine.ms, v.ms), stars: Math.max(mine.stars, v.stars) } : v;
  }
  return { done: Math.max(a.done, b.done), best: trimDays(best) };
}

/** Puts a finished round into the save: the level counts as done, and the best improves. */
export function withFinish(p: Progress, key: string, ms: number, stars: number): Progress {
  const level = /^level:(\d+)$/.exec(key);
  const done = level ? Math.max(p.done, Number(level[1])) : p.done;
  return mergeProgress({ done, best: p.best }, { done, best: { [key]: { ms: Math.max(1, Math.round(ms)), stars } } });
}

export const WORDWOOD_SAVE: SaveSpec<Progress> = { parse: cleanProgress, merge: mergeProgress };
