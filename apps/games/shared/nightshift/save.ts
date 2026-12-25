/**
 * What Night Shift keeps between runs (`games:nightshift:v1`): the best score and the
 * furthest tower reached. An account save (shared/saves.ts): on the phone for each
 * person, and in their account once they're signed in. No storage here: the page keeps
 * it (src/games/nightshift/storage.ts).
 */
import type { SaveSpec } from '../saves';

export interface Record {
  best: number;
  /** The furthest tower reached (1 for the first). */
  tower: number;
  runs: number;
}

export const emptyRecord = (): Record => ({ best: 0, tower: 0, runs: 0 });

const MAX_SCORE = 99_999_999;

const count = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(max, v as number) : 0);

/** Reads a kept record, dropping anything that doesn't make sense. */
export function parseRecord(raw: unknown): Record {
  if (!raw || typeof raw !== 'object') return emptyRecord();
  const r = raw as { [k: string]: unknown };
  return { best: count(r.best, MAX_SCORE), tower: count(r.tower, 999), runs: count(r.runs, 999_999) };
}

/** Two copies put together: the best of each. Never less than either. */
export function mergeRecord(a: Record, b: Record): Record {
  return { best: Math.max(a.best, b.best), tower: Math.max(a.tower, b.tower), runs: Math.max(a.runs, b.runs) };
}

/** Adds a finished run. */
export function finishRun(r: Record, run: { score: number; tower: number }): Record {
  return { best: Math.max(r.best, Math.min(MAX_SCORE, run.score)), tower: Math.max(r.tower, run.tower), runs: Math.min(999_999, r.runs + 1) };
}

/** Night Shift's account save (shared/saves.ts). */
export const NIGHTSHIFT_SAVE: SaveSpec<Record> = { parse: parseRecord, merge: mergeRecord };
