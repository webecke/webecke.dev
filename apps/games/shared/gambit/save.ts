/**
 * Gambit Grove's account save (shared/saves.ts): lessons finished, daily puzzles solved,
 * the puzzle rating, and each coach's record against you. `merge` never goes backwards.
 */
import { isDay } from '../boards';
import { whole, type SaveSpec } from '../saves';
import { BOTS, type BotId } from './bots';
import { LESSONS } from './lessons';

export interface Record3 {
  win: number;
  draw: number;
  loss: number;
}

export interface GambitSave {
  /** Lessons finished, by id. */
  lessons: string[];
  /** Days whose daily puzzle was solved; `firstTry` those solved without a slip. */
  days: string[];
  firstTry: string[];
  /** The puzzle trainer's rating and how many puzzles went into it. */
  rating: number;
  tries: number;
  solved: number;
  /** Games against each coach. */
  bots: Partial<Record<BotId, Record3>>;
}

export const START_RATING = 1000;

export const emptySave = (): GambitSave => ({ lessons: [], days: [], firstTry: [], rating: START_RATING, tries: 0, solved: 0, bots: {} });

const LESSON_IDS = new Set(LESSONS.map((l) => l.id));
const BOT_IDS = new Set<string>(BOTS.map((b) => b.id));
/** Days kept: enough for well over a year of streaks. */
const MAX_DAYS = 800;

const days = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter(isDay))].sort().slice(-MAX_DAYS) : [];

export function cleanSave(raw: unknown): GambitSave {
  if (!raw || typeof raw !== 'object') return emptySave();
  const r = raw as Record<string, unknown>;
  const bots: GambitSave['bots'] = {};
  if (r.bots && typeof r.bots === 'object') {
    for (const [id, rec] of Object.entries(r.bots as Record<string, unknown>)) {
      if (!BOT_IDS.has(id) || !rec || typeof rec !== 'object') continue;
      const x = rec as Record<string, unknown>;
      bots[id as BotId] = { win: whole(x.win, 1e6), draw: whole(x.draw, 1e6), loss: whole(x.loss, 1e6) };
    }
  }
  const rating = typeof r.rating === 'number' && Number.isFinite(r.rating) ? Math.max(400, Math.min(3000, Math.round(r.rating))) : START_RATING;
  return {
    lessons: Array.isArray(r.lessons) ? [...new Set(r.lessons.filter((l): l is string => typeof l === 'string' && LESSON_IDS.has(l)))] : [],
    days: days(r.days),
    firstTry: days(r.firstTry),
    rating,
    tries: whole(r.tries, 1e7),
    solved: whole(r.solved, 1e7),
    bots,
  };
}

export function mergeSave(a: GambitSave, b: GambitSave): GambitSave {
  const bots: GambitSave['bots'] = { ...a.bots };
  for (const [id, rec] of Object.entries(b.bots) as [BotId, Record3][]) {
    const o = bots[id];
    bots[id] = o ? { win: Math.max(o.win, rec.win), draw: Math.max(o.draw, rec.draw), loss: Math.max(o.loss, rec.loss) } : rec;
  }
  // The rating that had more puzzles behind it is the truer one.
  const lead = b.tries > a.tries ? b : a;
  return {
    lessons: [...new Set([...a.lessons, ...b.lessons])],
    days: days([...a.days, ...b.days]),
    firstTry: days([...a.firstTry, ...b.firstTry]),
    rating: lead.rating,
    tries: Math.max(a.tries, b.tries),
    solved: Math.max(a.solved, b.solved),
    bots,
  };
}

export const GAMBIT_SAVE: SaveSpec<GambitSave> = { parse: cleanSave, merge: mergeSave };

/** Days in a row with the daily puzzle solved, up to `today` (or yesterday, if today's is still to do). */
export function streak(save: GambitSave, today: string): number {
  const set = new Set(save.days);
  const step = (day: string, by: number) => {
    const [y, m, d] = day.split('-').map(Number) as [number, number, number];
    const t = new Date(Date.UTC(y, m - 1, d + by));
    return t.toISOString().slice(0, 10);
  };
  let day = set.has(today) ? today : step(today, -1);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = step(day, -1);
  }
  return n;
}
