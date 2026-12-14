/**
 * Tidepool's rules (no React): two players' shells on a hex rock pool, shoving each
 * other into the sea.
 *
 * The pool is a hexagon of hexes, RADIUS cells from the middle to each edge. Each player
 * starts with PIECES shells on their side; two rocks sit in the middle, in different
 * places each game. Players take turns. A move takes one shell, or a straight line of 2
 * or 3 touching shells, one step in one of the six directions:
 *
 * - **Along the line** (any single shell counts), the line may shove the other player's
 *   shells in front of it, if there are fewer of them than of yours (2 push 1; 3 push 1
 *   or 2) and nothing of yours or a rock is behind them. A shell shoved over the edge is
 *   lost to the sea.
 * - **Sideways**, every shell steps into an empty cell, shoving nothing.
 *
 * You can't step your own shells off the edge. Shove SEA_WIN of the other player's
 * shells into the sea to win. After MAX_PLY moves, whoever has lost fewer wins (the
 * same: a draw). Online tables may have a move clock: run out and your move is skipped.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const RADIUS = 4;
export const PIECES = 11;
export const SEA_WIN = 4;
/** Moves in a game, both players' together. */
export const MAX_PLY = 80;
export const CLOCKS = [0, 30, 60] as const;

export interface Options {
  clock: (typeof CLOCKS)[number];
}

/** A cell: axial hex coordinates (q right, r down), the middle being 0,0. */
export interface Hex {
  q: number;
  r: number;
}

/** Every cell of the pool, row by row from the top. A cell's number is its place here. */
export const CELLS: Hex[] = [];
for (let r = -RADIUS; r <= RADIUS; r++)
  for (let q = -RADIUS; q <= RADIUS; q++) if (Math.abs(q + r) <= RADIUS) CELLS.push({ q, r });
const INDEX = new Map(CELLS.map((c, i) => [`${c.q},${c.r}`, i]));
export const cellAt = (q: number, r: number): number => INDEX.get(`${q},${r}`) ?? -1;

/** The six directions: east, north-east, north-west, west, south-west, south-east. A direction's opposite is 3 on. */
export const DIRS: Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];
export const DIR_NAMES = ['east', 'north-east', 'north-west', 'west', 'south-west', 'south-east'];
/** NEXT[cell][dir]: the cell that way, or -1 for the sea. */
export const NEXT: number[][] = CELLS.map((c) => DIRS.map((d) => cellAt(c.q + d.q, c.r + d.r)));
/** How many steps a cell is from the middle (RADIUS: on the edge). */
export const RING: number[] = CELLS.map((c) => Math.max(Math.abs(c.q), Math.abs(c.r), Math.abs(c.q + c.r)));
/** The cell across the middle from this one. */
export const mirror = (cell: number): number => cellAt(-CELLS[cell]!.q, -CELLS[cell]!.r);

export interface Piece {
  id: number;
  seat: 0 | 1;
  /** Its cell, or null once it's in the sea. */
  cell: number | null;
}

/** A move: the shells (one, or a line of 2 or 3) and the direction they go. */
export interface Move {
  cells: number[];
  dir: number;
}

/** One shell's step in a move; `to` null is into the sea. */
export interface Step {
  id: number;
  from: number;
  to: number | null;
}

export interface LogEntry {
  seat: 0 | 1;
  /** The move, or null when the player's clock ran out. */
  move: Move | null;
  steps: Step[];
  /** How many of the other player's shells went into the sea. */
  sunk: number;
}

export interface State {
  pieces: Piece[];
  rocks: number[];
  /** Whose move it is. */
  turn: 0 | 1;
  log: LogEntry[];
  deadline: number | null;
  clock: Options['clock'];
  places: number[] | null;
}

/** Nothing is hidden in Tidepool: the view is the state, with the clock as time left. */
export interface View {
  pieces: Piece[];
  rocks: number[];
  turn: 0 | 1;
  log: LogEntry[];
  /** Each seat's shells lost to the sea. */
  lost: [number, number];
  timeLeft: number | null;
  places: number[] | null;
}

// ---------------------------------------------------------------------------------------
// The board as numbers: what the moves and the computer players work on.

const EMPTY = -1;
const ROCK = 2;
/** Each cell: EMPTY, a seat (0 or 1) or ROCK. */
type Board = Int8Array;

function boardOf(s: Pick<State, 'pieces' | 'rocks'>): Board {
  const b = new Int8Array(CELLS.length).fill(EMPTY);
  for (const r of s.rocks) b[r] = ROCK;
  for (const p of s.pieces) if (p.cell !== null) b[p.cell] = p.seat;
  return b;
}

