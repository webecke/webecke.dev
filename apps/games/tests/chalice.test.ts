// Chalice: real chess on a board of 3 to 5 dimensions, its endings, the computer player
// (shared/chalice/) and how the board is laid out flat (src/games/chalice/layout.ts).
import { describe, expect, it } from 'vitest';
import { bestMove, seeded } from '../shared/chalice/ai';
import {
  BISHOP,
  DIMS,
  GARNET,
  GOLD,
  KING,
  KNIGHT,
  PAWN,
  QUEEN,
  QUIET_LIMIT,
  ROOK,
  attacked,
  canUndo,
  captured,
  ending,
  geometry,
  inCheck,
  isGame,
  isLegal,
  kingOf,
  legalMoves,
  newGame,
  play,
  pseudoMoves,
  reach,
  resign,
  squareName,
  startBoard,
  targets,
  undo,
  type Dims,
  type Game,
  type Side,
} from '../shared/chalice/rules';
import { bestLayout, layout, orientations, placeOf, stepAlong } from '../src/games/chalice/layout';

const at = (dims: Dims, c: number[]) => c.reduce((sum, v, a) => sum + v * geometry(dims).stride[a]!, 0);
const empty = (dims: Dims) => new Array<number>(geometry(dims).cells).fill(0);
const game = (dims: Dims, board: number[], turn: Side = GOLD, extra: Partial<Game> = {}): Game => ({ ...newGame({ dims, opponent: 'friend', you: GOLD, id: 1 }), board, turn, ...extra });
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);

/** Where a piece could go (check aside), worked out the slow way from its coordinates. */
function bruteReach(dims: Dims, board: number[], from: number): number[] {
  const g = geometry(dims);
  const p = board[from]!;
  const side = Math.sign(p);
  const a = g.coords[from]!;
  const out: number[] = [];
  const clear = (to: number) => {
    // Every square strictly between, on a straight line, is empty.
    const d = g.coords[to]!.map((v, i) => v - a[i]!);
    const n = Math.max(...d.map(Math.abs));
    for (let k = 1; k < n; k++) if (board[at(dims, a.map((v, i) => v + (d[i]! / n) * k))] !== 0) return false;
    return true;
  };
  for (let to = 0; to < g.cells; to++) {
    if (to === from) continue;
    const q = board[to]!;
    if (q !== 0 && Math.sign(q) === side) continue;
    const d = g.coords[to]!.map((v, i) => v - a[i]!);
    const moved = d.filter((v) => v !== 0).map(Math.abs);
    const straight = moved.every((v) => v === moved[0]);
    const kind = Math.abs(p);
    let ok = false;
    if (kind === ROOK) ok = moved.length === 1 && clear(to);
    else if (kind === BISHOP) ok = moved.length === 2 && straight && clear(to);
    else if (kind === QUEEN) ok = straight && clear(to);
    else if (kind === KING) ok = moved.every((v) => v === 1);
    else if (kind === KNIGHT) ok = sorted(moved).join() === '1,2';
    else if (kind === PAWN) {
      // One forward direction (not X) moves by one, forwards for this side.
      const fwd = d.slice(1).filter((v) => v !== 0);
      const oneForward = fwd.length === 1 && fwd[0] === side;
      ok = oneForward && ((d[0] === 0 && q === 0) || (Math.abs(d[0]!) === 1 && q !== 0));
    }
    if (ok) out.push(to);
  }
  return out;
}

/** Whether `side`'s king can be taken, the slow way. */
function bruteCheck(dims: Dims, board: number[], side: Side): boolean {
  const k = board.indexOf(KING * side);
  return board.some((p, i) => p !== 0 && Math.sign(p) === -side && bruteReach(dims, board, i).includes(k));
}

/** A random position with both kings and a handful of other pieces. */
function randomBoard(dims: Dims, random: () => number, pieces = 14): number[] {
  const g = geometry(dims);
  const b = empty(dims);
  const put = (p: number) => {
    for (;;) {
      const i = Math.floor(random() * g.cells);
      if (b[i] === 0) return void (b[i] = p);
    }
  };
  put(KING);
  put(-KING);
  for (let n = 0; n < pieces; n++) put((random() < 0.5 ? 1 : -1) * (1 + Math.floor(random() * 5)));
  return b;
}

