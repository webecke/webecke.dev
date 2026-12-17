/**
 * Chalice: chess on a board of 3, 4 or 5 dimensions, with one rule set for all three.
 * No React.
 *
 * The board is a cube: 4 squares a side in 3D (64 squares) and 4D (256), 3 a side in 5D
 * (243). A square is a list of coordinates, one per direction (axis). Every move is
 * described by how many coordinates it changes, which is what lets the same pieces play
 * in any number of dimensions:
 *
 * - Tower: slides any distance, changing one coordinate.
 * - Seer: slides any distance, changing two coordinates by the same amount (a diagonal).
 * - Leaper: jumps, changing one coordinate by 2 and another by 1.
 * - Chalice: steps to a neighbour, changing one or two coordinates by 1.
 * - Squire: steps one square away from home, changing one coordinate; takes by stepping
 *   away from home along two at once. It never turns back.
 *
 * Gold starts in the corner where every coordinate is lowest and moves first; Garnet in
 * the opposite corner. Each side's camp holds its Chalice in the corner, its officers on
 * the squares next to it (Tower, Seer, Leaper, repeating by direction), and Squires on the
 * squares further out. The camps are far enough apart that nothing can be taken on the
 * first move.
 *
 * Take the enemy Chalice, or every other piece they have, to win. There's no check: a
 * Chalice can be left in danger, and the page warns about it. A side that can't move
 * loses. After 30 moves each without a capture, the side with more pieces wins (the same
 * number is a draw).
 */

export const DIMS = [3, 4, 5] as const;
export type Dims = (typeof DIMS)[number];

/** Squares along each direction. */
export const SIDE: Record<Dims, number> = { 3: 4, 4: 4, 5: 3 };

export const DIM_INFO: Record<Dims, { name: string; blurb: string }> = {
  3: { name: '3D', blurb: 'Four boards of 4×4 stacked into a cube. 64 squares, 8 pieces a side.' },
  4: { name: '4D', blurb: 'Four cubes side by side: 256 squares, 16 pieces a side.' },
  5: { name: '5D', blurb: 'Three 4D boards, 3 squares a side: 243 squares, 16 pieces a side.' },
};

/** Gold (moves first) is 1, Garnet is -1. */
export type Side = 1 | -1;
export const GOLD: Side = 1;
export const GARNET: Side = -1;
export const sideName = (s: Side) => (s === GOLD ? 'Gold' : 'Garnet');

export const KINDS = ['squire', 'leaper', 'seer', 'tower', 'chalice'] as const;
export type Kind = (typeof KINDS)[number];

/** A square's piece: 0 for none, else its kind's number (1–5) times its side. */
export const SQUIRE = 1;
export const LEAPER = 2;
export const SEER = 3;
export const TOWER = 4;
export const CHALICE = 5;
export const kindOf = (p: number): Kind => KINDS[Math.abs(p) - 1]!;
export const sideOf = (p: number): Side => (p > 0 ? GOLD : GARNET);

export const KIND_INFO: Record<Kind, { name: string; moves: string }> = {
  chalice: { name: 'Chalice', moves: 'Steps to any neighbour, along one or two directions at once. Lose it and you lose.' },
  tower: { name: 'Tower', moves: 'Slides any distance along one direction.' },
  seer: { name: 'Seer', moves: 'Slides diagonally: two directions at once, the same distance in each.' },
  leaper: { name: 'Leaper', moves: 'Jumps 2 along one direction and 1 along another, over anything.' },
  squire: { name: 'Squire', moves: 'Steps 1 away from home along any direction. Takes by stepping away along two at once.' },
};

/** The axes' names and colors, in order. */
export const AXES = [
  { name: 'X', color: '#e0524b' },
  { name: 'Y', color: '#3f86e0' },
  { name: 'Z', color: '#3aa76d' },
  { name: 'W', color: '#e0a128' },
  { name: 'V', color: '#9a5ce0' },
] as const;

/* ---------- The board's shape ---------- */

