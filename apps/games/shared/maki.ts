/**
 * Maki Loop's rules: sort the sushi into bento boxes with a sushi belt. No React.
 *
 * - **Boxes** hold up to 4 pieces each, in order: the last piece in is the one you can lift
 *   (like rings on a pole). A box holding 4 of one kind closes its lid: it's done.
 * - **Tapping a box** lifts its last piece onto the belt, at the box's own stop.
 * - **The belt** is a ring of cells that moves one cell a tick. A piece riding it drops
 *   into the first box it reaches that has room for it: an empty box (whatever reaches an
 *   empty box first claims it), or one whose last piece is the same kind. It can't drop
 *   back into the box it came from until it has gone all the way round.
 * - Only so many pieces fit on the belt at once (`capacity`): a tap with the belt full does
 *   nothing. If the belt is full and nothing on it can land anywhere, it's a **jam** and
 *   the go is over. Every box closed (or empty) and the belt clear is a win.
 *
 * The belt's shape is up to the page: to the rules it's a ring of `length` cells, and each
 * box sits at one of them (`stops`). Everything runs in ticks, so the same level and the
 * same taps at the same ticks always end the same way: a round is its taps, and replaying
 * them gives the same result and the same time (`ticks × TICK_MS`).
 */
import { seedFrom, seededRandom } from './waddle';

/** Pieces in a full box. */
export const BOX_SIZE = 4;
/** Kinds of sushi there are (src/games/maki/Sushi.tsx draws each). */
export const KINDS = 8;
/** One tick of the belt: it moves one cell. */
export const TICK_MS = 150;

export interface Piece {
  /** Its own number, so the page can follow it from box to belt to box. */
  id: number;
  kind: number;
}

/** A piece on the belt. */
export interface Riding extends Piece {
  /** The box it was lifted from. */
  from: number;
  /** Cells it has moved since: it may land back in `from` once this reaches the belt's length. */
  travelled: number;
}

export interface Box {
  /** First in first; the last is the one a tap lifts. */
  pieces: Piece[];
  closed: boolean;
}

/** How the belt runs past the boxes. The page draws it; the rules only need the ring. */
export interface Belt {
  /** Cells in the ring. */
  length: number;
  /** The cell each box sits at, by box. */
  stops: number[];
}

export interface Level {
  /** Each box's pieces at the start, first in first (kinds, 0 to KINDS - 1). */
  boxes: number[][];
  /** Pieces that fit on the belt at once. */
  capacity: number;
}

export type Status = 'playing' | 'won' | 'jammed';

export interface State {
  tick: number;
  boxes: Box[];
  /** The ring's cells: the piece in each, or null. */
  belt: (Riding | null)[];
  /** Taps waiting for their box's stop to be clear, by box. */
  pending: number[];
  status: Status;
}

/** A tap: on which box, at which tick. A round is its taps, in order. */
export type Tap = [tick: number, box: number];

// The belt.

/**
 * How the boxes sit along the belt, which the page draws as a loop: the first half of the
 * boxes in a row along the top (left to right), the rest along the bottom (left to right on
 * the page, but the belt meets them right to left). Each box takes two cells of the
 * straight and sits at the second, with one cell more at the end so a row sits in the
 * middle of its straight; each bend takes `BEND` cells.
 */
export const BEND = 2;

export function rows(boxes: number): { top: number; bottom: number } {
  const top = Math.ceil(boxes / 2);
  return { top, bottom: boxes - top };
}

/** Cells in each straight of the belt. */
export function straightFor(boxes: number): number {
  return rows(boxes).top * 2 + 1;
}

export function beltFor(boxes: number): Belt {
  const { top, bottom } = rows(boxes);
  const straight = straightFor(boxes);
  const length = straight * 2 + BEND * 2;
  const stops: number[] = [];
  // Along the top, left to right: box j at cell 2j + 1.
  for (let j = 0; j < top; j++) stops.push(j * 2 + 1);
  // Along the bottom the belt runs right to left, starting after the first bend. A short
  // bottom row is centred: one cell over for each box it's short.
  const shift = top - bottom;
  const base = straight + BEND;
  for (let j = 0; j < bottom; j++) stops.push(base + straight - 2 - (j * 2 + shift));
  return { length, stops };
}

