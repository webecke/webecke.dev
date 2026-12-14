/**
 * The arcade games: Dungeon Dash, Parry, Spell Slinger and Tiles. Each is an endless run that
 * ends when you're out of hearts, for the highest score. This file is what they share:
 * a seeded random number generator, the 1-of-3 boon pick, and what the page sends to the
 * leader birds and gets back. No React.
 *
 * Leader birds: "daily:<yyyy-mm-dd>" (each person's best run that day) and "best" (each
 * person's best run ever). The server keeps one row per person, game and day: their best
 * that day. Scores come from the phone, so the server only turns away ones no real run
 * could reach (`plausible`); it can't prove a run happened.
 */

export const ARCADE_GAMES = ['dash', 'parry', 'slinger', 'tiles'] as const;
export type ArcadeGame = (typeof ARCADE_GAMES)[number];

export const ARCADE_NAMES: Record<ArcadeGame, string> = { dash: 'Dungeon Dash', parry: 'Parry', slinger: 'Spell Slinger', tiles: 'Tiles' };

/** What `reached` counts in each game: the deepest floor, parries made, the wave reached, tiles tapped. */
export function reachedLabel(game: ArcadeGame, reached: number): string {
  if (game === 'dash') return `Floor ${reached}`;
  if (game === 'parry') return `${reached} ${reached === 1 ? 'parry' : 'parries'}`;
  if (game === 'tiles') return `${reached} ${reached === 1 ? 'tile' : 'tiles'}`;
  return `Wave ${reached}`;
}

export function isArcadeGame(game: unknown): game is ArcadeGame {
  return typeof game === 'string' && (ARCADE_GAMES as readonly string[]).includes(game);
}

/** A run longer than a day isn't one. */
export const MAX_RUN_SECONDS = 24 * 60 * 60;
export const MAX_SCORE = 100_000_000;
export const MAX_REACHED = 100_000;

/** A finished run, as the page reports it. */
export interface ArcadeReport {
  game: ArcadeGame;
  /** The day it was played, by the phone's clock, as 2026-12-13. */
  day: string;
  score: number;
  /** Floor (Dungeon Dash), parries (Parry), wave (Spell Slinger) or tiles (Tiles). */
  reached: number;
  /** How long the run lasted. */
  seconds: number;
  /** When it ended, by the phone's clock (ms since 1970). */
  playedAt?: number;
}

export interface ArcadeResult {
  /** Whether it's on the day's board (it beat your best that day, or it's your first). */
  counted: boolean;
  /** Why not: the day isn't open any more, or you'd done better that day already. */
  reason?: 'closed' | 'lower';
  rank?: number;
}

export interface ArcadeEntry {
  userId: string;
  rank: number;
  score: number;
  reached: number;
  seconds: number;
}

export interface ArcadeBoard {
  board: string;
  entries: ArcadeEntry[];
  /** You, if you're on this board (even below the top). */
  me: ArcadeEntry | null;
}

/** "best" or "daily:2026-12-13" (a real date), or null. */
export function parseArcadeBoard(name: unknown): { kind: 'best' } | { kind: 'daily'; day: string } | null {
  if (name === 'best') return { kind: 'best' };
  if (typeof name !== 'string') return null;
  const m = name.match(/^daily:(\d{4}-\d{2}-\d{2})$/);
  if (!m) return null;
  const [y, mo, d] = m[1]!.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? { kind: 'daily', day: m[1]! } : null;
}

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/**
 * Whether a run could have happened at all. Generous on purpose: these catch broken or
 * made-up numbers, not a good run. Each limit comes from the game's own rules.
 */
export function plausible(game: ArcadeGame, score: number, reached: number, seconds: number): boolean {
  if (!isInt(score, 0, MAX_SCORE) || !isInt(reached, game === 'parry' || game === 'tiles' ? 0 : 1, MAX_REACHED) || !isInt(seconds, 1, MAX_RUN_SECONDS)) return false;
  if (game === 'dash') {
    // Turn-based, so no speed limit; a floor's gold and stairs are worth well under this.
    return score <= 1000 * reached * reached + 1000;
  }
  if (game === 'parry') {
    // Strikes come at most a few a second, and no parry is worth more than this.
    return reached <= seconds * 6 + 5 && score <= reached * 5000;
  }
  if (game === 'tiles') {
    // The keys top out at 12 rows a second, and a tile is worth its level (one more every 25).
    return reached <= seconds * 13 + 10 && score <= reached * (1 + reached / 25);
  }
  // Spell Slinger: a wave takes a few seconds at least.
  return reached <= Math.ceil(seconds / 3) + 1 && score <= seconds * 5000 + 1000;
}

// ---------------------------------------------------------------------------------------
// Random numbers that can be replayed: the same seed gives the same run, so the rules
// can be tested. Mulberry32, kept as a plain number so a game's state stays plain data.

/** The next number in [0, 1), and the state to keep for the one after. */
export function nextRandom(state: number): [number, number] {
  const s = (state + 0x6d2b79f5) | 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, s];
}

/** A source of random numbers that keeps its state on a game's own state object. */
export class Dice {
  constructor(private readonly owner: { seed: number }) {}
  /** [0, 1) */
  next(): number {
    const [v, s] = nextRandom(this.owner.seed);
    this.owner.seed = s;
    return v;
  }
  /** A whole number from 0 to n - 1. */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)]!;
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  /** `count` different items, in random order. */
  sample<T>(items: readonly T[], count: number): T[] {
    const pool = [...items];
    const out: T[] = [];
    while (out.length < count && pool.length) out.push(pool.splice(this.int(pool.length), 1)[0]!);
    return out;
  }
}

/** A fresh seed for a new run. */
export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** One of the three boons offered at a pick: what it's called and what it does. */
export interface Boon<Id extends string = string> {
  id: Id;
  name: string;
  text: string;
}
