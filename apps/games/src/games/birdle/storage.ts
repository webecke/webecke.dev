/**
 * What Birdle keeps on this phone (localStorage, keys start `games:birdle:v1:`):
 *
 * - The daily words each person has finished (`days`, an account save: `birdle-days`,
 *   shared/birdle-save.ts), kept for each person on the phone and in their account once
 *   they're signed in. The stats are counted from it.
 * - Today's word while it's being played, for each person (`day:<date>@<user id>`, the
 *   guest's `day:<date>`); once it's finished it goes in `days`.
 * - The practice round in progress (the phone's).
 *
 * Finished days waiting to go to the leaderboards are in the outbox (`results`).
 * Before days were an account save, the phone kept `day:<date>` for every day and one
 * `stats` for everyone; `moveOld()` turns those into the guest's days.
 */
import { claimGuestSlot, knownUser, slotKey } from '@webecke/sdk/offline';
import { TRIES, outcome, type Outcome } from '../../../shared/birdle';
import type { BirdleReport } from '../../../shared/birdle-board';
import { BIRDLE_SAVE, dayBefore, emptyBirdle, parseDay, statsOf, type BirdleSave, type DayResult, type Stats } from '../../../shared/birdle-save';
import { SAVE_KEYS } from '../../../shared/saves';
import { localSave } from '../../saves';
import { keysStartingWith, waiting } from '../../waiting';

export { dayBefore, type Stats };

const PREFIX = 'games:birdle:v1:';

export interface Practice {
  answer: string;
  guesses: string[];
}

export interface Day {
  guesses: string[];
  /** Kept with the guesses, so Birdle's page can show it without the word list. */
  result: Outcome;
  /** When the first letter was typed (ms), to time it for the leaderboards. */
  started?: number;
  /** The finished day has gone in the queue for the leaderboards. */
  queued?: boolean;
}

const save = localSave('birdle-days', BIRDLE_SAVE);

function loadSave(): BirdleSave {
  moveOld();
  return save.load();
}

/** Today's word in progress: this person's, taking the guest's if they have none. */
function dayName(day: string): string {
  const owner = knownUser()?.id ?? null;
  const base = `${PREFIX}day:${day}`;
  if (owner) claimGuestSlot(base, owner, (mine, guest) => mine ?? guest);
  return slotKey(base, owner).slice(PREFIX.length);
}

/** The guesses made on a day's word so far, and how it's going. */
export function loadDay(day: string): Day {
  const done = loadSave().days[day];
  // Finished, here or on another phone: it went in the leaderboards' queue where it was played.
  if (done) return { guesses: done.guesses ?? [], result: done.won ? 'won' : 'lost', queued: true };
  const d = read<Partial<Day>>(dayName(day));
  const guesses = Array.isArray(d?.guesses) ? d.guesses.filter((w): w is string => typeof w === 'string').slice(0, TRIES) : [];
  const result = d?.result === 'won' || d?.result === 'lost' ? d.result : 'playing';
  return {
    guesses,
    result,
    ...(typeof d?.started === 'number' && { started: d.started }),
    ...(d?.queued === true && { queued: true }),
  };
}

/** Keeps a day: while it's being played on the phone, and once finished in `days`. */
export function saveDay(day: string, d: Day) {
  if (d.result === 'playing') return write(dayName(day), d);
  record(day, { won: d.result === 'won', tries: d.guesses.length, guesses: d.guesses });
  remove(dayName(day));
}

/** Puts a finished day in `days`, unless it's there already: the first result stays. */
function record(day: string, result: DayResult) {
  const s = loadSave();
  if (Object.hasOwn(s.days, day)) return;
  const d = parseDay(result);
  if (d) save.store({ ...s, days: { ...s.days, [day]: d } });
}

export function loadStats(): Stats {
  return statsOf(loadSave());
}

/** Counts a finished daily, once: the first result of a day is the one that stays. */
export function finishDay(day: string, guesses: string[], answer: string): Stats {
  const result = outcome(guesses, answer);
  if (result !== 'playing') record(day, { won: result === 'won', tries: guesses.length, guesses, at: Date.now() });
  return loadStats();
}

/** The streak as it stands today: it's broken once a day goes by without a win. */
export function currentStreak(stats: Stats, today: string): number {
  return stats.lastDay === today || stats.lastDay === dayBefore(today) ? stats.streak : 0;
}

let moved = false;

/**
 * Once per page: what the phone kept before days were an account save (every finished
 * `day:<date>`, and `stats` for whatever played here) becomes the guest's `days`, for
 * whoever signs in next. What the old stats counted that the days don't goes in `before`.
 * A finished day that never went to the leaderboards goes in their queue now.
 */
function moveOld() {
  if (moved) return;
  moved = true;
  try {
    const stats = read<Partial<Stats>>('stats');
    const old: Record<string, DayResult> = {};
    for (const key of keysStartingWith(`${PREFIX}day:`)) {
      const day = key.slice(`${PREFIX}day:`.length);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue;
      const d = read<Partial<Day>>(`day:${day}`);
      if (d?.result !== 'won' && d?.result !== 'lost') continue;
      const guesses = Array.isArray(d.guesses) ? d.guesses.filter((w): w is string => typeof w === 'string').slice(0, TRIES) : [];
      const result = parseDay({ won: d.result === 'won', guesses });
      if (result) old[day] = result;
      if (result && !d.queued) results.add(day, { day, guesses }, (first) => first);
      remove(`day:${day}`);
    }
    if (!stats && Object.keys(old).length === 0) return;
    const next = emptyBirdle();
    next.days = old;
    if (stats && typeof stats === 'object') {
      const found = Object.values(old);
      const tries = Array.isArray(stats.tries) ? stats.tries : [];
      next.before = {
        played: Math.max(0, (Number(stats.played) || 0) - found.length),
        won: Math.max(0, (Number(stats.won) || 0) - found.filter((d) => d.won).length),
        tries: Array.from({ length: TRIES }, (_, i) => Math.max(0, (Number(tries[i]) || 0) - found.filter((d) => d.won && d.tries === i + 1).length)),
        bestStreak: Number(stats.bestStreak) || 0,
        streak: Number(stats.streak) || 0,
        lastDay: typeof stats.lastDay === 'string' ? stats.lastDay : null,
      };
    }
    // The guest's: merged with what the guest already has, so nothing is lost.
    const guestKey = SAVE_KEYS['birdle-days'];
    const had = localStorage.getItem(guestKey);
    const kept = had === null ? BIRDLE_SAVE.parse(next) : BIRDLE_SAVE.merge(BIRDLE_SAVE.parse(JSON.parse(had)), BIRDLE_SAVE.parse(next));
    localStorage.setItem(guestKey, JSON.stringify(kept));
    remove('stats');
  } catch {
    // Private browsing or a full phone: the old keys stay, and are read again next time.
    moved = false;
  }
}

/** For tests: read the phone again as if the page had just loaded. */
export function resetBirdleForTests() {
  moved = false;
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

function remove(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // As above.
  }
}