describe('the board', () => {
  it('has 125, 256 and 1024 squares, and every square a name', () => {
    expect(DIMS.map((d) => geometry(d).cells)).toEqual([125, 256, 1024]);
    expect(squareName(4, 0)).toBe('1·1·1·1');
    expect(squareName(3, 124)).toBe('5·5·5');
    expect(new Set(Array.from({ length: 1024 }, (_, i) => squareName(5, i))).size).toBe(1024);
  });

  it('sets 3D up as Raumschach, with bishops where the unicorns stood', () => {
    const b = startBoard(3);
    const row = (y: number, z: number) => [0, 1, 2, 3, 4].map((x) => b[at(3, [x, y, z])]);
    expect(row(0, 0)).toEqual([ROOK, KNIGHT, KING, KNIGHT, ROOK]);
    expect(row(0, 1)).toEqual([BISHOP, BISHOP, QUEEN, BISHOP, BISHOP]);
    expect(row(1, 0)).toEqual(Array(5).fill(PAWN));
    expect(row(1, 1)).toEqual(Array(5).fill(PAWN));
    expect(row(4, 4)).toEqual([-ROOK, -KNIGHT, -KING, -KNIGHT, -ROOK]);
    expect(row(4, 3)).toEqual([-BISHOP, -BISHOP, -QUEEN, -BISHOP, -BISHOP]);
    expect(row(3, 3)).toEqual(Array(5).fill(-PAWN));
  });

  it('gives 20, 32 and 64 pieces a side as mirror images, kings facing each other', () => {
    for (const [dims, n] of [
      [3, 20],
      [4, 32],
      [5, 64],
    ] as const) {
      const g = geometry(dims);
      const b = startBoard(dims);
      expect(b.filter((p) => p > 0).length).toBe(n);
      expect(b.filter((p) => p < 0).length).toBe(n);
      expect(b.filter((p) => p === PAWN).length).toBe(n / 2);
      for (let i = 0; i < g.cells; i++) {
        const mirror = at(dims, g.coords[i]!.map((v, a) => (a === 0 ? v : g.side - 1 - v)));
        expect(b[mirror]).toBe(b[i] ? -b[i]! : 0);
      }
      expect(g.coords[kingOf(b, GOLD)]![0]).toBe(g.coords[kingOf(b, GARNET)]![0]);
      expect(b.filter((p) => p === QUEEN).length).toBe(1);
      // Bishops on both colours.
      const shades = new Set(b.flatMap((p, i) => (p === BISHOP ? [g.coords[i]!.reduce((s, v) => s + v, 0) % 2] : [])));
      expect(shades.size).toBe(2);
    }
  });

  it('leaves nothing to take on the first move in 4D and 5D, and only defended pawns in 3D', () => {
    for (const dims of [4, 5] as const) {
      const b = startBoard(dims);
      for (const side of [GOLD, GARNET]) expect(pseudoMoves(dims, b, side).filter((m) => b[m.to] !== 0)).toEqual([]);
    }
    const b = startBoard(3);
    for (const m of pseudoMoves(3, b, GOLD).filter((m) => b[m.to] !== 0)) {
      expect(b[m.to]).toBe(-PAWN);
      expect(attacked(3, b, m.to, GARNET)).toBe(true);
    }
  });
});

