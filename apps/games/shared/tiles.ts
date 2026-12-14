/**
 * Tiles' rules (no React): four lanes of piano keys scroll down. Every row has one dark
 * tile; tap its lane before it scrolls off the bottom, always the lowest row first. A tap
 * in the wrong lane, or a tile that gets away, costs a heart. The keys start when you
 * tap the first tile and speed up with every one after.
 *
 * Score: each tile is worth the level you're on, one more every 25 tiles. Every 50 tiles
 * gives a heart back. `reached` on the leader birds is tiles tapped.
 *
 * Positions are in rows: row i's bottom edge is `i - y` rows above the bottom of the
 * board, which shows 4 rows. Like Parry's, these functions change the state they're
 * given; `events` holds what happened in the last call.
 */
import { Dice } from './arcade';

export const LANES = 4;
export const VISIBLE_ROWS = 4;
export const MAX_HEARTS = 3;
export const LEVEL_EVERY = 25;
export const HEAL_EVERY = 50;
/** Rows a second at the start, how much each tile adds, and the most it gets to. */
export const START_SPEED = 1.8;
export const SPEED_PER_TILE = 0.04;
export const MAX_SPEED = 12;
/** After a mistake, a moment where the keys stand still so you can find your place. */
export const RECOVER_MS = 600;

export interface Row {
  /** Which lane the dark tile is in. */
  lane: number;
  /** Tapped, or got away. */
  done: 'hit' | 'missed' | null;
}

export type TilesEvent =
  | { type: 'hit'; row: number; lane: number; points: number }
  | { type: 'wrong'; row: number; lane: number }
  | { type: 'missed'; row: number; lane: number }
  | { type: 'heal' };

export interface TilesState {
  seed: number;
  /** Milliseconds since the first tap. */
  t: number;
  /** How far the board has scrolled, in rows. */
  y: number;
  /** Every row so far; rows[i] is row i. Grows as the board scrolls. */
  rows: Row[];
  /** The lowest row not yet tapped or missed. */
  next: number;
  hearts: number;
  score: number;
  tiles: number;
  /** The keys stand still until this time, after a mistake. */
  heldUntil: number;
  phase: 'ready' | 'play' | 'dead';
  events: TilesEvent[];
}

export function newRun(seed: number): TilesState {
  const s: TilesState = { seed, t: 0, y: 0, rows: [], next: 0, hearts: MAX_HEARTS, score: 0, tiles: 0, heldUntil: 0, phase: 'ready', events: [] };
  fill(s);
  return s;
}

export const level = (tiles: number) => 1 + Math.floor(tiles / LEVEL_EVERY);
export const speed = (tiles: number) => Math.min(MAX_SPEED, START_SPEED + SPEED_PER_TILE * tiles);

/** Rows up to a few past the top of the board. Never the same lane three times running. */
function fill(s: TilesState) {
  const dice = new Dice(s);
  while (s.rows.length < s.y + VISIBLE_ROWS + 3) {
    const n = s.rows.length;
    const same = n >= 2 && s.rows[n - 1]!.lane === s.rows[n - 2]!.lane ? s.rows[n - 1]!.lane : -1;
    let lane = dice.int(LANES);
    while (lane === same) lane = dice.int(LANES);
    s.rows.push({ lane, done: null });
  }
}

/** Where row i's bottom edge is, in rows above the bottom of the board. */
export const rowBottom = (s: TilesState, i: number) => i - s.y;

/** Moves time on by `ms`: the keys scroll, and tiles that get away cost a heart. */
export function step(s: TilesState, ms: number) {
  s.events = [];
  if (s.phase !== 'play') return;
  s.t += ms;
  if (s.t < s.heldUntil) return;
  s.y += (speed(s.tiles) * Math.min(ms, s.t - s.heldUntil)) / 1000;
  // A row whose tile has scrolled all the way off the bottom got away.
  while (rowBottom(s, s.next) <= -1) {
    const row = s.rows[s.next]!;
    row.done = 'missed';
    s.events.push({ type: 'missed', row: s.next, lane: row.lane });
    s.next += 1;
    if (hurt(s)) return;
    // Pull the board back so the next tile is on the bottom row again.
    s.y = s.next;
  }
  fill(s);
}

/** You tap a lane. */
export function tap(s: TilesState, lane: number) {
  s.events = [];
  if (s.phase === 'dead' || lane < 0 || lane >= LANES) return;
  const row = s.rows[s.next]!;
  if (s.phase === 'ready') {
    if (row.lane !== lane) return; // Only the first tile starts it.
    s.phase = 'play';
  }
  if (row.lane === lane) {
    row.done = 'hit';
    s.tiles += 1;
    const points = level(s.tiles);
    s.score += points;
    s.events.push({ type: 'hit', row: s.next, lane, points });
    s.next += 1;
    if (s.tiles % HEAL_EVERY === 0 && s.hearts < MAX_HEARTS) {
      s.hearts += 1;
      s.events.push({ type: 'heal' });
    }
    fill(s);
    return;
  }
  s.events.push({ type: 'wrong', row: s.next, lane });
  hurt(s);
}

/** Lose a heart; true if that was the last. Otherwise the keys hold still a moment. */
function hurt(s: TilesState): boolean {
  s.hearts -= 1;
  if (s.hearts <= 0) {
    s.hearts = 0;
    s.phase = 'dead';
    return true;
  }
  s.heldUntil = s.t + RECOVER_MS;
  return false;
}