export interface Geometry {
  dims: Dims;
  side: number;
  cells: number;
  /** stride[a]: how far apart in the board's list two squares one step apart along a are. */
  stride: number[];
  coords: number[][];
  /** Per square: the Tower's lines out of it, nearest square first. */
  towerRays: number[][][];
  /** Per square: the Seer's lines. */
  seerRays: number[][][];
  /** Per square: the Leaper's squares. */
  leaps: number[][];
  /** Per square: the Chalice's squares. */
  steps: number[][];
  /** Per side (0 Gold, 1 Garnet) and square: where a Squire there steps, and where it takes. */
  squireSteps: [number[][], number[][]];
  squireTakes: [number[][], number[][]];
  /** Per side and square: the squares a Squire of that side would take it from. */
  squireThreats: [number[][], number[][]];
  /** Per square, per axis: the other squares on its line along that axis. */
  lines: number[][][];
}

const geometries = new Map<Dims, Geometry>();

export function geometry(dims: Dims): Geometry {
  const cached = geometries.get(dims);
  if (cached) return cached;
  const side = SIDE[dims];
  const cells = side ** dims;
  const stride = Array.from({ length: dims }, (_, a) => side ** a);
  const coords: number[][] = [];
  for (let i = 0; i < cells; i++) coords.push(stride.map((s) => Math.floor(i / s) % side));
  const index = (c: number[]) => c.reduce((sum, v, a) => sum + v * stride[a]!, 0);
  const inside = (c: number[]) => c.every((v) => v >= 0 && v < side);

  /** Walks from square i by (axis, step) pairs, as far as `max` steps (or 1). */
  const ray = (i: number, moves: [number, number][], max: number) => {
    const out: number[] = [];
    const c = coords[i]!.slice();
    for (let k = 0; k < max; k++) {
      for (const [a, d] of moves) c[a]! += d;
      if (!inside(c)) break;
      out.push(index(c));
    }
    return out;
  };

  const pairs: [number, number][] = [];
  for (let a = 0; a < dims; a++) for (let b = a + 1; b < dims; b++) pairs.push([a, b]);

  const towerRays: number[][][] = [];
  const seerRays: number[][][] = [];
  const leaps: number[][] = [];
  const steps: number[][] = [];
  const lines: number[][][] = [];
  const squireSteps: [number[][], number[][]] = [[], []];
  const squireTakes: [number[][], number[][]] = [[], []];
  for (let i = 0; i < cells; i++) {
    const t: number[][] = [];
    for (let a = 0; a < dims; a++) for (const d of [1, -1]) t.push(ray(i, [[a, d]], side));
    towerRays.push(t.filter((r) => r.length));
    const s: number[][] = [];
    for (const [a, b] of pairs) for (const da of [1, -1]) for (const db of [1, -1]) s.push(ray(i, [[a, da], [b, db]], side));
    seerRays.push(s.filter((r) => r.length));
    const l: number[] = [];
    for (let a = 0; a < dims; a++)
      for (let b = 0; b < dims; b++) if (a !== b) for (const da of [2, -2]) for (const db of [1, -1]) l.push(...ray(i, [[a, da], [b, db]], 1));
    leaps.push(l);
    const st: number[] = [];
    for (let a = 0; a < dims; a++) for (const d of [1, -1]) st.push(...ray(i, [[a, d]], 1));
    for (const [a, b] of pairs) for (const da of [1, -1]) for (const db of [1, -1]) st.push(...ray(i, [[a, da], [b, db]], 1));
    steps.push(st);
    lines.push(
      Array.from({ length: dims }, (_, a) => {
        const c = coords[i]!.slice();
        const out: number[] = [];
        for (let v = 0; v < side; v++) if (v !== coords[i]![a]) out.push(index(c.map((x, k) => (k === a ? v : x))));
        return out;
      }),
    );
    for (const [k, dir] of [
      [0, 1],
      [1, -1],
    ] as const) {
      const so: number[] = [];
      for (let a = 0; a < dims; a++) so.push(...ray(i, [[a, dir]], 1));
      squireSteps[k].push(so);
      const ta: number[] = [];
      for (const [a, b] of pairs) ta.push(...ray(i, [[a, dir], [b, dir]], 1));
      squireTakes[k].push(ta);
    }
  }
  const squireThreats: [number[][], number[][]] = [
    Array.from({ length: cells }, () => [] as number[]),
    Array.from({ length: cells }, () => [] as number[]),
  ];
  for (const k of [0, 1] as const) for (let i = 0; i < cells; i++) for (const to of squireTakes[k][i]!) squireThreats[k][to]!.push(i);

  const g: Geometry = { dims, side, cells, stride, coords, towerRays, seerRays, leaps, steps, squireSteps, squireTakes, squireThreats, lines };
  geometries.set(dims, g);
  return g;
}

