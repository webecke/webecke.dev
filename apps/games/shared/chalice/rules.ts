/**
 * Chalice: real chess on a board of 3, 4 or 5 dimensions. No React.
 *
 * The rules follow the chess variants people have played with more dimensions:
 *
 * - 3D is Raumschach ("space chess"), Ferdinand Maack's game from 1907: a 5×5×5 cube,
 *   ten pieces and ten pawns a side, set up on the two levels nearest each player. We
 *   play it without Raumschach's extra piece, the unicorn (it slides through the corners
 *   of the cubes); here the queen keeps those lines, and bishops stand where the
 *   unicorns did.
 * - 4D uses the 4×4×4×4 board of Joe Joyce's Hyperchess and Ben Reiniger's TessChess
 *   (256 squares, sixteen pieces and sixteen pawns a side).
 * - 5D isn't a game anyone has written down for real, so it's the same rules again on a
 *   4×4×4×4×4 board (1024 squares, 32 pieces and 32 pawns a side).
 *
 * A square is a list of coordinates, one per direction (axis): X, Y, Z, W, V. X runs
 * across the board as in ordinary chess; every other direction is a way forward. The
 * pieces move as their chess selves, counted by how many coordinates a move changes, as
 * Raumschach does:
 *
 * - Rook: slides any distance along one direction.
 * - Bishop: slides diagonally, along two directions at once the same distance. It keeps
 *   to its colour, as in chess.
 * - Queen: slides any distance in any straight line, along any number of directions at
 *   once (the same distance in each).
 * - King: one step in any of those lines.
 * - Knight: jumps 2 along one direction and 1 along another.
 * - Pawn: steps one square forward along any forward direction (not X), and takes one
 *   square forward and one to the side (along X), as in Raumschach. No double first step,
 *   so no en passant; no castling either, as in Raumschach. A pawn that reaches the row
 *   the enemy king starts on (the far end of every forward direction, as TessChess has
 *   it) becomes a queen.
 *
 * Gold plays the white pieces' part and moves first; Garnet starts at the far end of every
 * forward direction, across from Gold (X isn't flipped, so the kings face each other).
 * Check, checkmate and stalemate are as in chess. A game is also drawn with only the two
 * kings left, after 50 moves each without a capture or a pawn move, or when the same
 * position comes round a third time.
 */

export const DIMS = [3, 4, 5] as const;
export type Dims = (typeof DIMS)[number];

/** Squares along each direction. */
export const SIDE: Record<Dims, number> = { 3: 5, 4: 4, 5: 4 };

export const DIM_INFO: Record<Dims, { name: string; blurb: string; source: string }> = {
  3: { name: '3D', blurb: 'Raumschach: five 5×5 boards stacked into a cube. 125 squares, 20 pieces a side.', source: 'Raumschach, Ferdinand Maack, 1907' },
  4: { name: '4D', blurb: 'Four 4×4×4 cubes side by side: 256 squares, 32 pieces a side.', source: 'the 4×4×4×4 board of Hyperchess and TessChess' },
  5: { name: '5D', blurb: 'Four 4D boards: 1024 squares, 64 pieces a side. The same rules, one more direction.', source: 'the same rules carried one direction further' },
};

/** Gold (moves first) is 1, Garnet is -1. */
export type Side = 1 | -1;
export const GOLD: Side = 1;
export const GARNET: Side = -1;
export const sideName = (s: Side) => (s === GOLD ? 'Gold' : 'Garnet');

export const KINDS = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'] as const;
export type Kind = (typeof KINDS)[number];

/** A square's piece: 0 for none, else its kind's number (1–6) times its side. */
export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export const kindOf = (p: number): Kind => KINDS[Math.abs(p) - 1]!;
export const sideOf = (p: number): Side => (p > 0 ? GOLD : GARNET);

