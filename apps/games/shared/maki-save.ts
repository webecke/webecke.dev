/**
 * Maki Loop's account save (shared/saves.ts): how far you've got and your best times,
 * kept for each person on the phone and in their account once they're signed in.
 */
import { MAX_LEVEL_REACHED } from './maki-board';
import type { SaveSpec } from './saves';

export interface MakiSave {
  /** The highest level you can play: one past the last one you cleared. */
  level: number;
  /** Fastest clear in milliseconds, by round key. */
  best: Record<string, number>;
}

const level = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(MAX_LEVEL_REACHED, Math.floor(v)) : 1);

export function parseMaki(raw: unknown): MakiSave {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const best: Record<string, number> = {};
  if (r.best && typeof r.best === 'object' && !Array.isArray(r.best)) {
    for (const [k, v] of Object.entries(r.best)) if (k !== '__proto__' && typeof v === 'number' && Number.isFinite(v) && v > 0) best[k] = v;
  }
  return { level: level(r.level), best };
}

/** The furthest level, and the fastest time on every round either has. */
export function mergeMaki(a: MakiSave, b: MakiSave): MakiSave {
  const best = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Object.hasOwn(best, k) ? Math.min(best[k]!, v) : v;
  return { level: Math.max(a.level, b.level), best };
}

export const MAKI_SAVE: SaveSpec<MakiSave> = { parse: parseMaki, merge: mergeMaki };