// Playing.

export function start(level: Level): State {
  let id = 0;
  return {
    tick: 0,
    boxes: level.boxes.map((kinds) => {
      const pieces = kinds.map((kind) => ({ id: id++, kind }));
      return { pieces, closed: isDone(pieces) };
    }),
    belt: Array.from({ length: beltFor(level.boxes.length).length }, () => null),
    pending: level.boxes.map(() => 0),
    status: 'playing',
  };
}

function isDone(pieces: Piece[]): boolean {
  return pieces.length === BOX_SIZE && pieces.every((p) => p.kind === pieces[0]!.kind);
}

export function riding(state: State): number {
  return state.belt.reduce((n, p) => n + (p ? 1 : 0), 0);
}

function waiting(state: State): number {
  return state.pending.reduce((a, b) => a + b, 0);
}

/** Why a tap on a box would do nothing, or null if it lifts a piece. */
export function cantTap(state: State, level: Level, box: number): 'over' | 'closed' | 'empty' | 'full' | null {
  const b = state.boxes[box];
  if (state.status !== 'playing' || !b) return 'over';
  if (b.closed) return 'closed';
  if (b.pieces.length <= state.pending[box]!) return 'empty';
  if (riding(state) + waiting(state) >= level.capacity) return 'full';
  return null;
}

/** Tap a box: its last piece goes onto the belt at the next tick its stop is clear. False if nothing happens. */
export function tap(state: State, level: Level, box: number): boolean {
  if (cantTap(state, level, box)) return false;
  state.pending[box]!++;
  return true;
}

/** Could this piece ever land in this box, as things stand? (Ignores having to go round first.) */
function fits(state: State, box: number, kind: number): boolean {
  const b = state.boxes[box]!;
  if (b.closed || state.pending[box]! > 0 || b.pieces.length >= BOX_SIZE) return false;
  return b.pieces.length === 0 || b.pieces[b.pieces.length - 1]!.kind === kind;
}

/** What happened in a tick, for the page's buzz and sounds. */
export interface TickNews {
  lifted: number;
  landed: number;
  closed: number[];
}

/**
 * One tick: lift the waiting taps' pieces onto the belt, move the belt a cell, and drop
 * every piece that's at a box with room for it. Then see if the round is won or jammed.
 */
export function step(state: State, level: Level): TickNews {
  const news: TickNews = { lifted: 0, landed: 0, closed: [] };
  if (state.status !== 'playing') return news;
  const { length, stops } = beltFor(state.boxes.length);

  // Lift: a box with a tap waiting puts its last piece on its stop, if the stop is clear.
  for (let i = 0; i < state.boxes.length; i++) {
    const at = stops[i]!;
    if (state.pending[i]! > 0 && !state.belt[at]) {
      const piece = state.boxes[i]!.pieces.pop()!;
      state.belt[at] = { ...piece, from: i, travelled: 0 };
      state.pending[i]!--;
      news.lifted++;
    }
  }

  // Move every piece one cell along.
  const moved: (Riding | null)[] = Array.from({ length }, () => null);
  for (let c = 0; c < length; c++) {
    const p = state.belt[c];
    if (p) moved[(c + 1) % length] = { ...p, travelled: p.travelled + 1 };
  }
  state.belt = moved;

  // Land: a piece at a box that has room for it drops in.
  for (let i = 0; i < state.boxes.length; i++) {
    const at = stops[i]!;
    const p = state.belt[at];
    if (!p || (p.from === i && p.travelled < length) || !fits(state, i, p.kind)) continue;
    const box = state.boxes[i]!;
    box.pieces.push({ id: p.id, kind: p.kind });
    state.belt[at] = null;
    news.landed++;
    if (isDone(box.pieces)) {
      box.closed = true;
      news.closed.push(i);
    }
  }

  state.tick++;
  state.status = statusOf(state, level);
  return news;
}

function statusOf(state: State, level: Level): Status {
  const onBelt = state.belt.filter((p): p is Riding => p !== null);
  const queued = waiting(state);
  if (onBelt.length === 0 && queued === 0 && state.boxes.every((b) => b.closed || b.pieces.length === 0)) return 'won';
  // Jammed: the belt is full, and nothing on it has anywhere to go.
  if (queued === 0 && onBelt.length >= level.capacity && onBelt.every((p) => !state.boxes.some((_, i) => fits(state, i, p.kind)))) return 'jammed';
  return 'playing';
}