export const KIND_INFO: Record<Kind, { name: string; moves: string }> = {
  king: { name: 'King', moves: 'One step in any direction, straight or diagonal, even through corners. Checkmate it to win.' },
  queen: { name: 'Queen', moves: 'Slides any distance in any straight line: along one direction, or several at once the same distance.' },
  rook: { name: 'Rook', moves: 'Slides any distance along one direction.' },
  bishop: { name: 'Bishop', moves: 'Slides diagonally: along two directions at once, the same distance in each.' },
  knight: { name: 'Knight', moves: 'Jumps 2 along one direction and 1 along another, over anything.' },
  pawn: { name: 'Pawn', moves: 'Steps 1 forward along any direction but X. Takes 1 forward and 1 along X. Becomes a queen on the enemy king’s row.' },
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
  /** Per square: every straight line out of it (nearest square first)… */
  rays: number[][][];
  /** …and how many directions each line changes at once (1 a rook's, 2 a bishop's). */
  rayAxes: number[][];
  /** Per square: the knight's squares. */
  leaps: number[][];
  /** Per side (0 Gold, 1 Garnet) and square: where a pawn there steps, and where it takes. */
  pawnSteps: [number[][], number[][]];
  pawnTakes: [number[][], number[][]];
  /** Per side and square: the squares a pawn of that side would take it from. */
  pawnThreats: [number[][], number[][]];
  /** Per side and square: whether a pawn of that side there becomes a queen. */
  promotes: [boolean[], boolean[]];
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
  const last = side - 1;

  // Every direction: each coordinate goes down, stays or goes up by 1 (not all staying).
  const dirs: number[][] = [];
  for (let n = 0; n < 3 ** dims; n++) {
    const d = Array.from({ length: dims }, (_, a) => (Math.floor(n / 3 ** a) % 3) - 1);
    if (d.some((v) => v !== 0)) dirs.push(d);
  }
  // Rooks' lines first, then bishops', then the rest: the order moves are listed in.
  const changed = (d: number[]) => d.filter((v) => v !== 0).length;
  dirs.sort((a, b) => changed(a) - changed(b));

  const walk = (i: number, d: number[], max: number) => {
    const out: number[] = [];
    const c = coords[i]!.slice();
    for (let k = 0; k < max; k++) {
      for (let a = 0; a < dims; a++) c[a]! += d[a]!;
      if (!inside(c)) break;
      out.push(index(c));
    }
    return out;
  };

  const rays: number[][][] = [];
  const rayAxes: number[][] = [];
  const leaps: number[][] = [];
  const lines: number[][][] = [];
  const pawnSteps: [number[][], number[][]] = [[], []];
  const pawnTakes: [number[][], number[][]] = [[], []];
  const promotes: [boolean[], boolean[]] = [[], []];
  for (let i = 0; i < cells; i++) {
    const r: number[][] = [];
    const ra: number[] = [];
    for (const d of dirs) {
      const cellsOut = walk(i, d, last);
      if (cellsOut.length) {
        r.push(cellsOut);
        ra.push(changed(d));
      }
    }
    rays.push(r);
    rayAxes.push(ra);
    const l: number[] = [];
    for (let a = 0; a < dims; a++)
      for (let b = 0; b < dims; b++) {
        if (a === b) continue;
        for (const da of [2, -2])
          for (const db of [1, -1]) {
            const d = new Array<number>(dims).fill(0);
            d[a] = da;
            d[b] = db;
            l.push(...walk(i, d, 1));
          }
      }
    leaps.push(l);
    lines.push(
      Array.from({ length: dims }, (_, a) => {
        const out: number[] = [];
        for (let v = 0; v < side; v++) if (v !== coords[i]![a]) out.push(index(coords[i]!.map((x, k) => (k === a ? v : x))));
        return out;
      }),
    );
    for (const [k, dir] of [
      [0, 1],
      [1, -1],
    ] as const) {
      const steps: number[] = [];
      const takes: number[] = [];
      for (let f = 1; f < dims; f++) {
        const d = new Array<number>(dims).fill(0);
        d[f] = dir;
        steps.push(...walk(i, d, 1));
        for (const x of [-1, 1]) takes.push(...walk(i, d.map((v, a) => (a === 0 ? x : v)), 1));
      }
      pawnSteps[k].push(steps);
      pawnTakes[k].push(takes);
      promotes[k].push(coords[i]!.every((v, a) => a === 0 || v === (dir === 1 ? last : 0)));
    }
  }
  const pawnThreats: [number[][], number[][]] = [
    Array.from({ length: cells }, () => [] as number[]),
    Array.from({ length: cells }, () => [] as number[]),
  ];
  for (const k of [0, 1] as const) for (let i = 0; i < cells; i++) for (const to of pawnTakes[k][i]!) pawnThreats[k][to]!.push(i);

  const g: Geometry = { dims, side, cells, stride, coords, rays, rayAxes, leaps, pawnSteps, pawnTakes, pawnThreats, promotes, lines };
  geometries.set(dims, g);
  return g;
}

/* ---------- Setting up ---------- */