/* ---------- Setting up ---------- */

/** The pieces at the start: Gold's camp is near all-0, Garnet's mirrors it near all-max. */
export function startBoard(dims: Dims): number[] {
  const g = geometry(dims);
  const board = new Array<number>(g.cells).fill(0);
  const officers = [TOWER, SEER, LEAPER];
  for (let i = 0; i < g.cells; i++) {
    const c = g.coords[i]!;
    if (c.some((v) => v > 1)) continue;
    const out = c.filter((v) => v === 1).length;
    // With 3 a side, the camps meet in the middle: keep each to two steps out of its corner.
    if (g.side === 3 && out > 2) continue;
    const piece = out === 0 ? CHALICE : out === 1 ? officers[c.indexOf(1) % officers.length]! : SQUIRE;
    board[i] = piece;
    board[g.cells - 1 - i] = -piece;
  }
  return board;
}

/* ---------- The game ---------- */

export const LEVELS = ['easy', 'normal', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_INFO: Record<Level, { name: string; blurb: string }> = {
  easy: { name: 'Easy', blurb: 'Takes what it sees and often misses danger.' },
  normal: { name: 'Normal', blurb: 'Looks a move ahead for both of you.' },
  hard: { name: 'Hard', blurb: 'Looks further ahead and rarely leaves a piece hanging.' },
};

/** Who you're playing: the computer at a level, or a friend on this phone. */
export type Opponent = Level | 'friend';

export interface Move {
  from: number;
  to: number;
}

export interface Played extends Move {
  /** What stood on `to`, 0 for nothing. */
  took: number;
}

/**
 * How a game ended: a Chalice taken, a side left with only its Chalice, a side that
 * couldn't move, 30 moves each without a capture (more pieces wins), or resigning.
 */
export type Ending = 'chalice' | 'bare' | 'stuck' | 'quiet' | 'resigned';

export interface Game {
  v: 1;
  dims: Dims;
  board: number[];
  turn: Side;
  /** Moves played so far, both sides. */
  history: Played[];
  /** Moves since the last capture. */
  quiet: number;
  opponent: Opponent;
  /** Your side, against the computer. */
  you: Side;
  over: { winner: Side | 0; why: Ending } | null;
  /** A random number, so a finished game is counted once. */
  id: number;
}

/** After 30 moves each without a capture, the side with more pieces wins. */
export const QUIET_LIMIT = 60;

export function newGame({ dims, opponent, you, id }: { dims: Dims; opponent: Opponent; you: Side; id: number }): Game {
  return { v: 1, dims, board: startBoard(dims), turn: GOLD, history: [], quiet: 0, opponent, you, over: null, id };
}

/** Every move the side to play has (pseudo-legal: there's no check, so these are all). */
export function movesFor(dims: Dims, board: ArrayLike<number>, side: Side): Move[] {
  const g = geometry(dims);
  const out: Move[] = [];
  const k = side === GOLD ? 0 : 1;
  for (let from = 0; from < g.cells; from++) {
    const p = board[from]!;
    if (p === 0 || (p > 0 ? 1 : -1) !== side) continue;
    pieceMoves(g, board, from, p, k, (to) => out.push({ from, to }));
  }
  return out;
}

/** The squares the piece on `from` can move to. */
export function targets(dims: Dims, board: ArrayLike<number>, from: number): number[] {
  const p = board[from]!;
  if (!p) return [];
  const out: number[] = [];
  pieceMoves(geometry(dims), board, from, p, p > 0 ? 0 : 1, (to) => out.push(to));
  return out;
}

function pieceMoves(g: Geometry, board: ArrayLike<number>, from: number, p: number, k: 0 | 1, push: (to: number) => void) {
  const kind = Math.abs(p);
  const mine = (q: number) => q !== 0 && q > 0 === p > 0;
  const slide = (rays: number[][]) => {
    for (const r of rays)
      for (const to of r) {
        const q = board[to]!;
        if (q === 0) push(to);
        else {
          if (!mine(q)) push(to);
          break;
        }
      }
  };
  const jump = (list: number[]) => {
    for (const to of list) if (!mine(board[to]!)) push(to);
  };
  if (kind === TOWER) slide(g.towerRays[from]!);
  else if (kind === SEER) slide(g.seerRays[from]!);
  else if (kind === LEAPER) jump(g.leaps[from]!);
  else if (kind === CHALICE) jump(g.steps[from]!);
  else {
    for (const to of g.squireSteps[k][from]!) if (board[to] === 0) push(to);
    for (const to of g.squireTakes[k][from]!) {
      const q = board[to]!;
      if (q !== 0 && !mine(q)) push(to);
    }
  }
}

/** Whether a piece of `by` could take what stands on `cell` next move. */
export function attacked(dims: Dims, board: ArrayLike<number>, cell: number, by: Side): boolean {
  const g = geometry(dims);
  const is = (q: number, kind: number) => q === kind * by;
  for (const r of g.towerRays[cell]!)
    for (const at of r) {
      const q = board[at]!;
      if (q === 0) continue;
      if (is(q, TOWER)) return true;
      break;
    }
  for (const r of g.seerRays[cell]!)
    for (const at of r) {
      const q = board[at]!;
      if (q === 0) continue;
      if (is(q, SEER)) return true;
      break;
    }
  for (const at of g.leaps[cell]!) if (is(board[at]!, LEAPER)) return true;
  for (const at of g.steps[cell]!) if (is(board[at]!, CHALICE)) return true;
  for (const at of g.squireThreats[by === GOLD ? 0 : 1][cell]!) if (is(board[at]!, SQUIRE)) return true;
  return false;
}

/** The pieces of `by` that could take what stands on `cell` next move. */
export function attackers(dims: Dims, board: ArrayLike<number>, cell: number, by: Side): number[] {
  return movesFor(dims, board, by)
    .filter((m) => m.to === cell)
    .map((m) => m.from);
}

export const chaliceOf = (board: ArrayLike<number>, side: Side) => Array.prototype.indexOf.call(board, CHALICE * side) as number;

/** Whether, after `move`, the other side could take the mover's Chalice. */
export function leavesChaliceOpen(game: Pick<Game, 'dims' | 'board'>, move: Move): boolean {
  const p = game.board[move.from]!;
  if (!p) return false;
  const side = sideOf(p);
  const b = game.board.slice();
  b[move.to] = p;
  b[move.from] = 0;
  const c = chaliceOf(b, side);
  return c >= 0 && attacked(game.dims, b, c, (-side) as Side);
}

export function isLegal(game: Game, move: Move): boolean {
  if (game.over) return false;
  const p = game.board[move.from];
  if (!p || sideOf(p) !== game.turn) return false;
  return targets(game.dims, game.board, move.from).includes(move.to);
}

/** Plays a move (it must be legal) and returns the game after it. */
export function play(game: Game, move: Move): Game {
  if (!isLegal(game, move)) throw new Error('Not a legal move');
  const board = game.board.slice();
  const took = board[move.to]!;
  board[move.to] = board[move.from]!;
  board[move.from] = 0;
  const next: Game = {
    ...game,
    board,
    turn: (-game.turn) as Side,
    history: [...game.history, { from: move.from, to: move.to, took }],
    quiet: took ? 0 : game.quiet + 1,
  };
  next.over = ending(next);
  return next;
}

/** Why the game is over, if it is, for the side now to play. */
function ending(g: Game): Game['over'] {
  const last = g.history[g.history.length - 1];
  if (last && Math.abs(last.took) === CHALICE) return { winner: sideOf(g.board[last.to]!), why: 'chalice' };
  const count = pieceCount(g.board);
  if (last?.took && count[g.turn === GOLD ? 0 : 1] === 1) return { winner: (-g.turn) as Side, why: 'bare' };
  if (movesFor(g.dims, g.board, g.turn).length === 0) return { winner: (-g.turn) as Side, why: 'stuck' };
  if (g.quiet >= QUIET_LIMIT) return { winner: count[0] > count[1] ? GOLD : count[1] > count[0] ? GARNET : 0, why: 'quiet' };
  return null;
}

/** How many pieces each side has, Chalice included: [Gold, Garnet]. */
export function pieceCount(board: ArrayLike<number>): [number, number] {
  let gold = 0;
  let garnet = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i]! > 0) gold++;
    else if (board[i]! < 0) garnet++;
  }
  return [gold, garnet];
}

