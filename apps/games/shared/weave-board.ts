/**
 * Spellweave's leaderboards: how far each signed-in person has got, read from their
 * account save (shared/weave-save.ts), so nothing extra is sent to be on them. Three
 * boards rank the same people three ways: the level they're on, their stars, and their
 * total score (the best score on each level they've won, added up). No React.
 */
import { BOARD_SIZE, type Leaderboard, type RankedEntry } from './boards';
import { isLevelNumber } from './weave-levels';
import type { Progress } from './weave-save';

export const WEAVE_BOARDS = ['level', 'stars', 'score'] as const;
export type WeaveBoardName = (typeof WEAVE_BOARDS)[number];
export const isWeaveBoard = (x: unknown): x is WeaveBoardName => typeof x === 'string' && (WEAVE_BOARDS as readonly string[]).includes(x);

export interface WeaveStats {
  /** The level they're on: the first one they haven't won. */
  level: number;
  /** Levels won. */
  won: number;
  stars: number;
  /** Levels won with all three stars. */
  perfect: number;
  /** The best score on each level, added up. */
  score: number;
}

export interface WeaveEntry extends RankedEntry, WeaveStats {}

export interface WeaveBoard extends Leaderboard<WeaveEntry> {
  /** Everyone on the board, past the top too. */
  players: number;
}

/** What a save says about how far someone has got. */
export function weaveStats(p: Progress): WeaveStats {
  let level = 1;
  while (isLevelNumber(level) && (p.stars[level - 1] ?? 0) > 0) level++;
  if (!isLevelNumber(level)) level--;
  let won = 0;
  let stars = 0;
  let perfect = 0;
  for (const s of p.stars) {
    if (s > 0) won++;
    if (s >= 3) perfect++;
    stars += s;
  }
  const score = p.best.reduce((a, b) => a + b, 0);
  return { level, won, stars, perfect, score: Math.min(score, Number.MAX_SAFE_INTEGER) };
}

/** What each board ranks by, in order; a full tie goes to the account id, so it's always the same. */
const ORDER: Record<WeaveBoardName, (keyof WeaveStats)[]> = {
  level: ['level', 'stars', 'score'],
  stars: ['stars', 'level', 'score'],
  score: ['score', 'level', 'stars'],
};

/**
 * A board from everyone's stats: the top BOARD_SIZE, and where `me` is. Only people who
 * have won a level are on it.
 */
export function rankWeave(rows: { userId: string; stats: WeaveStats }[], board: WeaveBoardName, me: string): WeaveBoard {
  const keys = ORDER[board];
  const ranked = rows
    .filter((r) => r.stats.won > 0)
    .sort((a, b) => {
      for (const k of keys) if (a.stats[k] !== b.stats[k]) return b.stats[k] - a.stats[k];
      return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
    })
    .map((r, i): WeaveEntry => ({ userId: r.userId, rank: i + 1, ...r.stats }));
  return { board, entries: ranked.slice(0, BOARD_SIZE), me: ranked.find((e) => e.userId === me) ?? null, players: ranked.length };
}