const LETTER: Record<string, number> = { P: PAWN, N: KNIGHT, B: BISHOP, R: ROOK, Q: QUEEN, K: KING };

/**
 * Each side's back rows, along X. A row's place is its coordinates on the forward
 * directions after Y (Z, W, V), each 0 or 1: the row with no 1s holds the king, and the
 * pattern for a row is picked by how many 1s it has. In 3D that's Raumschach's two levels.
 */
export const ROWS: Record<Dims, string[]> = {
  3: ['RNKNR', 'BBQBB'],
  4: ['RQKR', 'NBBN', 'RNNR'],
  5: ['RQKR', 'NBBN', 'RNNR', 'BNNB'],
};

/**
 * The pieces at the start. Gold's camp is where every forward coordinate (all but X) is 0
 * or 1: pieces where Y is 0, pawns in front of them where Y is 1. Garnet's mirrors it at
 * the far end of every forward direction.
 */
export function startBoard(dims: Dims): number[] {
  const g = geometry(dims);
  const board = new Array<number>(g.cells).fill(0);
  const last = g.side - 1;
  for (let i = 0; i < g.cells; i++) {
    const c = g.coords[i]!;
    if (c.some((v, a) => a > 0 && v > 1)) continue;
    const ones = c.slice(2).filter((v) => v === 1).length;
    const piece = c[1] === 1 ? PAWN : LETTER[ROWS[dims][ones]![c[0]!]!]!;
    board[i] = piece;
    const mirror = c.map((v, a) => (a === 0 ? v : last - v));
    board[mirror.reduce((s, v, a) => s + v * g.stride[a]!, 0)] = -piece;
  }
  return board;
}

/* ---------- Moves ---------- */

export interface Move {
  from: number;
  to: number;
}

export interface Played extends Move {
  /** What stood on `to`, 0 for nothing. */
  took: number;
  /** Whether a pawn became a queen. */
  promo: boolean;
}

/** Every move the pieces of `side` could make, before asking whether it leaves their king in check. */
export function pseudoMoves(dims: Dims, board: ArrayLike<number>, side: Side): Move[] {
  const g = geometry(dims);
  const out: Move[] = [];
  for (let from = 0; from < g.cells; from++) {
    const p = board[from]!;
    if (p === 0 || (p > 0 ? 1 : -1) !== side) continue;
    pieceMoves(g, board, from, p, (to) => out.push({ from, to }));
  }
  return out;
}

/** The squares the piece on `from` could reach, before asking about check. */
export function reach(dims: Dims, board: ArrayLike<number>, from: number): number[] {
  const p = board[from]!;
  if (!p) return [];
  const out: number[] = [];
  pieceMoves(geometry(dims), board, from, p, (to) => out.push(to));
  return out;
}

function pieceMoves(g: Geometry, board: ArrayLike<number>, from: number, p: number, push: (to: number) => void) {
  const kind = Math.abs(p);
  const gold = p > 0;
  if (kind === PAWN) {
    const k = gold ? 0 : 1;
    for (const to of g.pawnSteps[k][from]!) if (board[to] === 0) push(to);
    for (const to of g.pawnTakes[k][from]!) {
      const q = board[to]!;
      if (q !== 0 && q > 0 !== gold) push(to);
    }
    return;
  }
  if (kind === KNIGHT) {
    for (const to of g.leaps[from]!) {
      const q = board[to]!;
      if (q === 0 || q > 0 !== gold) push(to);
    }
    return;
  }
  const rays = g.rays[from]!;
  const axes = g.rayAxes[from]!;
  for (let r = 0; r < rays.length; r++) {
    const n = axes[r]!;
    if ((kind === ROOK && n !== 1) || (kind === BISHOP && n !== 2)) continue;
    const ray = rays[r]!;
    const len = kind === KING ? 1 : ray.length;
    for (let s = 0; s < len; s++) {
      const to = ray[s]!;
      const q = board[to]!;
      if (q === 0) push(to);
      else {
        if (q > 0 !== gold) push(to);
        break;
      }
    }
  }
}

