/**
 * Chalice's computer player. No React.
 *
 * A plain look-ahead: it tries its moves, your replies to each, and so on to a depth set
 * by the level, then follows captures a little further so it doesn't stop looking in the
 * middle of a trade. Inside the search it doesn't sort out check move by move: a move
 * that lets the king be taken scores as lost, which comes to the same thing and is much
 * faster. A position is worth its pieces, plus a little for pawns that have walked
 * forward and pieces near the middle. Easy looks one move ahead and shakes its scores up;
 * Normal looks two; Hard three, within a budget of positions so a big board never keeps
 * you waiting long.
 */
import { KING, PAWN, apply, geometry, inCheck, legalMoves, pseudoMoves, unapply, type Dims, type Game, type Level, type Move, type Side } from './rules';

/** What each piece is worth, by its number: pawn, knight, bishop, rook, queen, king. */
const VALUE = [0, 1, 3, 3.5, 5, 9.5, 0];
const WIN = 100_000;

const SETTINGS: Record<Level, { depth: number; budget: number; noise: number }> = {
  easy: { depth: 1, budget: 6_000, noise: 1.6 },
  normal: { depth: 2, budget: 20_000, noise: 0.2 },
  hard: { depth: 3, budget: 45_000, noise: 0 },
};

/** Each position costs more to look at on a bigger board, so the budget shrinks with it. */
const BUDGET_SCALE: Record<Dims, number> = { 3: 1, 4: 1, 5: 0.3 };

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

/** Per board size, what each piece is worth on each square, for Gold and for Garnet. */
const tables = new Map<Dims, [number[][], number[][]]>();

function table(dims: Dims): [number[][], number[][]] {
  const known = tables.get(dims);
  if (known) return known;
  const g = geometry(dims);
  const last = g.side - 1;
  const mid = last / 2;
  const far = (dims - 1) * last;
  const forSide = (gold: boolean) =>
    VALUE.map((value, kind) =>
      g.coords.map((c) => {
        if (kind === 0 || kind === KING) return value;
        if (kind === PAWN) {
          // How far it has walked forward: worth more the nearer it is to becoming a queen.
          let walked = 0;
          for (let a = 1; a < dims; a++) walked += gold ? c[a]! : last - c[a]!;
          return value + (walked / far) ** 2 * 1.5;
        }
        let off = 0;
        for (let a = 0; a < dims; a++) off += Math.abs(c[a]! - mid);
        return value + 0.3 - (off / (dims * mid)) * 0.3; // near the middle
      }),
    );
  const t: [number[][], number[][]] = [forSide(true), forSide(false)];
  tables.set(dims, t);
  return t;
}

/** How good the position is for Gold (positive) or Garnet (negative). */
export function evaluate(dims: Dims, board: ArrayLike<number>): number {
  const [gold, garnet] = table(dims);
  let score = 0;
  for (let i = 0; i < board.length; i++) {
    const p = board[i]!;
    if (p > 0) score += gold[p]![i]!;
    else if (p < 0) score -= garnet[-p]![i]!;
  }
  return score;
}

interface Search {
  dims: Dims;
  board: number[];
  nodes: number;
  budget: number;
  out: boolean;
}

/** Captures first, biggest piece taken by the smallest piece; the king first of all. */
function order(board: number[], moves: Move[]): Move[] {
  return moves
    .map((m) => {
      const t = Math.abs(board[m.to]!);
      return { m, k: t === KING ? 1000 : t ? t * 10 - Math.abs(board[m.from]!) : -100 };
    })
    .sort((a, b) => b.k - a.k)
    .map((x) => x.m);
}

/** Scores for the side to play (`side`), looking `depth` moves on. */
function negamax(s: Search, side: Side, depth: number, alpha: number, beta: number, ply: number): number {
  s.nodes++;
  if (s.nodes > s.budget) s.out = true;
  if (depth <= 0 || s.out) return quiesce(s, side, alpha, beta, 3, ply);
  const g = geometry(s.dims);
  const moves = order(s.board, pseudoMoves(s.dims, s.board, side));
  if (moves.length && Math.abs(s.board[moves[0]!.to]!) === KING) return WIN - ply;
  // A move after which our king is taken at once wasn't a legal move.
  const lost = -(WIN - ply - 1);
  let best = -Infinity;
  let any = false;
  for (const m of moves) {
    const { took, promo } = apply(g, s.board, m);
    const v = -negamax(s, (-side) as Side, depth - 1, -beta, -alpha, ply + 1);
    unapply(s.board, m, took, promo);
    if (v !== lost) any = true;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta || s.out) break;
  }
  // No legal move: checkmate, or stalemate (a draw).
  if (!any && !s.out && best === lost) return inCheck(s.dims, s.board, side) ? -WIN + ply : 0;
  return best;
}

/** Plays on captures only, until things are quiet. */
function quiesce(s: Search, side: Side, alpha: number, beta: number, left: number, ply: number): number {
  s.nodes++;
  const caps = order(
    s.board,
    pseudoMoves(s.dims, s.board, side).filter((m) => s.board[m.to] !== 0),
  );
  if (caps.length && Math.abs(s.board[caps[0]!.to]!) === KING) return WIN - ply;
  const stand = side * evaluate(s.dims, s.board);
  if (left <= 0 || stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  const g = geometry(s.dims);
  for (const m of caps) {
    const { took, promo } = apply(g, s.board, m);
    const v = -quiesce(s, (-side) as Side, -beta, -alpha, left - 1, ply + 1);
    unapply(s.board, m, took, promo);
    if (v >= beta) return v;
    if (v > alpha) alpha = v;
  }
  return alpha;
}

/** The computer's move for the side to play, or null if it has none. */
export function bestMove(game: Pick<Game, 'dims' | 'board' | 'turn'>, level: Level, random: () => number = Math.random): Move | null {
  const { depth, budget, noise } = SETTINGS[level];
  const side = game.turn;
  const moves = legalMoves(game.dims, game.board, side);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0]!;
  const g = geometry(game.dims);

  const s: Search = { dims: game.dims, board: game.board.slice(), nodes: 0, budget: budget * BUDGET_SCALE[game.dims], out: false };
  let chosen: Move = moves[Math.floor(random() * moves.length)]!;
  let ordered = order(s.board, moves);
  // Deepen one level at a time, keeping the last level that finished.
  for (let d = 1; d <= depth; d++) {
    s.out = false;
    s.nodes = 0;
    let best = -Infinity;
    let pick: Move | null = null;
    const scored: { m: Move; v: number }[] = [];
    for (const m of ordered) {
      const { took, promo } = apply(g, s.board, m);
      // A move can only beat the best so far by the noise, so look no harder than that.
      let v = -negamax(s, (-side) as Side, d - 1, -Infinity, -(best - 2 * noise), 1);
      unapply(s.board, m, took, promo);
      if (s.out) break;
      scored.push({ m, v });
      v += (random() - 0.5) * noise * 2;
      if (v > best) {
        best = v;
        pick = m;
      }
    }
    if (s.out && d > 1) break;
    if (pick) chosen = pick;
    if (s.out) break;
    // The next level looks at the best moves of this one first.
    ordered = [...scored.sort((a, b) => b.v - a.v).map((x) => x.m), ...ordered.filter((m) => !scored.some((x) => x.m === m))];
  }
  return chosen;
}