export function resign(game: Game, side: Side): Game {
  if (game.over) return game;
  return { ...game, over: { winner: (-side) as Side, why: 'resigned' } };
}

/** Takes back the last move (or, against the computer, back to your last turn). */
export function undo(game: Game): Game {
  let g = game;
  const back = () => {
    const last = g.history[g.history.length - 1];
    if (!last) return false;
    const board = g.board.slice();
    board[last.from] = board[last.to]!;
    board[last.to] = last.took;
    const history = g.history.slice(0, -1);
    let quiet = 0;
    for (let i = history.length - 1; i >= 0 && !history[i]!.took; i--) quiet++;
    g = { ...g, board, history, turn: (-g.turn) as Side, quiet, over: null };
    return true;
  };
  if (!back()) return game;
  if (g.opponent !== 'friend') while (g.turn !== g.you && back());
  return g;
}

export const canUndo = (g: Game) => (g.opponent === 'friend' ? g.history.length > 0 : g.history.some((_, i) => (i % 2 === 0 ? GOLD : GARNET) === g.you));

/** What's been taken from each side so far. */
export function captured(g: Game): { gold: number[]; garnet: number[] } {
  const gold: number[] = [];
  const garnet: number[] = [];
  for (const m of g.history) if (m.took) (m.took > 0 ? gold : garnet).push(Math.abs(m.took));
  return { gold, garnet };
}

