/**
 * Gambit Grove's chess engine: our own, small and quick enough for a phone. No React.
 *
 * The board is 0x88 (square = rank * 16 + file, a1 = 0, h8 = 119), so a square is off the
 * board when `sq & 0x88` is set. Pieces are 1–6 (pawn, knight, bishop, rook, queen, king)
 * for white and 9–14 (the same | 8) for black. A move is one number: from, to, the piece
 * it promotes to and its flags.
 *
 * It searches with alpha-beta (principal variation search), a transposition table,
 * quiescence on captures, null moves, killers and history, iterative deepening and a
 * time or node limit. The coach, the computer players and the puzzle maker all use it.
 */

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export const BLACK = 8;

export const WHITE_SIDE = 0;
export const BLACK_SIDE = 1;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const MATE = 100000;
/** Scores this far from MATE are mates (in plies). */
export const MATE_BOUND = MATE - 1000;

const F_CAPTURE = 1;
const F_EP = 2;
const F_CASTLE = 4;
const F_DOUBLE = 8;

export const moveFrom = (m: number) => m & 0x7f;
export const moveTo = (m: number) => (m >> 7) & 0x7f;
export const movePromo = (m: number) => (m >> 14) & 7;
export const moveFlags = (m: number) => (m >> 17) & 15;
const mk = (from: number, to: number, promo = 0, flags = 0) => from | (to << 7) | (promo << 14) | (flags << 17);

export const isCapture = (m: number) => (moveFlags(m) & (F_CAPTURE | F_EP)) !== 0;
export const isCastle = (m: number) => (moveFlags(m) & F_CASTLE) !== 0;

export const typeOf = (p: number) => p & 7;
export const sideOf = (p: number) => (p & 8 ? BLACK_SIDE : WHITE_SIDE);

export function squareName(sq: number): string {
  return 'abcdefgh'[sq & 7] + String((sq >> 4) + 1);
}
export function parseSquare(s: string): number {
  const f = s.charCodeAt(0) - 97;
  const r = s.charCodeAt(1) - 49;
  if (f < 0 || f > 7 || r < 0 || r > 7 || s.length !== 2) return -1;
  return r * 16 + f;
}

const PIECE_CHARS = ' pnbrqk';
const PROMO_CHARS = ['', '', 'n', 'b', 'r', 'q'];

export function moveToUci(m: number): string {
  return squareName(moveFrom(m)) + squareName(moveTo(m)) + PROMO_CHARS[movePromo(m)];
}

/** Material values in centipawns, by type. */
export const VALUE = [0, 100, 320, 330, 500, 900, 0];

const N_DIRS = [33, 31, 18, 14, -33, -31, -18, -14];
const B_DIRS = [17, 15, -17, -15];
const R_DIRS = [16, 1, -16, -1];
const K_DIRS = [17, 16, 15, 1, -1, -15, -16, -17];

