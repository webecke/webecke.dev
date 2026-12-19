/**
 * Rounds' two account saves (shared/saves.ts): your progress, and the cases you've
 * written. Each is kept for each person on the phone, and in their account once they're
 * signed in.
 */
import { whole, type SaveSpec } from '../saves';
import { CASES } from './cases';
import { emptyProgress, validateCase, type Progress, type RoundsCase } from './rules';

type CaseProgress = Progress['cases'][string];
type DiagnosisProgress = Progress['diagnoses'][string];

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A best run: a share of best calls, 0 to 1. */
const share = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Each entry of a record that's an object, by its key, read with `read`. */
function entries<T>(raw: unknown, read: (v: Record<string, unknown>) => T): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isRecord(raw)) return out;
  for (const [k, v] of Object.entries(raw)) if (k && k !== '__proto__' && isRecord(v)) out[k] = read(v);
  return out;
}

export function parseProgress(raw: unknown): Progress {
  if (!isRecord(raw)) return emptyProgress();
  return {
    cases: entries(raw.cases, (c) => ({ attempts: whole(c.attempts), completions: whole(c.completions), best: share(c.best) })),
    diagnoses: entries(raw.diagnoses, (d) => ({ attempts: whole(d.attempts), best: share(d.best), mastered: d.mastered === true })),
  };
}

/** Every case and diagnosis either has, each count and best at the higher, mastered if either is. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const cases: Record<string, CaseProgress> = { ...a.cases };
  for (const [k, y] of Object.entries(b.cases)) {
    const x = Object.hasOwn(cases, k) ? cases[k] : undefined;
    cases[k] = x ? { attempts: Math.max(x.attempts, y.attempts), completions: Math.max(x.completions, y.completions), best: Math.max(x.best, y.best) } : y;
  }
  const diagnoses: Record<string, DiagnosisProgress> = { ...a.diagnoses };
  for (const [k, y] of Object.entries(b.diagnoses)) {
    const x = Object.hasOwn(diagnoses, k) ? diagnoses[k] : undefined;
    diagnoses[k] = x ? { attempts: Math.max(x.attempts, y.attempts), best: Math.max(x.best, y.best), mastered: x.mastered || y.mastered } : y;
  }
  return { cases, diagnoses };
}

export const ROUNDS_PROGRESS: SaveSpec<Progress> = { parse: parseProgress, merge: mergeProgress };

const BUILT_IN = new Set(CASES.map((c) => c.id));

/** The written cases that still check out and aren't a built-in case's id, one per id (the last). */
export function parseCustom(raw: unknown): RoundsCase[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, RoundsCase>();
  for (const c of raw) if (validateCase(c).length === 0 && !BUILT_IN.has((c as RoundsCase).id)) byId.set((c as RoundsCase).id, c as RoundsCase);
  return [...byId.values()];
}

/** Every case either has written; the same id twice keeps b's. */
export function mergeCustom(a: RoundsCase[], b: RoundsCase[]): RoundsCase[] {
  const byId = new Map(a.map((c) => [c.id, c]));
  for (const c of b) byId.set(c.id, c);
  return [...byId.values()];
}

export const ROUNDS_CUSTOM: SaveSpec<RoundsCase[]> = { parse: parseCustom, merge: mergeCustom };
