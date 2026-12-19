/**
 * What Birdle keeps on this phone (localStorage, keys start `games:birdle:v1:`): each
 * day's guesses, the practice round in progress and the daily stats. Finished days
 * waiting to go to the leaderboards are in the outbox (`results`).
 */
import { TRIES, outcome, type Outcome } from '../../../shared/birdle';
import type { BirdleReport } from '../../../shared/birdle-board';
import { keysStartingWith, waiting } from '../../waiting';

const PREFIX = 'games:birdle:v1:';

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

export interface Practice {
  answer: string;
  guesses: string[];
}

const NO_STATS: Stats = { played: 0, won: 0, streak: 0, bestStreak: 0, lastDay: null, tries: Array(TRIES).fill(0) };

export interface Day {
  guesses: string[];
  /** Kept with the guesses, so Birdle's page can show it without the word list. */
  result: Outcome;
  /** When the first letter was typed (ms), to time it for the leaderboards. */
  started?: number;
  /** The finished day has gone in the queue for the leaderboards. */
  queued?: boolean;
}

/** The guesses made on a day's word so far, and how it's going. */
export function loadDay(day: string): Day {
  const d = read<Partial<Day>>(`day:${day}`);
  const guesses = Array.isArray(d?.guesses) ? d.guesses.filter((w): w is string => typeof w === 'string').slice(0, TRIES) : [];
  const result = d?.result === 'won' || d?.result === 'lost' ? d.result : 'playing';
  return {
    guesses,
    result,
    ...(typeof d?.started === 'number' && { started: d.started }),
    ...(d?.queued === true && { queued: true }),
  };
}

export function saveDay(day: string, d: Day) {
  write(`day:${day}`, d);
}

export function loadStats(): Stats {
  const s = read<Partial<Stats>>('stats');
  if (!s || typeof s !== 'object') return { ...NO_STATS, tries: [...NO_STATS.tries] };
  const tries = Array.isArray(s.tries) && s.tries.length === TRIES ? s.tries.map((n) => Number(n) || 0) : [...NO_STATS.tries];
  return {
    played: Number(s.played) || 0,
    won: Number(s.won) || 0,
    streak: Number(s.streak) || 0,
    bestStreak: Number(s.bestStreak) || 0,
    lastDay: typeof s.lastDay === 'string' ? s.lastDay : null,
    tries,
  };
}

/** The day before, as 2026-12-12 for 2026-12-13. */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/**
 * Count a finished daily in the stats, once. A win the day after the last one keeps the
 * streak going; a win after a gap starts it at 1; a loss ends it.
 */
export function finishDay(day: string, guesses: string[], answer: string, stats = loadStats()): Stats {
  const result = outcome(guesses, answer);
  if (result === 'playing' || stats.lastDay === day) return stats;
  const next: Stats = { ...stats, tries: [...stats.tries], played: stats.played + 1, lastDay: day };
  if (result === 'won') {
    next.won += 1;
    next.tries[guesses.length - 1]! += 1;
    next.streak = stats.lastDay === dayBefore(day) ? stats.streak + 1 : 1;
    next.bestStreak = Math.max(next.bestStreak, next.streak);
  } else next.streak = 0;
  write('stats', next);
  return next;
}

/** The streak as it stands today: it's broken once a day goes by without a win. */
export function currentStreak(stats: Stats, today: string): number {
  return stats.lastDay === today || stats.lastDay === dayBefore(today) ? stats.streak : 0;
}

export function loadPractice(): Practice | null {
  const p = read<Partial<Practice>>('practice');
  if (!p || typeof p.answer !== 'string' || !Array.isArray(p.guesses)) return null;
  return { answer: p.answer, guesses: p.guesses.filter((w): w is string => typeof w === 'string').slice(0, TRIES) };
}

export function savePractice(p: Practice) {
  write('practice', p);
}

/**
 * Finished days waiting for the leader birds, each stamped with whoever was signed in
 * when it was played (src/waiting.ts). They used to wait under `unsent:<day>`.
 */
export const results = waiting<BirdleReport>('birdle-results', {
  isBody: (v): v is BirdleReport => !!v && typeof (v as BirdleReport).day === 'string' && Array.isArray((v as BirdleReport).guesses),
  moveOld(add) {
    for (const key of keysStartingWith(`${PREFIX}unsent:`)) {
      const r = read<BirdleReport>(key.slice(PREFIX.length));
      if (r && typeof r.day === 'string' && Array.isArray(r.guesses)) add(r.day, r, r.playedAt);
      localStorage.removeItem(key);
    }
  },
});

/** Puts a finished day in the queue for the leaderboards; the first one for a day stays. */
export function queueResult(report: BirdleReport) {
  results.add(report.day, report, (first) => first);
}

/** Finished days still waiting to go to the leaderboards, for whoever is signed in here, oldest first. */
export function unsentResults(): BirdleReport[] {
  return results.list().sort((a, b) => a.day.localeCompare(b.day));
}

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Private mode or full: the game still plays, it just won't remember.
  }
}
