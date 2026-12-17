/**
 * Chalice's computer player. No React.
 *
 * A plain look-ahead: it tries its moves, your replies to each, and so on to a depth set
 * by the level, then follows captures a little further so it doesn't stop looking in the
 * middle of a trade. A position is worth the pieces on it, plus a little for Squires that
 * have walked out and officers near the middle. Easy looks one move ahead and shakes its
 * scores up; Normal looks two; Hard three, within a budget of positions so a big board
 * never keeps you waiting long.
 */
import { CHALICE, SQUIRE, geometry, pieceCount, movesFor, type Dims, type Game, type Level, type Move, type Side } from './rules';

const VALUE = [0, 1, 3, 4, 5, 1000];
const WIN = 100_000;

const SETTINGS: Record<Level, { depth: number; budget: number; noise: number }> = {
  easy: { depth: 1, budget: 12_000, noise: 1.6 },
  normal: { depth: 2, budget: 40_000, noise: 0.2 },
  hard: { depth: 3, budget: 80_000, noise: 0 },
};

/** A seeded random number, 0 to 1, so tests can repeat a game. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 2 ** 32;
  };
}

/** Per board size, what each piece is worth on each square, for Gold (Garnet's is mirrored). */
const tables = new Map<Dims, number[][]>();

function table(dims: Dims): number[][] {
  const known = tables.get(dims);
  if (known) return known;
  const g = geometry(dims);
  const mid = (g.side - 1) / 2;
  const t = VALUE.map((value, kind) =>
    g.coords.map((c) => {
      if (kind === SQUIRE) return value + c.reduce((a, x) => a + x, 0) * 0.04; // how far it has walked
      if (kind === CHALICE || kind === 0) return value;
      const off = c.reduce((a, x) => a + Math.abs(x - mid), 0);
      return value + 0.25 - (off / (dims * mid)) * 0.25; // near the middle
    }),
  );
  tables.set(dims, t);
  return t;
}

/**
 * How good the position is for Gold (positive) or Garnet (negative): the pieces and where
 * they stand, and a little for officers closing in on the enemy Chalice.
 */
export function evaluate(dims: Dims, board: ArrayLike<number>): number {
  const g = geometry(dims);
  const t = table(dims);
  const last = board.length - 1;
  let score = 0;
  let gold = -1;
  let garnet = -1;
  for (let i = 0; i <= last; i++) {
    const p = board[i]!;
    if (p > 0) {
      score += t[p]![i]!;
      if (p === CHALICE) gold = i;
    } else if (p < 0) {
      score -= t[-p]![last - i]!;
      if (p === -CHALICE) garnet = i;
    }
  }
  if (gold < 0 || garnet < 0) return score;
  const far = dims * (g.side - 1);
  const kg = g.coords[gold]!;
  const kr = g.coords[garnet]!;
  for (let i = 0; i <= last; i++) {
    const p = board[i]!;
    if (p === 0 || p === CHALICE || p === -CHALICE || p === SQUIRE || p === -SQUIRE) continue;
    const c = g.coords[i]!;
    const k = p > 0 ? kr : kg;
    let d = 0;
    for (let a = 0; a < dims; a++) d += Math.abs(c[a]! - k[a]!);
    score += (p > 0 ? 1 : -1) * 0.06 * (1 - d / far);
  }
  return score;
}

interface Search {
  dims: Dims;
  board: number[];
  /** Pieces left: [Gold, Garnet]. Down to a bare Chalice loses. */
  count: [number, number];
  nodes: number;
  budget: number;
  out: boolean;
}

/** Captures first, biggest piece taken by the smallest piece. */
function order(board: number[], moves: Move[]): Move[] {
  return moves
    .map((m) => ({ m, k: board[m.to] ? Math.abs(board[m.to]!) * 10 - Math.abs(board[m.from]!) : -100 }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.m);
}

function make(s: Search, m: Move): number {
  const took = s.board[m.to]!;
  if (took) s.count[took > 0 ? 0 : 1]--;
  s.board[m.to] = s.board[m.from]!;
  s.board[m.from] = 0;
  return took;
}
function unmake(s: Search, m: Move, took: number) {
  if (took) s.count[took > 0 ? 0 : 1]++;
  s.board[m.from] = s.board[m.to]!;
  s.board[m.to] = took;
}

/** Whether the move just made, which took `took`, won the game. */
const won = (s: Search, took: number) => took !== 0 && (Math.abs(took) === CHALICE || s.count[took > 0 ? 0 : 1] === 1);

/** Scores for the side to play (`side`), looking `depth` moves on. */
function negamax(s: Search, side: Side, depth: number, alpha: number, beta: number, ply: number): number {
  s.nodes++;
  if (s.nodes > s.budget) s.out = true;
  if (depth <= 0 || s.out) return quiesce(s, side, alpha, beta, 3);
  const moves = movesFor(s.dims, s.board, side);
  if (moves.length === 0) return -WIN + ply;
  let best = -Infinity;
  for (const m of order(s.board, moves)) {
    const took = make(s, m);
    const v = won(s, took) ? WIN - ply : -negamax(s, (-side) as Side, depth - 1, -beta, -alpha, ply + 1);
    unmake(s, m, took);
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta || s.out) break;
  }
  return best;
}

/** Plays on captures only, until things are quiet. */
function quiesce(s: Search, side: Side, alpha: number, beta: number, left: number): number {
  s.nodes++;
  const stand = side * evaluate(s.dims, s.board);
  if (left <= 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const caps = order(
    s.board,
    movesFor(s.dims, s.board, side).filter((m) => s.board[m.to] !== 0),
  );
  for (const m of caps) {
    const took = make(s, m);
    const v = won(s, took) ? WIN : -quiesce(s, (-side) as Side, -beta, -alpha, left - 1);
    unmake(s, m, took);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

/** The computer's move for the side to play, or null if it has none. */
export function bestMove(game: Pick<Game, 'dims' | 'board' | 'turn'>, level: Level, random: () => number = Math.random): Move | null {
  const { depth, budget, noise } = SETTINGS[level];
  const side = game.turn;
  const moves = movesFor(game.dims, game.board, side);
  if (moves.length === 0) return null;
  // Win whenever it can.
  const left = pieceCount(game.board)[side === 1 ? 1 : 0];
  const win = moves.find((m) => game.board[m.to] === -side * CHALICE) ?? (left === 2 ? moves.find((m) => game.board[m.to] !== 0) : undefined);
  if (win) return win;

  const s: Search = { dims: game.dims, board: game.board.slice(), count: pieceCount(game.board), nodes: 0, budget, out: false };
  let chosen: Move = moves[Math.floor(random() * moves.length)]!;
  // Deepen one level at a time, keeping the last level that finished.
  for (let d = 1; d <= depth; d++) {
    s.out = false;
    s.nodes = 0;
    let best = -Infinity;
    let pick: Move | null = null;
    const ordered = order(s.board, moves);
    for (const m of ordered) {
      const took = make(s, m);
      // A move can only beat the best so far by the noise, so look no harder than that.
      let v = won(s, took) ? WIN : -negamax(s, (-side) as Side, d - 1, -Infinity, -(best - 2 * noise), 1);
      unmake(s, m, took);
      if (s.out) break;
      v += (random() - 0.5) * noise * 2;
      if (v > best) {
        best = v;
        pick = m;
      }
    }
    if (s.out && d > 1) break;
    if (pick) chosen = pick;
    if (s.out) break;
  }
  return chosen;
}