/** Reads a saved game back, or null if it isn't one. */
export function isGame(x: unknown): x is Game {
  if (!x || typeof x !== 'object') return false;
  const g = x as Partial<Game>;
  if (g.v !== 1 || !DIMS.includes(g.dims as Dims)) return false;
  const geo = geometry(g.dims as Dims);
  if (!Array.isArray(g.board) || g.board.length !== geo.cells) return false;
  if (!g.board.every((p) => Number.isInteger(p) && Math.abs(p) <= CHALICE)) return false;
  if (g.turn !== GOLD && g.turn !== GARNET) return false;
  if (g.you !== GOLD && g.you !== GARNET) return false;
  if (g.opponent !== 'friend' && !LEVELS.includes(g.opponent as Level)) return false;
  if (!Array.isArray(g.history) || !g.history.every((m) => m && Number.isInteger(m.from) && Number.isInteger(m.to) && Number.isInteger(m.took) && m.from >= 0 && m.from < geo.cells && m.to >= 0 && m.to < geo.cells))
    return false;
  if (typeof g.quiet !== 'number' || typeof g.id !== 'number') return false;
  if (g.over !== null && (typeof g.over !== 'object' || ![1, -1, 0].includes(g.over.winner as number))) return false;
  return true;
}

/** A square's name: its coordinates, 1-based, like "2·1·3·1". */
export function squareName(dims: Dims, cell: number): string {
  return geometry(dims)
    .coords[cell]!.map((v) => v + 1)
    .join('·');
}
