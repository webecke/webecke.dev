/**
 * Premoves: a move you queue while the computer is still thinking. It plays the moment
 * your turn comes, if it's legal then; otherwise it's dropped.
 *
 * Which squares you can queue for can't wait for the other side's reply, so they come
 * from how the piece moves on an empty board (as most chess sites do): sliders ignore
 * what's in the way, pawns may always try their captures, and a square with one of
 * your own pieces is allowed too, for taking back after a trade.
 */
import { BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, moveFrom, moveTo, movePromo, sideOf, squareName, typeOf, type Position } from './engine';

const KNIGHT_STEPS = [33, 31, 18, 14, -14, -18, -31, -33];
const KING_STEPS = [1, -1, 16, -16, 15, 17, -15, -17];
const ROOK_RAYS = [1, -1, 16, -16];
const BISHOP_RAYS = [15, 17, -15, -17];
const on = (sq: number) => (sq & 0x88) === 0;

/** The squares the piece on `from` could be queued to go to. */
export function premoveTargets(board: ArrayLike<number>, from: number): number[] {
  const p = board[from]!;
  if (!p) return [];
  const side = sideOf(p);
  const t = typeOf(p);
  const out: number[] = [];
  const add = (sq: number) => {
    if (on(sq) && sq !== from && !out.includes(sq)) out.push(sq);
  };
  if (t === PAWN) {
    const dir = side === 0 ? 16 : -16;
    add(from + dir);
    if (from >> 4 === (side === 0 ? 1 : 6)) add(from + 2 * dir);
    add(from + dir - 1);
    add(from + dir + 1);
  } else if (t === KNIGHT) {
    for (const s of KNIGHT_STEPS) add(from + s);
  } else if (t === KING) {
    for (const s of KING_STEPS) add(from + s);
    // Castling, while the king and that rook still stand at home.
    const home = side === 0 ? 4 : 116;
    const rook = ROOK | (side === 0 ? 0 : 8);
    if (from === home) {
      if (board[home + 3] === rook) add(home + 2);
      if (board[home - 4] === rook) add(home - 2);
    }
  } else {
    const rays = t === ROOK ? ROOK_RAYS : t === BISHOP ? BISHOP_RAYS : t === QUEEN ? [...ROOK_RAYS, ...BISHOP_RAYS] : [];
    for (const r of rays) for (let sq = from + r; on(sq); sq += r) add(sq);
  }
  return out;
}

/**
 * The queued move as it can be played now (UCI), or null if it isn't legal any more.
 * A pawn reaching the end becomes a queen.
 */
export function playablePremove(pos: Position, from: number, to: number): string | null {
  const options = pos.legal().filter((m) => moveFrom(m) === from && moveTo(m) === to);
  if (!options.length) return null;
  const m = options.find((o) => movePromo(o) === QUEEN) ?? options[0]!;
  const promo = movePromo(m);
  return squareName(from) + squareName(to) + (promo ? ' pnbrq'[promo] : '');
}