// Piece-square tables (from white's side, a8 first row as written, so flip for lookup).
// Middle game and endgame, tapered by how much material is left.
const PST_MG: number[][] = [
  [],
  // pawn
  [
    0, 0, 0, 0, 0, 0, 0, 0,
    60, 60, 60, 60, 60, 60, 60, 60,
    15, 15, 25, 35, 35, 25, 15, 15,
    5, 5, 12, 28, 28, 12, 5, 5,
    0, 0, 5, 22, 22, 5, 0, 0,
    5, -2, -8, 2, 2, -8, -2, 5,
    5, 10, 10, -22, -22, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  // knight
  [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -30, 5, 12, 15, 15, 12, 5, -30,
    -30, 5, 15, 22, 22, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30,
    -30, 5, 12, 15, 15, 12, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -35, -30, -30, -30, -30, -35, -50,
  ],
  // bishop
  [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 8, 0, 0, 0, 0, 8, -10,
    -20, -10, -12, -10, -10, -12, -10, -20,
  ],
  // rook
  [
    0, 0, 0, 0, 0, 0, 0, 0,
    10, 15, 15, 15, 15, 15, 15, 10,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5,
    0, 0, 3, 8, 8, 5, 0, 0,
  ],
  // queen
  [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5,
    -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  // king
  [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    15, 15, -5, -10, -10, -5, 15, 15,
    20, 35, 12, -5, 0, 5, 38, 22,
  ],
];
const PST_EG: number[][] = [
  [],
  [
    0, 0, 0, 0, 0, 0, 0, 0,
    90, 90, 90, 90, 90, 90, 90, 90,
    55, 55, 55, 55, 55, 55, 55, 55,
    30, 30, 30, 30, 30, 30, 30, 30,
    15, 15, 15, 15, 15, 15, 15, 15,
    5, 5, 5, 5, 5, 5, 5, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  PST_MG[2],
  PST_MG[3],
  [
    0, 0, 0, 0, 0, 0, 0, 0,
    5, 5, 5, 5, 5, 5, 5, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  PST_MG[5],
  [
    -50, -30, -30, -30, -30, -30, -30, -50,
    -30, -10, 0, 0, 0, 0, -10, -30,
    -30, 0, 20, 30, 30, 20, 0, -30,
    -30, 5, 30, 40, 40, 30, 5, -30,
    -30, 5, 30, 40, 40, 30, 5, -30,
    -30, 0, 20, 30, 30, 20, 0, -30,
    -30, -15, 0, 0, 0, 0, -15, -30,
    -50, -35, -30, -30, -30, -30, -35, -50,
  ],
];

/** PST index for a square seen from a side: tables are written with a8 first. */
function pstIndex(sq: number, side: number): number {
  const f = sq & 7;
  const r = sq >> 4;
  return side === WHITE_SIDE ? (7 - r) * 8 + f : r * 8 + f;
}

const PHASE_WEIGHT = [0, 0, 1, 1, 2, 4, 0];
const MAX_PHASE = 24;

// Zobrist keys: two 32-bit halves per (piece, square), side, castling and ep file.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s;
  };
}
const zr = rng(0x9e3779b9);
const Z_PIECE_A = new Int32Array(16 * 128);
const Z_PIECE_B = new Int32Array(16 * 128);
for (let i = 0; i < Z_PIECE_A.length; i++) {
  Z_PIECE_A[i] = zr() | 0;
  Z_PIECE_B[i] = zr() | 0;
}
const Z_SIDE_A = zr() | 0;
const Z_SIDE_B = zr() | 0;
const Z_CASTLE_A = Int32Array.from({ length: 16 }, () => zr() | 0);
const Z_CASTLE_B = Int32Array.from({ length: 16 }, () => zr() | 0);
const Z_EP_A = Int32Array.from({ length: 8 }, () => zr() | 0);
const Z_EP_B = Int32Array.from({ length: 8 }, () => zr() | 0);

// Castling rights lost when a square is touched.
const CASTLE_MASK = new Int8Array(128).fill(15);
CASTLE_MASK[0] = 15 & ~2; // a1
CASTLE_MASK[7] = 15 & ~1; // h1
CASTLE_MASK[4] = 15 & ~3; // e1
CASTLE_MASK[112] = 15 & ~8; // a8
CASTLE_MASK[119] = 15 & ~4; // h8
CASTLE_MASK[116] = 15 & ~12; // e8

interface Undo {
  move: number;
  captured: number;
  castle: number;
  ep: number;
  half: number;
  hashA: number;
  hashB: number;
}

export interface SearchOptions {
  /** Stop after this depth (plies). */
  depth?: number;
  /** Stop after about this long. */
  timeMs?: number;
  /** Stop after about this many positions. */
  nodes?: number;
  /** Leave these moves (UCI) out at the root: for "the best move other than…". */
  exclude?: string[];
}

export interface SearchResult {
  /** The best move in UCI, or null when there are none (mate or stalemate). */
  move: string | null;
  /** From the side to move's view, in centipawns; mates are near ±MATE. */
  score: number;
  depth: number;
  /** The expected line, in UCI, starting with `move`. */
  pv: string[];
  nodes: number;
}

const TT_BITS = 18;
const TT_SIZE = 1 << TT_BITS;
const TT_EXACT = 1;
const TT_LOWER = 2;
const TT_UPPER = 3;

export class Position {
  board = new Int8Array(128);
  side = WHITE_SIDE;
  castle = 0;
  ep = -1;
  half = 0;
  full = 1;
  kings = [4, 116];
  hashA = 0;
  hashB = 0;
  private stack: Undo[] = [];
  /** Hashes of every position so far (for repetitions), parallel to the game. */
  private hist: number[] = [];

  // Search state.
  private ttKeyA = new Int32Array(TT_SIZE);
  private ttKeyB = new Int32Array(TT_SIZE);
  private ttMove = new Int32Array(TT_SIZE);
  private ttScore = new Int32Array(TT_SIZE);
  private ttDepth = new Int8Array(TT_SIZE);
  private ttFlag = new Int8Array(TT_SIZE);
  private killers = new Int32Array(128 * 2);
  private history = new Int32Array(16 * 128);
  private nodes = 0;
  private stopAt = Infinity;
  private nodeLimit = Infinity;
  private stopped = false;
  private excluded: Set<number> = new Set();

  constructor(fen: string = START_FEN) {
    this.load(fen);
  }

  load(fen: string): void {
    const parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error('Bad FEN');
    this.board.fill(0);
    const rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('Bad FEN');
    for (let i = 0; i < 8; i++) {
      const r = 7 - i;
      let f = 0;
      for (const ch of rows[i]) {
        if (ch >= '1' && ch <= '8') f += Number(ch);
        else {
          const t = PIECE_CHARS.indexOf(ch.toLowerCase());
          if (t <= 0 || f > 7) throw new Error('Bad FEN');
          const p = t | (ch === ch.toLowerCase() ? BLACK : 0);
          this.board[r * 16 + f] = p;
          if (t === KING) this.kings[sideOf(p)] = r * 16 + f;
          f++;
        }
      }
      if (f !== 8) throw new Error('Bad FEN');
    }
    this.side = parts[1] === 'b' ? BLACK_SIDE : WHITE_SIDE;
    this.castle = 0;
    if (parts[2].includes('K')) this.castle |= 1;
    if (parts[2].includes('Q')) this.castle |= 2;
    if (parts[2].includes('k')) this.castle |= 4;
    if (parts[2].includes('q')) this.castle |= 8;
    this.ep = parts[3] === '-' ? -1 : parseSquare(parts[3]);
    this.half = Number(parts[4] ?? 0) || 0;
    this.full = Number(parts[5] ?? 1) || 1;
    this.stack = [];
    this.computeHash();
    this.hist = [this.hashA];
  }

  private computeHash() {
    let a = 0;
    let b = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const p = this.board[sq];
      if (p) {
        a ^= Z_PIECE_A[p * 128 + sq];
        b ^= Z_PIECE_B[p * 128 + sq];
      }
    }
    if (this.side) {
      a ^= Z_SIDE_A;
      b ^= Z_SIDE_B;
    }
    a ^= Z_CASTLE_A[this.castle];
    b ^= Z_CASTLE_B[this.castle];
    if (this.ep >= 0) {
      a ^= Z_EP_A[this.ep & 7];
      b ^= Z_EP_B[this.ep & 7];
    }
    this.hashA = a;
    this.hashB = b;
  }

  fen(): string {
    let out = '';
    for (let r = 7; r >= 0; r--) {
      let empty = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 16 + f];
        if (!p) empty++;
        else {
          if (empty) out += empty;
          empty = 0;
          const c = PIECE_CHARS[typeOf(p)];
          out += sideOf(p) === WHITE_SIDE ? c.toUpperCase() : c;
        }
      }
      if (empty) out += empty;
      if (r) out += '/';
    }
    let c = '';
    if (this.castle & 1) c += 'K';
    if (this.castle & 2) c += 'Q';
    if (this.castle & 4) c += 'k';
    if (this.castle & 8) c += 'q';
    // Only name the en passant square when a capture there is possible (as chess.js does).
    let ep = '-';
    if (this.ep >= 0) {
      const pawn = this.side === WHITE_SIDE ? PAWN : PAWN | BLACK;
      const back = this.side === WHITE_SIDE ? -16 : 16;
      for (const d of [back - 1, back + 1]) {
        const s = this.ep + d;
        if (!(s & 0x88) && this.board[s] === pawn) ep = squareName(this.ep);
      }
    }
    return `${out} ${this.side ? 'b' : 'w'} ${c || '-'} ${ep} ${this.half} ${this.full}`;
  }

  clone(): Position {
    const p = new Position(this.fen());
    p.hist = [...this.hist];
    return p;
  }

  /** Is `sq` attacked by `side`? */
  attacked(sq: number, side: number): boolean {
    const b = this.board;
    const col = side === BLACK_SIDE ? BLACK : 0;
    // Pawns
    if (side === WHITE_SIDE) {
      if (!((sq - 15) & 0x88) && b[sq - 15] === PAWN) return true;
      if (!((sq - 17) & 0x88) && b[sq - 17] === PAWN) return true;
    } else {
      if (!((sq + 15) & 0x88) && b[sq + 15] === (PAWN | BLACK)) return true;
      if (!((sq + 17) & 0x88) && b[sq + 17] === (PAWN | BLACK)) return true;
    }
    for (const d of N_DIRS) {
      const s = sq + d;
      if (!(s & 0x88) && b[s] === (KNIGHT | col)) return true;
    }
    for (const d of K_DIRS) {
      const s = sq + d;
      if (!(s & 0x88) && b[s] === (KING | col)) return true;
    }
    for (const d of B_DIRS) {
      let s = sq + d;
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (BISHOP | col) || p === (QUEEN | col)) return true;
          break;
        }
        s += d;
      }
    }
    for (const d of R_DIRS) {
      let s = sq + d;
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (ROOK | col) || p === (QUEEN | col)) return true;
          break;
        }
        s += d;
      }
    }
    return false;
  }

  /** Every square holding a piece of `side` that attacks `sq`. */
  attackers(sq: number, side: number): number[] {
    const out: number[] = [];
    const b = this.board;
    const col = side === BLACK_SIDE ? BLACK : 0;
    const pd = side === WHITE_SIDE ? [-15, -17] : [15, 17];
    for (const d of pd) {
      const s = sq + d;
      if (!(s & 0x88) && b[s] === (PAWN | col)) out.push(s);
    }
    for (const d of N_DIRS) {
      const s = sq + d;
      if (!(s & 0x88) && b[s] === (KNIGHT | col)) out.push(s);
    }
    for (const d of K_DIRS) {
      const s = sq + d;
      if (!(s & 0x88) && b[s] === (KING | col)) out.push(s);
    }
    for (const d of B_DIRS) {
      let s = sq + d;
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (BISHOP | col) || p === (QUEEN | col)) out.push(s);
          break;
        }
        s += d;
      }
    }
    for (const d of R_DIRS) {
      let s = sq + d;
      while (!(s & 0x88)) {
        const p = b[s];
        if (p) {
          if (p === (ROOK | col) || p === (QUEEN | col)) out.push(s);
          break;
        }
        s += d;
      }
    }
    return out;
  }

  /** The squares a piece on `sq` attacks (empty or not). */
  attacksFrom(sq: number): number[] {
    const p = this.board[sq];
    const t = typeOf(p);
    const out: number[] = [];
    const add = (s: number) => {
      if (!(s & 0x88)) out.push(s);
    };
    if (t === PAWN) {
      const d = sideOf(p) === WHITE_SIDE ? 16 : -16;
      add(sq + d - 1);
      add(sq + d + 1);
    } else if (t === KNIGHT) for (const d of N_DIRS) add(sq + d);
    else if (t === KING) for (const d of K_DIRS) add(sq + d);
    else {
      const dirs = t === BISHOP ? B_DIRS : t === ROOK ? R_DIRS : K_DIRS;
      for (const d of dirs) {
        let s = sq + d;
        while (!(s & 0x88)) {
          out.push(s);
          if (this.board[s]) break;
          s += d;
        }
      }
    }
    return out;
  }

  /** The last move made (0 if none). */
  lastMove(): number {
    return this.stack.length ? this.stack[this.stack.length - 1].move : 0;
  }

  inCheck(side = this.side): boolean {
    return this.attacked(this.kings[side], side ^ 1);
  }

  /** Pseudo-legal moves (may leave the king in check). Captures only if `noisy`. */
  private gen(noisy: boolean): number[] {
    const moves: number[] = [];
    const b = this.board;
    const us = this.side;
    const them = us ^ 1;
    const col = us === BLACK_SIDE ? BLACK : 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const p = b[sq];
      if (!p || sideOf(p) !== us) continue;
      const t = typeOf(p);
      if (t === PAWN) {
        const up = us === WHITE_SIDE ? 16 : -16;
        const startRank = us === WHITE_SIDE ? 1 : 6;
        const lastRank = us === WHITE_SIDE ? 7 : 0;
        const one = sq + up;
        if (!(one & 0x88) && !b[one]) {
          if (one >> 4 === lastRank) {
            for (const pr of [QUEEN, KNIGHT, ROOK, BISHOP]) moves.push(mk(sq, one, pr));
          } else if (!noisy) {
            moves.push(mk(sq, one));
            const two = one + up;
            if (sq >> 4 === startRank && !b[two]) moves.push(mk(sq, two, 0, F_DOUBLE));
          }
        }
        for (const d of [up - 1, up + 1]) {
          const s = sq + d;
          if (s & 0x88) continue;
          const q = b[s];
          if (q && sideOf(q) === them) {
            if (s >> 4 === lastRank) for (const pr of [QUEEN, KNIGHT, ROOK, BISHOP]) moves.push(mk(sq, s, pr, F_CAPTURE));
            else moves.push(mk(sq, s, 0, F_CAPTURE));
          } else if (s === this.ep) moves.push(mk(sq, s, 0, F_EP | F_CAPTURE));
        }
      } else if (t === KNIGHT || t === KING) {
        const dirs = t === KNIGHT ? N_DIRS : K_DIRS;
        for (const d of dirs) {
          const s = sq + d;
          if (s & 0x88) continue;
          const q = b[s];
          if (!q) {
            if (!noisy) moves.push(mk(sq, s));
          } else if (sideOf(q) === them) moves.push(mk(sq, s, 0, F_CAPTURE));
        }
        if (t === KING && !noisy) {
          if (us === WHITE_SIDE && sq === 4) {
            if (this.castle & 1 && !b[5] && !b[6] && b[7] === ROOK && !this.attacked(4, them) && !this.attacked(5, them) && !this.attacked(6, them))
              moves.push(mk(4, 6, 0, F_CASTLE));
            if (this.castle & 2 && !b[3] && !b[2] && !b[1] && b[0] === ROOK && !this.attacked(4, them) && !this.attacked(3, them) && !this.attacked(2, them))
              moves.push(mk(4, 2, 0, F_CASTLE));
          } else if (us === BLACK_SIDE && sq === 116) {
            if (this.castle & 4 && !b[117] && !b[118] && b[119] === (ROOK | col) && !this.attacked(116, them) && !this.attacked(117, them) && !this.attacked(118, them))
              moves.push(mk(116, 118, 0, F_CASTLE));
            if (this.castle & 8 && !b[115] && !b[114] && !b[113] && b[112] === (ROOK | col) && !this.attacked(116, them) && !this.attacked(115, them) && !this.attacked(114, them))
              moves.push(mk(116, 114, 0, F_CASTLE));
          }
        }
      } else {
        const dirs = t === BISHOP ? B_DIRS : t === ROOK ? R_DIRS : K_DIRS;
        for (const d of dirs) {
          let s = sq + d;
          while (!(s & 0x88)) {
            const q = b[s];
            if (!q) {
              if (!noisy) moves.push(mk(sq, s));
            } else {
              if (sideOf(q) === them) moves.push(mk(sq, s, 0, F_CAPTURE));
              break;
            }
            s += d;
          }
        }
      }
    }
    return moves;
  }

  /** Make a move (pseudo-legal). Returns false (and takes it back) if it leaves the king in check. */
  make(m: number): boolean {
    const b = this.board;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flags = moveFlags(m);
    const p = b[from];
    const us = this.side;
    let captured = b[to];
    this.stack.push({ move: m, captured, castle: this.castle, ep: this.ep, half: this.half, hashA: this.hashA, hashB: this.hashB });
    let a = this.hashA;
    let hb = this.hashB;
    if (this.ep >= 0) {
      a ^= Z_EP_A[this.ep & 7];
      hb ^= Z_EP_B[this.ep & 7];
    }
    a ^= Z_CASTLE_A[this.castle];
    hb ^= Z_CASTLE_B[this.castle];

    // Move the piece.
    a ^= Z_PIECE_A[p * 128 + from];
    hb ^= Z_PIECE_B[p * 128 + from];
    if (captured) {
      a ^= Z_PIECE_A[captured * 128 + to];
      hb ^= Z_PIECE_B[captured * 128 + to];
    }
    b[from] = 0;
    let placed = p;
    const promo = movePromo(m);
    if (promo) placed = promo | (us === BLACK_SIDE ? BLACK : 0);
    b[to] = placed;
    a ^= Z_PIECE_A[placed * 128 + to];
    hb ^= Z_PIECE_B[placed * 128 + to];

    if (flags & F_EP) {
      const capSq = us === WHITE_SIDE ? to - 16 : to + 16;
      captured = b[capSq];
      this.stack[this.stack.length - 1].captured = captured;
      b[capSq] = 0;
      a ^= Z_PIECE_A[captured * 128 + capSq];
      hb ^= Z_PIECE_B[captured * 128 + capSq];
    }
    if (flags & F_CASTLE) {
      let rf: number;
      let rt: number;
      if (to === from + 2) {
        rf = from + 3;
        rt = from + 1;
      } else {
        rf = from - 4;
        rt = from - 1;
      }
      const rook = b[rf];
      b[rf] = 0;
      b[rt] = rook;
      a ^= Z_PIECE_A[rook * 128 + rf] ^ Z_PIECE_A[rook * 128 + rt];
      hb ^= Z_PIECE_B[rook * 128 + rf] ^ Z_PIECE_B[rook * 128 + rt];
    }
    if (typeOf(p) === KING) this.kings[us] = to;

    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    a ^= Z_CASTLE_A[this.castle];
    hb ^= Z_CASTLE_B[this.castle];
    this.ep = flags & F_DOUBLE ? (from + to) >> 1 : -1;
    if (this.ep >= 0) {
      a ^= Z_EP_A[this.ep & 7];
      hb ^= Z_EP_B[this.ep & 7];
    }
    this.half = typeOf(p) === PAWN || captured ? 0 : this.half + 1;
    if (us === BLACK_SIDE) this.full++;
    this.side = us ^ 1;
    a ^= Z_SIDE_A;
    hb ^= Z_SIDE_B;
    this.hashA = a;
    this.hashB = hb;
    this.hist.push(a);

    if (this.attacked(this.kings[us], us ^ 1)) {
      this.unmake();
      return false;
    }
    return true;
  }

  unmake(): void {
    const u = this.stack.pop();
    if (!u) return;
    this.hist.pop();
    const b = this.board;
    const m = u.move;
    const from = moveFrom(m);
    const to = moveTo(m);
    const flags = moveFlags(m);
    this.side ^= 1;
    const us = this.side;
    let p = b[to];
    if (movePromo(m)) p = PAWN | (us === BLACK_SIDE ? BLACK : 0);
    b[from] = p;
    if (flags & F_EP) {
      b[to] = 0;
      b[us === WHITE_SIDE ? to - 16 : to + 16] = u.captured;
    } else b[to] = u.captured;
    if (flags & F_CASTLE) {
      if (to === from + 2) {
        b[from + 3] = b[from + 1];
        b[from + 1] = 0;
      } else {
        b[from - 4] = b[from - 1];
        b[from - 1] = 0;
      }
    }
    if (typeOf(p) === KING) this.kings[us] = from;
    this.castle = u.castle;
    this.ep = u.ep;
    this.half = u.half;
    if (us === BLACK_SIDE) this.full--;
    this.hashA = u.hashA;
    this.hashB = u.hashB;
  }

  private makeNull(): void {
    this.stack.push({ move: 0, captured: 0, castle: this.castle, ep: this.ep, half: this.half, hashA: this.hashA, hashB: this.hashB });
    if (this.ep >= 0) {
      this.hashA ^= Z_EP_A[this.ep & 7];
      this.hashB ^= Z_EP_B[this.ep & 7];
    }
    this.ep = -1;
    this.side ^= 1;
    this.hashA ^= Z_SIDE_A;
    this.hashB ^= Z_SIDE_B;
    this.hist.push(this.hashA);
  }
  private unmakeNull(): void {
    const u = this.stack.pop()!;
    this.hist.pop();
    this.side ^= 1;
    this.ep = u.ep;
    this.hashA = u.hashA;
    this.hashB = u.hashB;
  }

  /** Every legal move. */
  legal(): number[] {
    const out: number[] = [];
    for (const m of this.gen(false)) {
      if (this.make(m)) {
        out.push(m);
        this.unmake();
      }
    }
    return out;
  }

  legalUci(): string[] {
    return this.legal().map(moveToUci);
  }

  /** The legal move written in UCI, or 0. */
  findMove(uci: string): number {
    for (const m of this.legal()) if (moveToUci(m) === uci) return m;
    // "e7e8" without a piece promotes to a queen.
    if (uci.length === 4) for (const m of this.legal()) if (moveToUci(m) === `${uci}q`) return m;
    return 0;
  }

  /** Play a move written in UCI. Throws if it's not legal. */
  play(uci: string): number {
    const m = this.findMove(uci);
    if (!m) throw new Error(`Illegal move ${uci} in ${this.fen()}`);
    this.make(m);
    return m;
  }

  /** The move in standard algebraic notation (Nf3, exd5, O-O, e8=Q+). */
  san(m: number): string {
    const from = moveFrom(m);
    const to = moveTo(m);
    const p = this.board[from];
    const t = typeOf(p);
    let s: string;
    if (isCastle(m)) s = to > from ? 'O-O' : 'O-O-O';
    else {
      const cap = isCapture(m);
      if (t === PAWN) {
        s = cap ? `${'abcdefgh'[from & 7]}x${squareName(to)}` : squareName(to);
        if (movePromo(m)) s += `=${PIECE_CHARS[movePromo(m)].toUpperCase()}`;
      } else {
        s = PIECE_CHARS[t].toUpperCase();
        // Tell apart two of the same piece that can go there.
        const rivals = this.legal().filter((o) => o !== m && moveTo(o) === to && this.board[moveFrom(o)] === p);
        if (rivals.length) {
          const sameFile = rivals.some((o) => (moveFrom(o) & 7) === (from & 7));
          const sameRank = rivals.some((o) => moveFrom(o) >> 4 === from >> 4);
          if (!sameFile) s += 'abcdefgh'[from & 7];
          else if (!sameRank) s += String((from >> 4) + 1);
          else s += squareName(from);
        }
        if (cap) s += 'x';
        s += squareName(to);
      }
    }
    if (this.make(m)) {
      if (this.inCheck()) s += this.legal().length === 0 ? '#' : '+';
      this.unmake();
    }
    return s;
  }

  sanOf(uci: string): string {
    const m = this.findMove(uci);
    return m ? this.san(m) : uci;
  }

  /** How the game stands: still going, or why it's over. */
  status(): 'playing' | 'checkmate' | 'stalemate' | 'repetition' | 'fifty' | 'material' {
    const moves = this.legal();
    if (!moves.length) return this.inCheck() ? 'checkmate' : 'stalemate';
    if (this.half >= 100) return 'fifty';
    if (this.repeats() >= 2) return 'repetition';
    if (this.insufficient()) return 'material';
    return 'playing';
  }

  /** How many times this position came before (since the last pawn move or capture). */
  repeats(): number {
    let n = 0;
    const h = this.hashA;
    const len = this.hist.length;
    for (let i = len - 3; i >= 0 && i >= len - 1 - this.half; i -= 2) if (this.hist[i] === h) n++;
    return n;
  }

  /** Too little to mate: kings alone, or a king and one minor piece. */
  insufficient(): boolean {
    let minors = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const t = typeOf(this.board[sq]);
      if (t === PAWN || t === ROOK || t === QUEEN) return false;
      if (t === KNIGHT || t === BISHOP) minors++;
    }
    return minors <= 1;
  }

  /** Material for a side, in centipawns (kings left out). */
  material(side: number): number {
    let v = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const p = this.board[sq];
      if (p && sideOf(p) === side) v += VALUE[typeOf(p)];
    }
    return v;
  }

  /** The static evaluation, from the side to move's view. */
  evaluate(): number {
    const b = this.board;
    let mg = 0;
    let eg = 0;
    let phase = 0;
    const pawnFiles = [new Int8Array(8), new Int8Array(8)];
    const bishops = [0, 0];
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const p = b[sq];
      if (!p) continue;
      const t = typeOf(p);
      const s = sideOf(p);
      const sign = s === WHITE_SIDE ? 1 : -1;
      const i = pstIndex(sq, s);
      mg += sign * (VALUE[t] + PST_MG[t][i]);
      eg += sign * (VALUE[t] + PST_EG[t][i]);
      phase += PHASE_WEIGHT[t];
      if (t === PAWN) pawnFiles[s][sq & 7]++;
      else if (t === BISHOP) bishops[s]++;
    }
    // Pawn structure, rooks on open files, passed pawns.
    let st = 0;
    let passEg = 0;
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) {
        sq += 7;
        continue;
      }
      const p = b[sq];
      if (!p) continue;
      const t = typeOf(p);
      const s = sideOf(p);
      const sign = s === WHITE_SIDE ? 1 : -1;
      const f = sq & 7;
      if (t === PAWN) {
        const mine = pawnFiles[s];
        if (mine[f] > 1) st -= sign * 10;
        if ((f === 0 || !mine[f - 1]) && (f === 7 || !mine[f + 1])) st -= sign * 12;
        if (this.passed(sq, s)) {
          const adv = s === WHITE_SIDE ? sq >> 4 : 7 - (sq >> 4);
          st += sign * adv * 4;
          passEg += sign * adv * adv * 4;
        }
      } else if (t === ROOK) {
        if (!pawnFiles[s][f]) st += sign * (pawnFiles[s ^ 1][f] ? 10 : 20);
      }
    }
    if (bishops[0] >= 2) st += 30;
    if (bishops[1] >= 2) st -= 30;
    if (phase > MAX_PHASE) phase = MAX_PHASE;
    let score = Math.round((mg * phase + (eg + passEg) * (MAX_PHASE - phase)) / MAX_PHASE) + st;
    // Mop-up: with a big lead and few pieces, push the other king to the edge.
    if (phase <= 8) {
      const lead = this.material(WHITE_SIDE) - this.material(BLACK_SIDE);
      if (Math.abs(lead) >= 400) {
        const winner = lead > 0 ? WHITE_SIDE : BLACK_SIDE;
        const lk = this.kings[winner ^ 1];
        const wk = this.kings[winner];
        const cf = Math.max(3 - (lk & 7), (lk & 7) - 4);
        const cr = Math.max(3 - (lk >> 4), (lk >> 4) - 4);
        const dist = Math.abs((lk & 7) - (wk & 7)) + Math.abs((lk >> 4) - (wk >> 4));
        const mop = 10 * (cf + cr) + 4 * (14 - dist);
        score += winner === WHITE_SIDE ? mop : -mop;
      }
    }
    return this.side === WHITE_SIDE ? score : -score;
  }

  /** Is the pawn on `sq` passed (no enemy pawns ahead on its file or either side)? */
  passed(sq: number, side: number): boolean {
    const enemy = PAWN | (side === WHITE_SIDE ? BLACK : 0);
    const f = sq & 7;
    const step = side === WHITE_SIDE ? 16 : -16;
    for (let s = sq + step; !(s & 0x88); s += step) {
      for (const df of [-1, 0, 1]) {
        const ff = f + df;
        if (ff < 0 || ff > 7) continue;
        if (this.board[(s & 0x70) + ff] === enemy) return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- search

  private ttIndex(): number {
    return this.hashA & (TT_SIZE - 1);
  }

  private ttStore(depth: number, score: number, flag: number, move: number, ply: number) {
    const i = this.ttIndex();
    if (this.ttKeyA[i] === this.hashA && this.ttKeyB[i] === this.hashB && this.ttDepth[i] > depth && flag !== TT_EXACT) return;
    // Mate scores are stored relative to this node.
    if (score > MATE_BOUND) score += ply;
    else if (score < -MATE_BOUND) score -= ply;
    this.ttKeyA[i] = this.hashA;
    this.ttKeyB[i] = this.hashB;
    this.ttMove[i] = move;
    this.ttScore[i] = score;
    this.ttDepth[i] = depth;
    this.ttFlag[i] = flag;
  }

  private orderScore(m: number, ttMove: number, ply: number): number {
    if (m === ttMove) return 1 << 30;
    if (isCapture(m)) {
      const victim = moveFlags(m) & F_EP ? PAWN : typeOf(this.board[moveTo(m)]);
      const attacker = typeOf(this.board[moveFrom(m)]);
      return (1 << 28) + VALUE[victim] * 10 - VALUE[attacker] / 10;
    }
    if (movePromo(m)) return (1 << 27) + VALUE[movePromo(m)];
    if (this.killers[ply * 2] === m) return 1 << 26;
    if (this.killers[ply * 2 + 1] === m) return (1 << 26) - 1;
    return this.history[this.board[moveFrom(m)] * 128 + moveTo(m)];
  }

  private sort(moves: number[], ttMove: number, ply: number): number[] {
    const scored = moves.map((m) => [this.orderScore(m, ttMove, ply), m] as const);
    scored.sort((x, y) => y[0] - x[0]);
    return scored.map((s) => s[1]);
  }

  private timeUp(): boolean {
    if (this.stopped) return true;
    if ((this.nodes & 1023) === 0 && (performance.now() >= this.stopAt || this.nodes >= this.nodeLimit)) this.stopped = true;
    return this.stopped;
  }

  private quiesce(alpha: number, beta: number, ply: number): number {
    this.nodes++;
    if (this.timeUp()) return 0;
    const stand = this.evaluate();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 60) return stand;
    const moves = this.sort(this.gen(true), 0, Math.min(ply, 127));
    for (const m of moves) {
      // Delta pruning: even winning this piece can't lift us to alpha.
      const victim = moveFlags(m) & F_EP ? PAWN : typeOf(this.board[moveTo(m)]);
      if (!movePromo(m) && stand + VALUE[victim] + 200 < alpha) continue;
      if (!this.make(m)) continue;
      const score = -this.quiesce(-beta, -alpha, ply + 1);
      this.unmake();
      if (this.stopped) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  private hasPieces(side: number): boolean {
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) continue;
      const p = this.board[sq];
      if (p && sideOf(p) === side) {
        const t = typeOf(p);
        if (t !== PAWN && t !== KING) return true;
      }
    }
    return false;
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, allowNull: boolean): number {
    if (ply > 0) {
      if (this.half >= 100 || this.repeats() >= 1) return 0;
      // Mate distance pruning.
      alpha = Math.max(alpha, -MATE + ply);
      beta = Math.min(beta, MATE - ply - 1);
      if (alpha >= beta) return alpha;
    }
    const inCheck = this.inCheck();
    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    this.nodes++;
    if (this.timeUp()) return 0;

    const i = this.ttIndex();
    let ttMove = 0;
    if (this.ttKeyA[i] === this.hashA && this.ttKeyB[i] === this.hashB) {
      ttMove = this.ttMove[i];
      if (ply > 0 && this.ttDepth[i] >= depth) {
        let s = this.ttScore[i];
        if (s > MATE_BOUND) s -= ply;
        else if (s < -MATE_BOUND) s += ply;
        const f = this.ttFlag[i];
        if (f === TT_EXACT) return s;
        if (f === TT_LOWER && s >= beta) return s;
        if (f === TT_UPPER && s <= alpha) return s;
      }
    }

    const pvNode = beta - alpha > 1;
    // Null move: if passing still beats beta, this line is too good to be allowed.
    if (allowNull && !pvNode && !inCheck && depth >= 3 && ply > 0 && this.hasPieces(this.side) && this.evaluate() >= beta) {
      this.makeNull();
      const s = -this.negamax(depth - 3, -beta, -beta + 1, ply + 1, false);
      this.unmakeNull();
      if (this.stopped) return 0;
      if (s >= beta && s < MATE_BOUND) return beta;
    }

    const moves = this.sort(this.gen(false), ttMove, Math.min(ply, 127));
    let best = -MATE - 1;
    let bestMove = 0;
    let legal = 0;
    const startAlpha = alpha;
    for (const m of moves) {
      if (ply === 0 && this.excluded.has(m)) continue;
      if (!this.make(m)) continue;
      legal++;
      let score: number;
      if (legal === 1) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      else {
        // Late move reduction for quiet moves far down the list.
        let r = 0;
        if (depth >= 3 && legal > 4 && !inCheck && !isCapture(m) && !movePromo(m) && !this.inCheck()) r = legal > 10 ? 2 : 1;
        score = -this.negamax(depth - 1 - r, -alpha - 1, -alpha, ply + 1, true);
        if (score > alpha && (r > 0 || score < beta)) score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, true);
      }
      this.unmake();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
      }
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (!isCapture(m)) {
            const k = Math.min(ply, 127) * 2;
            if (this.killers[k] !== m) {
              this.killers[k + 1] = this.killers[k];
              this.killers[k] = m;
            }
            this.history[this.board[moveFrom(m)] * 128 + moveTo(m)] += depth * depth;
          }
          break;
        }
      }
    }
    if (!legal) return ply === 0 && this.excluded.size ? -MATE - 1 : inCheck ? -MATE + ply : 0;
    if (ply === 0 && this.excluded.size) return best;
    this.ttStore(depth, best, best >= beta ? TT_LOWER : best > startAlpha ? TT_EXACT : TT_UPPER, bestMove, ply);
    return best;
  }

  /** The line the table expects from here. */
  private pvLine(max: number): string[] {
    const line: string[] = [];
    let made = 0;
    for (let k = 0; k < max; k++) {
      const i = this.ttIndex();
      if (this.ttKeyA[i] !== this.hashA || this.ttKeyB[i] !== this.hashB) break;
      const m = this.ttMove[i];
      if (!m || !this.legal().includes(m)) break;
      line.push(moveToUci(m));
      this.make(m);
      made++;
      if (this.repeats() >= 1) break;
    }
    for (let k = 0; k < made; k++) this.unmake();
    return line;
  }

  /** Start a fresh search: forget killers, cool the history. Keeps the table. */
  private prepare(opts: SearchOptions) {
    this.nodes = 0;
    this.stopped = false;
    this.stopAt = opts.timeMs ? performance.now() + opts.timeMs : Infinity;
    this.nodeLimit = opts.nodes ?? Infinity;
    this.killers.fill(0);
    for (let k = 0; k < this.history.length; k++) this.history[k] >>= 2;
  }

  /** Find the best move. */
  search(opts: SearchOptions = {}): SearchResult {
    this.prepare(opts);
    const maxDepth = opts.depth ?? 64;
    this.excluded = new Set((opts.exclude ?? []).map((u) => this.findMove(u)).filter(Boolean));
    try {
      return this.searchRoot(maxDepth);
    } finally {
      this.excluded = new Set();
    }
  }

  private searchRoot(maxDepth: number): SearchResult {
    const moves = this.legal().filter((m) => !this.excluded.has(m));
    if (!moves.length) return { move: null, score: this.inCheck() ? -MATE : 0, depth: 0, pv: [], nodes: 0 };
    let result: SearchResult = { move: moveToUci(moves[0]), score: 0, depth: 0, pv: [moveToUci(moves[0])], nodes: 0 };
    let prev = 0;
    for (let d = 1; d <= maxDepth; d++) {
      // Aspiration window around the last score.
      let lo = d >= 4 ? prev - 40 : -MATE - 1;
      let hi = d >= 4 ? prev + 40 : MATE + 1;
      let score: number;
      for (;;) {
        score = this.negamax(d, lo, hi, 0, false);
        if (this.stopped) break;
        if (score <= lo) lo = -MATE - 1;
        else if (score >= hi) hi = MATE + 1;
        else break;
      }
      if (this.stopped && d > 1) break;
      const pv = this.excluded.size ? [] : this.pvLine(Math.max(d, 8));
      if (pv.length) result = { move: pv[0], score, depth: d, pv, nodes: this.nodes };
      else if (this.excluded.size) result = { move: null, score, depth: d, pv: [], nodes: this.nodes };
      prev = score;
      if (this.stopped) break;
      // A forced mate found: no need to look deeper.
      if (Math.abs(score) > MATE_BOUND && d >= MATE - Math.abs(score) + 1) break;
    }
    result.nodes = this.nodes;
    return result;
  }

  /**
   * Score every legal move, each searched to `depth` plies (full window), from the side
   * to move's view. Slower than `search`; for a few plies only.
   */
  scoreMoves(depth: number, opts: SearchOptions = {}): { move: string; score: number }[] {
    this.prepare(opts);
    const out: { move: string; score: number }[] = [];
    for (const m of this.legal()) {
      this.make(m);
      let s: number;
      if (depth <= 1) s = -this.quiesce(-MATE - 1, MATE + 1, 1);
      else s = -this.negamax(depth - 1, -MATE - 1, MATE + 1, 1, true);
      this.unmake();
      if (this.stopped) break;
      out.push({ move: moveToUci(m), score: s });
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  /** The score of one move, from the mover's view, searched to `depth` more plies. */
  scoreMove(uci: string, opts: SearchOptions): SearchResult {
    const m = this.findMove(uci);
    if (!m) throw new Error(`Illegal move ${uci}`);
    this.make(m);
    const r = this.search(opts);
    this.unmake();
    // Mate or stalemate right after the move.
    const score = r.move === null ? (r.score === -MATE ? MATE - 1 : 0) : -r.score;
    return { move: uci, score, depth: r.depth + 1, pv: [uci, ...r.pv], nodes: r.nodes };
  }

  /** Count positions to `depth` (for testing the move generator). */
  perft(depth: number): number {
    if (depth === 0) return 1;
    let n = 0;
    for (const m of this.gen(false)) {
      if (!this.make(m)) continue;
      n += depth === 1 ? 1 : this.perft(depth - 1);
      this.unmake();
    }
    return n;
  }
}

/** Is `score` a mate, and in how many moves (positive: the side to move mates)? */
export function mateIn(score: number): number | null {
  if (score > MATE_BOUND) return Math.ceil((MATE - score) / 2);
  if (score < -MATE_BOUND) return -Math.ceil((MATE + score) / 2);
  return null;
}

/** Winning chances 0–100 for a score in centipawns (the side's view). */
export function winChance(score: number): number {
  if (score > MATE_BOUND) return 100;
  if (score < -MATE_BOUND) return 0;
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * score)) - 1);
}
