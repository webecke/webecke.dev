/**
 * Premoves: while the other player is thinking, you can line up your next move. It's
 * played the moment their move arrives, if it's legal then; otherwise it's dropped.
 *
 * Nobody knows the position yet, so the squares offered are where the piece could go
 * on an open board (as on other chess sites): every square along its lines, knight
 * jumps, pawn steps and captures, and castling. chess.js checks the move when it's played.
 */
import { Chess, type Square } from 'chess.js';
import type { Color } from '../../../shared/chess';

const FILES = 'abcdefgh';
const square = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 0 && r < 8 ? (`${FILES[f]}${r + 1}` as Square) : null);

/** The squares `color`'s piece on `from` could premove to, or none if it isn't theirs. */
export function premoveTargets(fen: string, from: Square, color: Color): Square[] {
  const piece = new Chess(fen).get(from);
  if (!piece || piece.color !== color) return [];
  const f = FILES.indexOf(from[0]!);
  const r = Number(from[1]) - 1;
  const out = new Set<Square>();
  const add = (sq: Square | null) => sq && sq !== from && out.add(sq);
  const slide = (dirs: [number, number][]) => {
    for (const [df, dr] of dirs) for (let i = 1; i < 8; i++) add(square(f + df * i, r + dr * i));
  };
  const straight: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const diagonal: [number, number][] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  switch (piece.type) {
    case 'r':
      slide(straight);
      break;
    case 'b':
      slide(diagonal);
      break;
    case 'q':
      slide([...straight, ...diagonal]);
      break;
    case 'n':
      for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const) add(square(f + df, r + dr));
      break;
    case 'k': {
      for (const [df, dr] of [...straight, ...diagonal]) add(square(f + df, r + dr));
      // Castling, while the king is on its first square.
      const home = color === 'w' ? 0 : 7;
      if (f === 4 && r === home) {
        add(square(6, home));
        add(square(2, home));
      }
      break;
    }
    case 'p': {
      const up = color === 'w' ? 1 : -1;
      add(square(f, r + up));
      if (r === (color === 'w' ? 1 : 6)) add(square(f, r + 2 * up));
      add(square(f - 1, r + up));
      add(square(f + 1, r + up));
      break;
    }
  }
  return [...out];
}

/** The premove as UCI: a pawn reaching the last rank becomes a queen. */
export function premoveUci(fen: string, from: Square, to: Square): string {
  const piece = new Chess(fen).get(from);
  const lastRank = to[1] === '8' || to[1] === '1';
  return `${from}${to}${piece?.type === 'p' && lastRank ? 'q' : ''}`;
}

/** True if `uci` is a legal move in `fen` now, so a waiting premove can be played. */
export function isLegal(fen: string, uci: string): boolean {
  try {
    new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return true;
  } catch {
    return false;
  }
}
