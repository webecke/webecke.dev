/**
 * Birdle's account save (shared/saves.ts): every daily word each person has finished, and
 * how. It's kept for each person on the phone and in their account once they're signed
 * in, so a word finished on one phone shows as finished on another.
 *
 * The stats (played, won, streaks, wins by tries) are counted from the days, not kept,
 * because a count can't be merged: two phones each saying "a streak of 4" don't say what
 * the streak is, but their days put together do. `before` holds what the stats counted
 * before days were kept (from a phone's old `stats`), for what the days can't account for.
 */
import { TRIES } from './birdle';
import type { SaveSpec } from './saves';

export interface DayResult {
  won: boolean;
  /** Guesses it took: 1 to 6. */
  tries: number;
  /** The guesses themselves, so another phone can show the finished board. Dropped for older days. */
  guesses?: string[];
  /** When it was finished (ms, the phone's clock): two copies of a day keep the first. */
  at?: number;
}

/** What the stats counted before days were kept. */
export interface Before {
  played: number;
  won: number;
  /** Wins by tries: [in 1, in 2, … in 6]. */
  tries: number[];
  bestStreak: number;
  /** The streak as it stood on `lastDay`. */
  streak: number;
  lastDay: string | null;
}

export interface BirdleSave {
  /** By day, as 2026-12-13. */
  days: Record<string, DayResult>;
  before: Before;
}

export interface Stats {
  played: number;
  won: number;
  /** Days in a row won, up to the last daily played. */
  streak: number;
  bestStreak: number;
  /** The last day finished, as 2026-12-13. */
  lastDay: string | null;
  /** Wins by number of tries: [in 1, in 2, … in 6]. */
  tries: number[];
}

/** Days whose guesses are kept, newest first; older days keep only won and tries. */
export const GUESSES_KEPT = 400;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const WORD = /^[a-z]{5}$/;

export const emptyBefore = (): Before => ({ played: 0, won: 0, tries: Array(TRIES).fill(0), bestStreak: 0, streak: 0, lastDay: null });
export const emptyBirdle = (): BirdleSave => ({ days: {}, before: emptyBefore() });

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function parseDay(raw: unknown): DayResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.won !== 'boolean') return null;
  const guesses = Array.isArray(r.guesses) && r.guesses.length >= 1 && r.guesses.length <= TRIES && r.guesses.every((w) => typeof w === 'string' && WORD.test(w)) ? (r.guesses as string[]) : undefined;
  const tries = guesses ? guesses.length : count(r.tries);
  if (tries < 1 || tries > TRIES) return null;
  // A loss took every try.
  if (!r.won && tries !== TRIES) return null;
  return { won: r.won, tries, ...(guesses && { guesses: [...guesses] }), ...(typeof r.at === 'number' && Number.isFinite(r.at) && r.at > 0 && { at: r.at }) };
}

export function parseBirdle(raw: unknown): BirdleSave {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const days: Record<string, DayResult> = {};
  if (r.days && typeof r.days === 'object' && !Array.isArray(r.days)) {
    for (const [day, v] of Object.entries(r.days)) {
      if (!DAY.test(day)) continue;
      const d = parseDay(v);
      if (d) days[day] = d;
    }
  }
  return { days: trimmed(days), before: parseBefore(r.before) };
}

function parseBefore(raw: unknown): Before {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const tries = Array.from({ length: TRIES }, (_, i) => count(Array.isArray(b.tries) ? b.tries[i] : 0));
  const lastDay = typeof b.lastDay === 'string' && DAY.test(b.lastDay) ? b.lastDay : null;
  return { played: count(b.played), won: count(b.won), tries, bestStreak: count(b.bestStreak), streak: lastDay ? count(b.streak) : 0, lastDay };
}

/** Keeps the guesses of the newest GUESSES_KEPT days only, so a save stays small for years. */
function trimmed(days: Record<string, DayResult>): Record<string, DayResult> {
  const order = Object.keys(days).sort().reverse();
  for (const day of order.slice(GUESSES_KEPT)) {
    const { guesses: _, ...rest } = days[day]!;
    days[day] = rest;
  }
  return days;
}

/**
 * The first result of a day: the one finished earlier when both say when. Otherwise the
 * same pick whichever way round: the one with its guesses, then a win, then fewer tries.
 */
export function firstResult(a: DayResult, b: DayResult): DayResult {
  if (a.at !== undefined && b.at !== undefined && a.at !== b.at) return a.at < b.at ? a : b;
  const rank = (d: DayResult) => [d.guesses ? 0 : 1, d.won ? 0 : 1, d.tries, d.at ?? Infinity];
  const [x, y] = [rank(a), rank(b)];
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? a : b;
  return a;
}

/** Every day either has (the first result where both do), and the most of what came before. */
export function mergeBirdle(a: BirdleSave, b: BirdleSave): BirdleSave {
  const days = { ...a.days };
  for (const [day, d] of Object.entries(b.days)) days[day] = Object.hasOwn(days, day) ? firstResult(days[day]!, d) : d;
  const x = a.before;
  const y = b.before;
  const later = (y.lastDay ?? '') > (x.lastDay ?? '') || (y.lastDay === x.lastDay && y.streak > x.streak) ? y : x;
  return {
    days: trimmed(days),
    before: {
      played: Math.max(x.played, y.played),
      won: Math.max(x.won, y.won),
      tries: x.tries.map((n, i) => Math.max(n, y.tries[i]!)),
      bestStreak: Math.max(x.bestStreak, y.bestStreak),
      streak: later.streak,
      lastDay: later.lastDay,
    },
  };
}

/** The day before, as 2026-12-12 for 2026-12-13. */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** The stats, counted from the days and what came before. */
export function statsOf(save: BirdleSave): Stats {
  const { days, before } = save;
  const stats: Stats = { played: before.played, won: before.won, streak: 0, bestStreak: before.bestStreak, lastDay: before.lastDay, tries: [...before.tries] };
  // Walk the days in order, with the old stats' last day among them, counting streaks.
  const order = Object.keys(days);
  if (before.lastDay && !Object.hasOwn(days, before.lastDay)) order.push(before.lastDay);
  order.sort();
  let streak = 0;
  let prev: string | null = null;
  for (const day of order) {
    const d = days[day];
    const carried = prev !== null && prev === dayBefore(day) ? streak : 0;
    streak = d ? (d.won ? carried + 1 : 0) : 0;
    if (day === before.lastDay) streak = Math.max(streak, before.streak);
    if (d) {
      stats.played += 1;
      if (d.won) {
        stats.won += 1;
        stats.tries[d.tries - 1]! += 1;
      }
    }
    stats.bestStreak = Math.max(stats.bestStreak, streak);
    prev = day;
  }
  stats.streak = streak;
  stats.lastDay = prev;
  return stats;
}

export const BIRDLE_SAVE: SaveSpec<BirdleSave> = { parse: parseBirdle, merge: mergeBirdle };