/** Where a seat's shells start: the two rows on its side (seat 0 at the bottom). */
export function startCells(seat: 0 | 1): number[] {
  const rows = seat === 0 ? [RADIUS, RADIUS - 1] : [-RADIUS, -(RADIUS - 1)];
  return CELLS.flatMap((c, i) => (rows.includes(c.r) ? [i] : []));
}

/** Two rocks, across the middle from each other, somewhere in the middle rows. */
export function placeRocks(rand: () => number): number[] {
  const spots = CELLS.flatMap((c, i) => (Math.abs(c.r) <= 1 && RING[i]! >= 1 && RING[i]! <= RADIUS - 1 && (c.r < 0 || (c.r === 0 && c.q < 0)) ? [i] : []));
  const a = spots[Math.floor(rand() * spots.length)]!;
  return [a, mirror(a)];
}

export function newGame(options: Options = { clock: 0 }, rand: () => number = Math.random, now = 0): State {
  const pieces: Piece[] = [];
  for (const seat of [0, 1] as const) for (const cell of startCells(seat)) pieces.push({ id: pieces.length, seat, cell });
  return {
    pieces,
    rocks: placeRocks(rand),
    turn: 0,
    log: [],
    deadline: options.clock ? now + options.clock * 1000 : null,
    clock: options.clock,
    places: null,
  };
}

/** The direction from one cell to the next one along a line, or -1 if they don't touch. */
function dirBetween(a: number, b: number): number {
  return NEXT[a]!.indexOf(b);
}

/**
 * Checks a move on a board and works out what moves where: [from, to] pairs (to -1: the
 * sea), in an order that never steps onto a cell before it's cleared. A string says why
 * it can't be made.
 */
function plan(b: Board, seat: number, m: Move): [number, number][] | string {
  const { cells, dir } = m;
  if (!Number.isInteger(dir) || dir < 0 || dir > 5) return 'Pick a direction.';
  if (cells.length < 1 || cells.length > 3) return 'Move one shell, or a line of 2 or 3.';
  if (new Set(cells).size !== cells.length) return 'Pick each shell once.';
  for (const c of cells) if (!Number.isInteger(c) || c < 0 || c >= CELLS.length || b[c] !== seat) return 'You can only move your own shells.';
  // Put the line in order and find its direction.
  let line = cells;
  let axis = -1;
  if (cells.length > 1) {
    line = orderLine(cells);
    if (!line.length) return 'Shells have to touch, in a straight line.';
    axis = dirBetween(line[0]!, line[1]!);
  }
  const inline = cells.length === 1 || dir === axis || dir === (axis + 3) % 6;
  if (!inline) {
    // Sideways: every shell steps into an empty cell.
    for (const c of line) {
      const to = NEXT[c]![dir]!;
      if (to < 0) return 'That would walk into the sea.';
      if (b[to] !== EMPTY) return 'Sideways moves need empty cells.';
    }
    return line.map((c) => [c, NEXT[c]![dir]!]);
  }
  // Along the line: the shell at the front leads.
  const front = dir === axis || cells.length === 1 ? line[line.length - 1]! : line[0]!;
  const ordered = dir === axis || cells.length === 1 ? [...line].reverse() : line;
  const foes: number[] = [];
  let at = NEXT[front]![dir]!;
  while (at >= 0 && b[at] !== EMPTY && b[at] !== ROCK && b[at] !== seat) {
    foes.push(at);
    at = NEXT[at]![dir]!;
  }
  if (!foes.length) {
    if (at < 0) return 'That would walk into the sea.';
    if (b[at] !== EMPTY) return b[at] === ROCK ? 'A rock is in the way.' : 'Your own shell is in the way.';
    return ordered.map((c) => [c, NEXT[c]![dir]!]);
  }
  if (foes.length >= cells.length) return cells.length === 1 ? 'One shell can’t shove. Line up 2 or 3.' : cells.length === 2 ? '2 shells can only shove 1.' : '3 shells can shove 1 or 2, not 3.';
  if (at >= 0 && b[at] !== EMPTY) return b[at] === ROCK ? 'The rock stops the shove.' : 'Your own shell stops the shove.';
  const pushed = [...foes].reverse().map((c): [number, number] => [c, NEXT[c]![dir]!]);
  return [...pushed, ...ordered.map((c): [number, number] => [c, NEXT[c]![dir]!])];
}