describe('the pieces', () => {
  it('move as the rules say in every dimension, checked the slow way', { timeout: 60_000 }, () => {
    for (const dims of DIMS) {
      const random = seeded(dims * 7);
      for (let n = 0; n < (dims === 5 ? 6 : 20); n++) {
        const b = randomBoard(dims, random, dims === 5 ? 24 : 14);
        for (let i = 0; i < b.length; i++) if (b[i]) expect(sorted(reach(dims, b, i)), `${dims}D piece ${b[i]} at ${squareName(dims, i)}`).toEqual(bruteReach(dims, b, i));
      }
    }
  });

  it('know when a king is in check, and never move into it', { timeout: 60_000 }, () => {
    for (const dims of DIMS) {
      const random = seeded(dims * 11);
      for (let n = 0; n < (dims === 5 ? 2 : 10); n++) {
        const b = randomBoard(dims, random, dims === 5 ? 12 : 14);
        for (const side of [GOLD, GARNET]) {
          expect(inCheck(dims, b, side)).toBe(bruteCheck(dims, b, side));
          const legal = legalMoves(dims, b, side).map((m) => `${m.from}>${m.to}`);
          const expected = pseudoMoves(dims, b, side)
            .filter((m) => {
              const c = b.slice();
              c[m.to] = c[m.from]!;
              c[m.from] = 0;
              return !bruteCheck(dims, c, side);
            })
            .map((m) => `${m.from}>${m.to}`);
          expect(legal.length).toBe(expected.length);
          expect(new Set(legal)).toEqual(new Set(expected));
        }
      }
    }
  });

  it('a pawn steps forward along any direction but X, and takes one forward and one along X', () => {
    const b = empty(4);
    const p = at(4, [1, 1, 1, 1]);
    b[p] = PAWN;
    b[at(4, [0, 0, 0, 0])] = KING;
    b[at(4, [3, 3, 3, 0])] = -KING;
    b[at(4, [2, 2, 1, 1])] = -KNIGHT; // takes: forward on Y, one along X
    b[at(4, [1, 1, 2, 1])] = -ROOK; // blocks the step forward on Z
    b[at(4, [0, 1, 2, 1])] = GOLD * ROOK; // its own piece: not taken
    expect(sorted(reach(4, b, p))).toEqual(sorted([at(4, [1, 2, 1, 1]), at(4, [1, 1, 1, 2]), at(4, [2, 2, 1, 1])]));
  });

  it('a pawn becomes a queen on the row the enemy king starts on, and turns back into a pawn when taken back', () => {
    const b = empty(3);
    b[at(3, [0, 3, 4])] = PAWN;
    b[at(3, [4, 0, 0])] = KING;
    b[at(3, [4, 2, 2])] = -KING;
    let g = game(3, b);
    g = play(g, { from: at(3, [0, 3, 4]), to: at(3, [0, 4, 4]) });
    expect(g.board[at(3, [0, 4, 4])]).toBe(QUEEN);
    expect(g.history.at(-1)!.promo).toBe(true);
    // A pawn at the far end of Y alone isn't there yet.
    const b2 = empty(3);
    b2[at(3, [0, 3, 2])] = PAWN;
    b2[at(3, [4, 0, 0])] = KING;
    b2[at(3, [4, 2, 4])] = -KING;
    const g2 = play(game(3, b2), { from: at(3, [0, 3, 2]), to: at(3, [0, 4, 2]) });
    expect(g2.board[at(3, [0, 4, 2])]).toBe(PAWN);
    // Taking moves back replays the game from the start.
    const real = undo(play(newGame({ dims: 3, opponent: 'friend', you: GOLD, id: 2 }), legalMoves(3, startBoard(3), GOLD)[0]!));
    expect(real.board).toEqual(startBoard(3));
  });
});

/** A 3D position: Garnet's king in the corner, about to be mated by Gold's queen. */
function mateBoard() {
  const b = empty(3);
  b[at(3, [4, 4, 4])] = KING;
  b[at(3, [2, 0, 4])] = QUEEN;
  b[at(3, [0, 1, 4])] = ROOK;
  b[at(3, [0, 4, 1])] = ROOK;
  b[at(3, [0, 0, 0])] = -KING;
  return b;
}