/** Whether a piece of `by` attacks `cell` (could take there, if it were the enemy's). */
export function attacked(dims: Dims, board: ArrayLike<number>, cell: number, by: Side): boolean {
  const g = geometry(dims);
  const rays = g.rays[cell]!;
  const axes = g.rayAxes[cell]!;
  for (let r = 0; r < rays.length; r++) {
    const ray = rays[r]!;
    for (let s = 0; s < ray.length; s++) {
      const q = board[ray[s]!]!;
      if (q === 0) continue;
      if ((q > 0 ? 1 : -1) === by) {
        const kind = q * by;
        const n = axes[r]!;
        if (kind === QUEEN || (kind === ROOK && n === 1) || (kind === BISHOP && n === 2) || (kind === KING && s === 0)) return true;
      }
      break;
    }
  }
  for (const at of g.leaps[cell]!) if (board[at] === KNIGHT * by) return true;
  for (const at of g.pawnThreats[by === GOLD ? 0 : 1][cell]!) if (board[at] === PAWN * by) return true;
  return false;
}

export const kingOf = (board: ArrayLike<number>, side: Side) => Array.prototype.indexOf.call(board, KING * side) as number;

/** Whether `side`'s king is attacked. */
export function inCheck(dims: Dims, board: ArrayLike<number>, side: Side): boolean {
  const k = kingOf(board, side);
  return k >= 0 && attacked(dims, board, k, (-side) as Side);
}

/** The pieces of `by` that attack `cell`. */
export function attackers(dims: Dims, board: ArrayLike<number>, cell: number, by: Side): number[] {
  const b = Array.from(board);
  // Put an enemy piece there, so pawns count as attacking it.
  if (b[cell] === 0 || sideOf(b[cell]!) === by) b[cell] = -by * PAWN;
  return pseudoMoves(dims, b, by)
    .filter((m) => m.to === cell)
    .map((m) => m.from);
}

/** Makes a move on `board` in place, and returns what it took and whether a pawn became a queen. */
export function apply(g: Geometry, board: number[], m: Move): { took: number; promo: boolean } {
  const p = board[m.from]!;
  const took = board[m.to]!;
  const promo = (p === PAWN && g.promotes[0][m.to]!) || (p === -PAWN && g.promotes[1][m.to]!);
  board[m.to] = promo ? QUEEN * Math.sign(p) : p;
  board[m.from] = 0;
  return { took, promo };
}

/** Takes a move made by `apply` back. */
export function unapply(board: number[], m: Move, took: number, promo: boolean) {
  const p = board[m.to]!;
  board[m.from] = promo ? PAWN * Math.sign(p) : p;
  board[m.to] = took;
}

/** Every legal move of `side`: the ones that don't leave its own king in check. */
export function legalMoves(dims: Dims, board: ArrayLike<number>, side: Side): Move[] {
  const g = geometry(dims);
  const b = Array.from(board);
  return pseudoMoves(dims, b, side).filter((m) => {
    const { took, promo } = apply(g, b, m);
    const ok = !inCheck(dims, b, side);
    unapply(b, m, took, promo);
    return ok;
  });
}