/** The cells as a line, end to end, or [] if they aren't one straight touching line. */
function orderLine(cells: number[]): number[] {
  if (cells.length === 1) return cells;
  for (const start of cells) {
    for (let d = 0; d < 6; d++) {
      const line = [start];
      for (let i = 1; i < cells.length && line[i - 1]! >= 0; i++) line.push(NEXT[line[i - 1]!]![d]!);
      if (line.length === cells.length && line.every((c) => c >= 0) && cells.every((c) => line.includes(c))) return d < 3 ? line : line.reverse();
    }
  }
  return [];
}

export function checkMove(s: State, seat: number, m: Move): string | null {
  if (s.places) return 'The game is over.';
  if (seat !== s.turn) return 'It’s not your move.';
  const p = plan(boardOf(s), seat, m);
  return typeof p === 'string' ? p : null;
}

export const lostOf = (s: Pick<State, 'pieces'>): [number, number] => {
  const lost: [number, number] = [0, 0];
  for (const p of s.pieces) if (p.cell === null) lost[p.seat]++;
  return lost;
};

/** Makes a move (or, with null, skips it when the clock ran out). */
export function play(s: State, seat: number, m: Move | null, now = 0): State | { error: string } {
  if (s.places) return { error: 'The game is over.' };
  if (seat !== s.turn) return { error: 'It’s not your move.' };
  let steps: Step[] = [];
  let pieces = s.pieces;
  if (m) {
    const p = plan(boardOf(s), seat, m);
    if (typeof p === 'string') return { error: p };
    const byCell = new Map(s.pieces.flatMap((x) => (x.cell === null ? [] : [[x.cell, x.id] as const])));
    steps = p.map(([from, to]) => ({ id: byCell.get(from)!, from, to: to < 0 ? null : to }));
    const moved = new Map(steps.map((x) => [x.id, x.to]));
    pieces = s.pieces.map((x) => (moved.has(x.id) ? { ...x, cell: moved.get(x.id)! } : x));
  }
  const sunk = steps.filter((x) => x.to === null).length;
  const next: State = {
    ...s,
    pieces,
    turn: (1 - s.turn) as 0 | 1,
    log: [...s.log, { seat: s.turn, move: m, steps, sunk }],
    deadline: s.clock ? now + s.clock * 1000 : null,
  };
  return { ...next, places: placesOf(next) };
}

function placesOf(s: State): number[] | null {
  const lost = lostOf(s);
  if (lost[0] < SEA_WIN && lost[1] < SEA_WIN && s.log.length < MAX_PLY) return null;
  if (lost[0] === lost[1]) return [1, 1];
  return lost[0] < lost[1] ? [1, 2] : [2, 1];
}