/** Copy a state, so a page can keep the one it showed. */
export function clone(state: State): State {
  return {
    tick: state.tick,
    boxes: state.boxes.map((b) => ({ pieces: b.pieces.slice(), closed: b.closed })),
    belt: state.belt.slice(),
    pending: state.pending.slice(),
    status: state.status,
  };
}

/** Every piece's place, for checking nothing was lost or made up. */
export function pieceCount(state: State): number {
  return riding(state) + state.boxes.reduce((n, b) => n + b.pieces.length, 0);
}

/**
 * Play a round's taps from the start. Taps must be in order of tick. Stops once the round
 * is over, or at `until` ticks (a round still going). Taps that did nothing are fine: they
 * do nothing again.
 */
export function replay(level: Level, taps: readonly Tap[], until = Infinity): State {
  const state = start(level);
  let next = 0;
  while (state.status === 'playing' && state.tick < until) {
    while (next < taps.length && taps[next]![0] <= state.tick) {
      const [t, box] = taps[next++]!;
      if (t === state.tick) tap(state, level, box);
    }
    if (next >= taps.length && until === Infinity) {
      // No more taps: run the belt until nothing changes for a whole lap.
      return settle(state, level);
    }
    step(state, level);
  }
  return state;
}

/** Run the belt with no more taps, until the round ends or a whole lap goes by with nothing landing. */
function settle(state: State, level: Level): State {
  const lap = state.belt.length;
  let quiet = 0;
  while (state.status === 'playing' && quiet <= lap + 1) {
    const news = step(state, level);
    quiet = news.landed || news.lifted ? 0 : quiet + 1;
  }
  return state;
}

/** How long a round took, in milliseconds: its ticks. */
export function roundMs(state: State): number {
  return state.tick * TICK_MS;
}

// A computer player, to check every level can be cleared.

/**
 * Plays a level with a simple greedy plan and some randomness, the way a person new to
 * it might: lift pieces that have somewhere to go, free up boxes, don't break up a box
 * that's sorting nicely, and don't fill the belt with pieces that have nowhere to land.
 * Returns its taps and how it ended.
 */
export function botPlay(level: Level, rand: () => number, maxTicks = 6000): { state: State; taps: Tap[] } {
  const state = start(level);
  const taps: Tap[] = [];
  while (state.status === 'playing' && state.tick < maxTicks) {
    if (waiting(state) === 0) {
      const box = botPick(state, level, rand);
      if (box !== null && tap(state, level, box)) taps.push([state.tick, box]);
    }
    step(state, level);
  }
  return { state, taps };
}

function pure(box: Box): boolean {
  return box.pieces.length > 0 && box.pieces.every((p) => p.kind === box.pieces[0]!.kind);
}

function botPick(state: State, level: Level, rand: () => number): number | null {
  const onBelt = riding(state);
  const ridingKinds = state.belt.filter((p): p is Riding => p !== null).map((p) => p.kind);
  let best: number | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < state.boxes.length; i++) {
    if (cantTap(state, level, i)) continue;
    const box = state.boxes[i]!;
    const top = box.pieces[box.pieces.length - 1]!.kind;
    let score = 0;
    // Somewhere for it to go: a box with the same kind on top, best of all a sorted one.
    let home = false;
    let empty = false;
    for (let j = 0; j < state.boxes.length; j++) {
      if (j === i) continue;
      const other = state.boxes[j]!;
      if (other.closed || other.pieces.length >= BOX_SIZE) continue;
      if (other.pieces.length === 0) empty = true;
      else if (other.pieces[other.pieces.length - 1]!.kind === top) {
        home = true;
        score = Math.max(score, 3 + (pure(other) ? 3 : 0) + other.pieces.length * 0.5);
      }
    }
    // Pieces already riding will take an empty box or a matching top first.
    if (empty && !home) score = ridingKinds.length ? 0.5 : 1.5;
    if (pure(box)) {
      // Breaking up a sorted box only helps if it moves onto a bigger sorted one.
      if (!home) score -= 6;
    }
    if (!home && !empty) score = onBelt + 2 <= level.capacity ? -1 : -10;
    // Freeing a box is good: it can take anything.
    if (box.pieces.length === 1) score += 1;
    // Something under it that has a home already, or matches what's riding, is worth reaching.
    const under = box.pieces[box.pieces.length - 2];
    if (under && ridingKinds.includes(under.kind)) score += 0.5;
    score += rand() * 2;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best === null) return null;
  // Nothing worth doing: wait for the belt, mostly, unless nothing is riding.
  if (bestScore < 0 && (onBelt > 0 ? rand() < 0.85 : rand() < 0.3)) return null;
  return best;
}