/** Where the piece on `from` can legally go, if it's that side's turn. */
export function targets(dims: Dims, board: ArrayLike<number>, from: number): number[] {
  const p = board[from]!;
  if (!p) return [];
  const g = geometry(dims);
  const side = sideOf(p);
  const b = Array.from(board);
  return reach(dims, b, from).filter((to) => {
    const m = { from, to };
    const { took, promo } = apply(g, b, m);
    const ok = !inCheck(dims, b, side);
    unapply(b, m, took, promo);
    return ok;
  });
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

/** How a game ended. */
export type Ending = 'checkmate' | 'stalemate' | 'fifty' | 'repetition' | 'kings' | 'resigned';

export interface Game {
  v: 2;
  dims: Dims;
  board: number[];
  turn: Side;
  /** Moves played so far, both sides. */
  history: Played[];
  /** Moves (by either side) since the last capture or pawn move. */
  quiet: number;
  /** The positions since the last capture or pawn move, as numbers, for repetitions. */
  seen: number[];
  opponent: Opponent;
  /** Your side, against the computer. */
  you: Side;
  over: { winner: Side | 0; why: Ending } | null;
  /** A random number, so a finished game is counted once. */
  id: number;
}

/** 50 moves each without a capture or a pawn move is a draw. */
export const QUIET_LIMIT = 100;

/** A position as a number: the board and whose turn it is. */
export function positionKey(board: ArrayLike<number>, turn: Side): number {
  let h = turn === GOLD ? 0x811c9dc5 : 0x01000193;
  for (let i = 0; i < board.length; i++) {
    h ^= board[i]! + 7;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function newGame({ dims, opponent, you, id }: { dims: Dims; opponent: Opponent; you: Side; id: number }): Game {
  const board = startBoard(dims);
  return { v: 2, dims, board, turn: GOLD, history: [], quiet: 0, seen: [positionKey(board, GOLD)], opponent, you, over: null, id };
}

export function isLegal(game: Game, move: Move): boolean {
  if (game.over) return false;
  const p = game.board[move.from];
  if (!p || sideOf(p) !== game.turn) return false;
  return targets(game.dims, game.board, move.from).includes(move.to);
}

/** Plays a move without checking it, and without asking whether the game is over. */
function step(game: Game, move: Move): Game {
  const board = game.board.slice();
  const mover = board[move.from]!;
  const { took, promo } = apply(geometry(game.dims), board, move);
  const turn = (-game.turn) as Side;
  const reset = took !== 0 || Math.abs(mover) === PAWN;
  const key = positionKey(board, turn);
  return {
    ...game,
    board,
    turn,
    history: [...game.history, { from: move.from, to: move.to, took, promo }],
    quiet: reset ? 0 : game.quiet + 1,
    seen: reset ? [key] : [...game.seen, key],
    over: null,
  };
}

/** Plays a move (it must be legal) and returns the game after it. */
export function play(game: Game, move: Move): Game {
  if (!isLegal(game, move)) throw new Error('Not a legal move');
  const next = step(game, move);
  next.over = ending(next);
  return next;
}

/** Why the game is over, if it is, for the side now to play. */
export function ending(g: Pick<Game, 'dims' | 'board' | 'turn' | 'quiet' | 'seen'>): Game['over'] {
  if (legalMoves(g.dims, g.board, g.turn).length === 0)
    return inCheck(g.dims, g.board, g.turn) ? { winner: (-g.turn) as Side, why: 'checkmate' } : { winner: 0, why: 'stalemate' };
  if (g.board.every((p) => p === 0 || Math.abs(p) === KING)) return { winner: 0, why: 'kings' };
  if (g.quiet >= QUIET_LIMIT) return { winner: 0, why: 'fifty' };
  const now = g.seen[g.seen.length - 1];
  if (g.seen.filter((k) => k === now).length >= 3) return { winner: 0, why: 'repetition' };
  return null;
}

export function resign(game: Game, side: Side): Game {
  if (game.over) return game;
  return { ...game, over: { winner: (-side) as Side, why: 'resigned' } };
}

/** Plays the game again from the start, up to `moves` moves in. */
function replay(game: Game, moves: number): Game {
  let g = newGame({ dims: game.dims, opponent: game.opponent, you: game.you, id: game.id });
  for (const m of game.history.slice(0, moves)) g = step(g, m);
  return g;
}

/** Takes back the last move (or, against the computer, back to your last turn). */
export function undo(game: Game): Game {
  let n = game.history.length;
  if (n === 0) return game;
  n--;
  if (game.opponent !== 'friend') while (n > 0 && (n % 2 === 0 ? GOLD : GARNET) !== game.you) n--;
  if (game.opponent !== 'friend' && (n % 2 === 0 ? GOLD : GARNET) !== game.you) return game;
  return replay(game, n);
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
  if (g.v !== 2 || !DIMS.includes(g.dims as Dims)) return false;
  const geo = geometry(g.dims as Dims);
  if (!Array.isArray(g.board) || g.board.length !== geo.cells) return false;
  if (!g.board.every((p) => Number.isInteger(p) && Math.abs(p) <= KING)) return false;
  if (g.board.filter((p) => p === KING).length !== 1 || g.board.filter((p) => p === -KING).length !== 1) return false;
  if (g.turn !== GOLD && g.turn !== GARNET) return false;
  if (g.you !== GOLD && g.you !== GARNET) return false;
  if (g.opponent !== 'friend' && !LEVELS.includes(g.opponent as Level)) return false;
  const cellOk = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < geo.cells;
  if (!Array.isArray(g.history) || !g.history.every((m) => m && cellOk(m.from) && cellOk(m.to) && Number.isInteger(m.took) && typeof m.promo === 'boolean')) return false;
  if (typeof g.quiet !== 'number' || typeof g.id !== 'number') return false;
  if (!Array.isArray(g.seen) || !g.seen.every((k) => Number.isInteger(k))) return false;
  if (g.over !== null && (typeof g.over !== 'object' || ![1, -1, 0].includes(g.over.winner as number))) return false;
  return true;
}

/** A square's name: its coordinates, 1-based, like "2·1·3·1". */
export function squareName(dims: Dims, cell: number): string {
  return geometry(dims)
    .coords[cell]!.map((v) => v + 1)
    .join('·');
}
