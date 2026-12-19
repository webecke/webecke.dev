/**
 * Pulse's account save (shared/saves.ts): your best play of each chart, by
 * `<song id>:<difficulty>`. Settings and the song picked last stay on the phone.
 */
import { DIFFICULTIES, type Difficulty } from './chart';
import { GRADES, type Grade } from './play';
import { SONGS } from './songs';
import { whole, type SaveSpec } from '../saves';

export interface Best {
  score: number;
  accuracy: number;
  grade: Grade;
  fullCombo: boolean;
  allPerfect: boolean;
  /** When, as an ISO date. */
  at: string;
}

export type Bests = Record<string, Best>;

export const chartKey = (song: string, d: Difficulty) => `${song}:${d}`;

/** Every chart there is, so a save only keeps bests for real ones. */
const CHART_KEYS = new Set(SONGS.flatMap((s) => DIFFICULTIES.map((d) => chartKey(s.id, d))));

/** One best play read back, or null if it's not one. */
function cleanBest(raw: unknown): Best | null {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Best, unknown>>;
  if (typeof b.score !== 'number' || !Number.isFinite(b.score) || !(GRADES as readonly unknown[]).includes(b.grade)) return null;
  const accuracy = typeof b.accuracy === 'number' && Number.isFinite(b.accuracy) ? Math.max(0, Math.min(100, b.accuracy)) : 0;
  return {
    score: whole(b.score, 1_000_000),
    accuracy,
    grade: b.grade as Grade,
    fullCombo: b.fullCombo === true,
    allPerfect: b.allPerfect === true,
    at: typeof b.at === 'string' ? b.at.slice(0, 40) : '',
  };
}

/** Bests read back: only real charts and real plays. */
export function parseBests(raw: unknown): Bests {
  const out: Bests = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!CHART_KEYS.has(k)) continue;
    const best = cleanBest(v);
    if (best) out[k] = best;
  }
  return out;
}

/** Each chart's higher score wins; a full combo or all perfect is kept if either got it. */
export function mergeBests(a: Bests, b: Bests): Bests {
  const out: Bests = { ...a };
  for (const [k, theirs] of Object.entries(b)) {
    const mine = out[k];
    if (!mine) {
      out[k] = theirs;
      continue;
    }
    const top = theirs.score > mine.score ? theirs : mine;
    out[k] = { ...top, fullCombo: mine.fullCombo || theirs.fullCombo, allPerfect: mine.allPerfect || theirs.allPerfect };
  }
  return out;
}

export const PULSE_BESTS: SaveSpec<Bests> = { parse: parseBests, merge: mergeBests };