describe('a game', () => {
  it('plays, refuses illegal moves, and takes moves back', () => {
    let g = newGame({ dims: 4, opponent: 'friend', you: GOLD, id: 1 });
    const first = legalMoves(4, g.board, GOLD)[0]!;
    expect(isLegal(g, first)).toBe(true);
    expect(isLegal(g, { from: first.from, to: first.from })).toBe(false);
    expect(() => play(g, { from: kingOf(g.board, GARNET), to: 0 })).toThrow();
    g = play(g, first);
    expect(g.turn).toBe(GARNET);
    expect(canUndo(g)).toBe(true);
    const back = undo(g);
    expect(back.board).toEqual(startBoard(4));
    expect(back.turn).toBe(GOLD);
    // Against the computer, taking back goes to your last turn.
    let vs = newGame({ dims: 4, opponent: 'easy', you: GOLD, id: 1 });
    vs = play(vs, first);
    vs = play(vs, legalMoves(4, vs.board, GARNET)[0]!);
    expect(undo(vs).history).toEqual([]);
  });

  it('is won by checkmate', () => {
    const g = play(game(3, mateBoard()), { from: at(3, [2, 0, 4]), to: at(3, [2, 0, 0]) });
    expect(inCheck(3, g.board, GARNET)).toBe(true);
    expect(legalMoves(3, g.board, GARNET)).toEqual([]);
    expect(g.over).toEqual({ winner: GOLD, why: 'checkmate' });
  });

  it('is drawn by stalemate', () => {
    const b = empty(3);
    b[at(3, [4, 4, 4])] = KING;
    for (const c of [
      [1, 4, 0],
      [1, 4, 1],
      [0, 4, 1],
      [0, 1, 4],
    ])
      b[at(3, c)] = ROOK;
    b[at(3, [0, 0, 0])] = -KING;
    const g = game(3, b, GARNET);
    expect(inCheck(3, b, GARNET)).toBe(false);
    expect(ending(g)).toEqual({ winner: 0, why: 'stalemate' });
  });

  it('is drawn with only the kings, after 50 quiet moves each, and on a third repetition', () => {
    const b = empty(4);
    b[at(4, [0, 0, 0, 0])] = KING;
    b[at(4, [3, 3, 3, 3])] = -KING;
    expect(ending(game(4, b))).toEqual({ winner: 0, why: 'kings' });
    b[at(4, [1, 0, 0, 0])] = ROOK;
    expect(ending(game(4, b))).toBeNull();
    expect(ending(game(4, b, GOLD, { quiet: QUIET_LIMIT }))).toEqual({ winner: 0, why: 'fifty' });

    let g = newGame({ dims: 4, opponent: 'friend', you: GOLD, id: 1 });
    const knight = (side: Side) => legalMoves(4, g.board, side).find((m) => Math.abs(g.board[m.from]!) === KNIGHT)!;
    const out = [knight(GOLD)];
    g = play(g, out[0]!);
    out.push(knight(GARNET));
    g = play(g, out[1]!);
    for (let round = 0; round < 2 && !g.over; round++) {
      g = play(g, { from: out[0]!.to, to: out[0]!.from });
      g = play(g, { from: out[1]!.to, to: out[1]!.from });
      if (g.over) break;
      g = play(g, out[0]!);
      g = play(g, out[1]!);
    }
    expect(g.over).toEqual({ winner: 0, why: 'repetition' });
  });

  it('can be resigned', () => {
    const g = resign(newGame({ dims: 3, opponent: 'friend', you: GOLD, id: 1 }), GOLD);
    expect(g.over).toEqual({ winner: GARNET, why: 'resigned' });
  });

  it('counts what has been taken', () => {
    const b = mateBoard();
    b[at(3, [2, 0, 2])] = -KNIGHT;
    const g = play(game(3, b), { from: at(3, [2, 0, 4]), to: at(3, [2, 0, 2]) });
    expect(captured(g)).toEqual({ gold: [], garnet: [KNIGHT] });
  });

  it('reads saved games back, and nothing else', () => {
    const g = newGame({ dims: 5, opponent: 'hard', you: GARNET, id: 9 });
    expect(isGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    expect(isGame(null)).toBe(false);
    expect(isGame({ ...g, v: 1 })).toBe(false);
    expect(isGame({ ...g, board: g.board.slice(1) })).toBe(false);
    expect(isGame({ ...g, board: g.board.map((p) => (p === KING ? 0 : p)) })).toBe(false);
    expect(isGame({ ...g, opponent: 'expert' })).toBe(false);
    expect(isGame({ ...g, history: [{ from: 0, to: 1, took: 0 }] })).toBe(false);
  });
});

describe('the computer', () => {
  it('finds checkmate in one', () => {
    for (const level of ['normal', 'hard'] as const) expect(bestMove(game(3, mateBoard()), level, seeded(1))).toEqual({ from: at(3, [2, 0, 4]), to: at(3, [2, 0, 0]) });
  });

  it('takes a queen left hanging, and only plays legal moves', () => {
    const b = empty(4);
    b[at(4, [0, 0, 0, 0])] = KING;
    b[at(4, [0, 3, 0, 0])] = ROOK;
    b[at(4, [3, 3, 3, 3])] = -KING;
    b[at(4, [0, 3, 2, 0])] = -QUEEN;
    expect(bestMove(game(4, b), 'normal', seeded(2))).toEqual({ from: at(4, [0, 3, 0, 0]), to: at(4, [0, 3, 2, 0]) });
  });

  it('plays long games legally on every board', { timeout: 120_000 }, () => {
    for (const dims of DIMS) {
      const random = seeded(dims);
      let g = newGame({ dims, opponent: 'easy', you: GOLD, id: 1 });
      const plies = { 3: 40, 4: 24, 5: 12 }[dims];
      for (let n = 0; n < plies && !g.over; n++) {
        const m = bestMove(g, 'easy', random);
        expect(m).not.toBeNull();
        expect(targets(dims, g.board, m!.from)).toContain(m!.to);
        g = play(g, m!);
      }
      expect(g.history.length).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('the layout', () => {
  it('gives every square its own place, inside the board', () => {
    for (const dims of DIMS)
      for (const o of orientations(dims)) {
        const l = layout(dims, o);
        const seen = new Set<string>();
        for (let i = 0; i < geometry(dims).cells; i++) {
          expect(l.x[i]).toBeGreaterThanOrEqual(0);
          expect(l.y[i]).toBeGreaterThanOrEqual(0);
          expect(l.x[i]! + 1).toBeLessThanOrEqual(l.width + 1e-9);
          expect(l.y[i]! + 1).toBeLessThanOrEqual(l.height + 1e-9);
          seen.add(`${l.x[i]},${l.y[i]}`);
        }
        expect(seen.size).toBe(geometry(dims).cells);
        expect(l.boards.length).toBe(geometry(dims).cells / geometry(dims).side ** 2);
        expect([...l.across, ...l.down, ...(l.wrap ? [l.wrap.axis] : [])].sort()).toEqual([...Array(dims).keys()]);
        expect(placeOf(l, 0)).toEqual({ dir: 'across', level: 0 });
        expect(placeOf(l, 1)).toEqual({ dir: 'down', level: 0 });
      }
  });

  it('puts the 5D blocks two by two when that gives bigger squares', () => {
    const l = layout(5, 'square');
    expect(l.blocks.length).toBe(4);
    expect(placeOf(l, 4)).toEqual({ dir: 'blocks', level: 2 });
    expect(Math.abs(l.width - l.height)).toBeLessThan(1e-9);
    expect(bestLayout(5, 800, 700).layout.orientation).toBe('square');
  });

  it('picks the shape that gives the biggest squares', () => {
    expect(bestLayout(3, 1200, 500).layout.orientation).toBe('wide');
    expect(bestLayout(3, 360, 700).layout.orientation).toBe('tall');
    expect(bestLayout(5, 2400, 400).layout.orientation).toBe('wide');
  });

  it('steps along a direction and stops at the edge', () => {
    expect(stepAlong(3, 0, 2, 1)).toBe(at(3, [0, 0, 1]));
    expect(stepAlong(3, 0, 2, -1)).toBe(0);
    expect(stepAlong(5, at(5, [2, 2, 2, 2, 2]), 4, 1)).toBe(at(5, [2, 2, 2, 2, 3]));
    expect(stepAlong(5, at(5, [2, 2, 2, 2, 3]), 4, 1)).toBe(at(5, [2, 2, 2, 2, 3]));
  });
});
