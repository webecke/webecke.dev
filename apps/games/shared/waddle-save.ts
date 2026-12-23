/**
 * Waddles' account save (shared/saves.ts): how far you've got and your best times, kept
 * for each person on the phone and in their account once they're signed in. The furthest
 * level also goes to the leader birds (`/api/waddle/progress`), as before.
 */
import type { SaveSpec } from './saves';
import { MAX_LEVEL } from './waddle-board';

export interface WaddleSave {
  /** The highest level you can play: one past the last one you solved. */
  level: number;
  /** Fastest solve in seconds, by round key (`level:12`, `daily:2026-12-13`). */
  best: Record<string, number>;
}

const level = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(MAX_LEVEL + 1, Math.floor(v)) : 1);

export function parseWaddle(raw: unknown): WaddleSave {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const best: Record<string, number> = {};
  if (r.best && typeof r.best === 'object' && !Array.isArray(r.best)) {
    for (const [k, v] of Object.entries(r.best)) if (k !== '__proto__' && typeof v === 'number' && Number.isFinite(v) && v >= 0) best[k] = v;
  }
  return { level: level(r.level), best };
}

/** The furthest level, and the fastest time on every round either has. */
export function mergeWaddle(a: WaddleSave, b: WaddleSave): WaddleSave {
  const best = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Object.hasOwn(best, k) ? Math.min(best[k]!, v) : v;
  return { level: Math.max(a.level, b.level), best };
}

export const WADDLE_SAVE: SaveSpec<WaddleSave> = { parse: parseWaddle, merge: mergeWaddle };