export function viewFor(s: State, _seat: number | null, now: number): View {
  const over = !!s.places;
  return {
    pieces: s.pieces,
    rocks: s.rocks,
    turn: s.turn,
    log: s.log,
    lost: lostOf(s),
    timeLeft: s.deadline !== null && !over ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

/** Every move a seat can make on this board. */
export function movesOn(b: Board, seat: number): Move[] {
  const out: Move[] = [];
  for (let c = 0; c < CELLS.length; c++) {
    if (b[c] !== seat) continue;
    for (let d = 0; d < 6; d++) if (typeof plan(b, seat, { cells: [c], dir: d }) !== 'string') out.push({ cells: [c], dir: d });
    // Lines of 2 and 3 starting here and running along one of the three axes.
    for (let a = 0; a < 3; a++) {
      const line = [c];
      for (let n = 2; n <= 3; n++) {
        const nx = NEXT[line[line.length - 1]!]![a]!;
        if (nx < 0 || b[nx] !== seat) break;
        line.push(nx);
        for (let d = 0; d < 6; d++) if (typeof plan(b, seat, { cells: [...line], dir: d }) !== 'string') out.push({ cells: [...line], dir: d });
      }
    }
  }
  return out;
}

export function legalMoves(s: State, seat: number): Move[] {
  return movesOn(boardOf(s), seat);
}

// ---------------------------------------------------------------------------------------
// The computer players: a look-ahead search over the board, deeper the harder the level.

function applyOn(b: Board, seat: number, m: Move): { board: Board; sunk: number } {
  const p = plan(b, seat, m) as [number, number][];
  const next = new Int8Array(b);
  let sunk = 0;
  for (const [from, to] of p) {
    const who = next[from]!;
    next[from] = EMPTY;
    if (to < 0) sunk++;
    else next[to] = who;
  }
  return { board: next, sunk };
}

/** How good a board is for `seat`: shells in hand most, then holding the middle and staying together. */
function score(b: Board, lost: [number, number], seat: number): number {
  const foe = 1 - seat;
  if (lost[foe]! >= SEA_WIN) return 1e6;
  if (lost[seat]! >= SEA_WIN) return -1e6;
  let v = (lost[foe]! - lost[seat]!) * 1000;
  for (let c = 0; c < CELLS.length; c++) {
    const who = b[c]!;
    if (who !== 0 && who !== 1) continue;
    const sign = who === seat ? 1 : -1;
    // The middle is safe; the edge is where shells get shoved off.
    let x = (RADIUS - RING[c]!) * 12 - (RING[c] === RADIUS ? 20 : 0);
    // Friends next door make a shell hard to shove.
    for (let d = 0; d < 3; d++) {
      const n = NEXT[c]![d]!;
      if (n >= 0 && b[n] === who) x += 4;
    }
    v += sign * x;
  }
  return v;
}

/** Shoves first: they cut the search short. */
function ordered(b: Board, seat: number, moves: Move[]): Move[] {
  const keyed = moves.map((m) => {
    const front = NEXT[m.cells[m.cells.length - 1]!]![m.dir]!;
    const front0 = NEXT[m.cells[0]!]![m.dir]!;
    const shoves = (front >= 0 && b[front] === 1 - seat) || (front0 >= 0 && b[front0] === 1 - seat);
    return { m, k: shoves ? 0 : m.cells.length > 1 ? 1 : 2 };
  });
  return keyed.sort((a, z) => a.k - z.k).map((x) => x.m);
}

function search(b: Board, lost: [number, number], seat: number, depth: number, alpha: number, beta: number, ply: number): number {
  if (depth === 0 || lost[0] >= SEA_WIN || lost[1] >= SEA_WIN || ply >= MAX_PLY) {
    const v = score(b, lost, seat);
    // A win sooner beats a win later.
    return Math.abs(v) >= 1e6 ? v - Math.sign(v) * ply : v;
  }
  const moves = ordered(b, seat, movesOn(b, seat));
  if (!moves.length) return -search(b, lost, 1 - seat, depth - 1, -beta, -alpha, ply + 1);
  let best = -Infinity;
  for (const m of moves) {
    const { board, sunk } = applyOn(b, seat, m);
    const l: [number, number] = [lost[0], lost[1]];
    l[1 - seat]! += sunk;
    const v = -search(board, l, 1 - seat, depth - 1, -beta, -alpha, ply + 1);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** A computer player's move: easy looks one move ahead and slips; medium two; hard three. */
export function botMove(s: State, seat: number, level: BotLevel, rand: () => number): Move {
  const b = boardOf(s);
  const lost = lostOf(s);
  const moves = movesOn(b, seat);
  if (!moves.length) return { cells: [], dir: 0 };
  if (level === 'easy' && rand() < 0.25) return moves[Math.floor(rand() * moves.length)]!;
  const depth = level === 'hard' ? 3 : level === 'medium' ? 2 : 1;
  const noise = level === 'easy' ? 60 : level === 'medium' ? 8 : 1;
  let best = moves[0]!;
  let bestV = -Infinity;
  for (const m of ordered(b, seat, moves)) {
    const { board, sunk } = applyOn(b, seat, m);
    const l: [number, number] = [lost[0], lost[1]];
    l[1 - seat]! += sunk;
    const v = -search(board, l, 1 - seat, depth - 1, -Infinity, Infinity, s.log.length + 1) + rand() * noise;
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Options['clock']) ? { clock: clock as Options['clock'] } : null;
}

export function parseMove(raw: unknown): Move | null {
  if (!raw || typeof raw !== 'object') return null;
  const { cells, dir } = raw as Record<string, unknown>;
  if (!Array.isArray(cells) || cells.length > 3 || !cells.every((c) => Number.isInteger(c))) return null;
  if (!Number.isInteger(dir)) return null;
  return { cells: cells as number[], dir: dir as number };
}

export const tidepool: TableRules<State, Move, View, Options> = {
  id: 'tidepool',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove,
  start: (_seats, options, ctx: Ctx) => newGame(options, ctx.rand, ctx.now),
  // A player with no move at all (boxed in) passes.
  move: (s, seat, m, ctx) => (m.cells.length === 0 && seat === s.turn && !legalMoves(s, seat).length ? play(s, seat, null, ctx.now) : play(s, seat, m, ctx.now)),
  view: viewFor,
  toAct: (s) => (s.places ? [] : [s.turn]),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => {
    if (s.places || s.deadline === null || ctx.now < s.deadline) return null;
    const r = play(s, s.turn, null, ctx.now);
    return 'error' in r ? null : r;
  },
  bot: botMove,
};