/** True if the bot can clear the level in one of `tries` goes. */
export function clearable(level: Level, seed: number, tries = 24): boolean {
  const rand = seededRandom(seed ^ 0x5bd1e995);
  for (let t = 0; t < tries; t++) {
    if (botPlay(level, rand).state.status === 'won') return true;
  }
  return false;
}

// Making levels.

/**
 * What a level is made of:
 * - `kinds`: how many kinds of sushi (4 of each).
 * - `spare`: boxes beyond one per kind, which leave room to sort in.
 * - `capacity`: pieces that fit on the belt at once.
 * - `spread`: how the pieces start. `full`: the boxes are full, and the spare ones empty.
 *   `spread`: every box has some, and none is full. `mixed`: either way, box by box.
 */
export interface Recipe {
  kinds: number;
  spare: number;
  capacity: number;
  spread: 'full' | 'spread' | 'mixed';
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** How many pieces each box starts with. */
function counts(boxes: number, pieces: number, spread: Recipe['spread'], rand: () => number): number[] {
  if (spread === 'full') {
    const c = Array.from({ length: boxes }, (_, i) => (i < pieces / BOX_SIZE ? BOX_SIZE : 0));
    return shuffle(c, rand);
  }
  // Start every box with one (or, for `mixed`, most), and hand out the rest at random.
  const c: number[] = Array.from({ length: boxes }, () => (spread === 'spread' ? 1 : 0));
  let left = pieces - c.reduce((a, b) => a + b, 0);
  while (left > 0) {
    const room = c.map((n, i) => (n < (spread === 'spread' ? BOX_SIZE - 1 : BOX_SIZE) ? i : -1)).filter((i) => i >= 0);
    // `spread` can't fit everything under full when the spare boxes are few: then some fill.
    const pick = room.length ? room[Math.floor(rand() * room.length)]! : c.findIndex((n) => n < BOX_SIZE);
    c[pick]!++;
    left--;
  }
  return c;
}

/** Deals a level from a recipe and a seed. Doesn't check it can be cleared: `makeLevel` does. */
export function deal(recipe: Recipe, seed: number): Level {
  const rand = seededRandom(seed);
  const kinds = shuffle(
    Array.from({ length: KINDS }, (_, k) => k),
    rand,
  ).slice(0, recipe.kinds);
  const boxCount = recipe.kinds + recipe.spare;
  for (;;) {
    const pieces = shuffle(
      kinds.flatMap((k) => Array<number>(BOX_SIZE).fill(k)),
      rand,
    );
    const sizes = counts(boxCount, pieces.length, recipe.spread, rand);
    let at = 0;
    const boxes = sizes.map((n) => pieces.slice(at, (at += n)));
    // No box starts done.
    const sorted = boxes.some((b) => b.length === BOX_SIZE && b.every((k) => k === b[0]));
    if (!sorted) return { boxes, capacity: recipe.capacity };
  }
}

/** A level from a recipe and a name ("level:12", "daily:2026-12-15"), one the bot can clear. */
export function makeLevel(recipe: Recipe, name: string): Level {
  const seed = seedFrom(name);
  for (let attempt = 0; attempt < 40; attempt++) {
    const level = deal(recipe, (seed + attempt * 0x9e3779b9) >>> 0);
    if (clearable(level, seed + attempt)) return level;
  }
  // Very unlikely: make it roomier until the bot can clear it.
  return makeLevel({ ...recipe, spare: recipe.spare + 1, capacity: recipe.capacity + 1 }, `${name}+`);
}
