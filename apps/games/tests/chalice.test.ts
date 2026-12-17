// Chalice: the board in 3 to 5 dimensions, the pieces, the endings, the computer player
// (shared/chalice/) and how the board is laid out flat (src/games/chalice/layout.ts).
import { describe, expect, it } from 'vitest';
import { bestMove, seeded } from '../shared/chalice/ai';
import {
  CHALICE,
  DIMS,
  GARNET,
  GOLD,
  LEAPER,
  QUIET_LIMIT,
  SEER,
  SQUIRE,
  TOWER,
  attacked,
  canUndo,
  captured,
  chaliceOf,
  geometry,
  isGame,
  isLegal,
  leavesChaliceOpen,
  movesFor,
  newGame,
  pieceCount,
  play,
  resign,
  squareName,
  startBoard,
  targets,
  undo,
  type Dims,
  type Game,
  type Side,
} from '../shared/chalice/rules';
import { bestLayout, layout, placeOf, stepAlong } from '../src/games/chalice/layout';

const at = (dims: Dims, c: number[]) => c.reduce((sum, v, a) => sum + v * geometry(dims).stride[a]!, 0);
const empty = (dims: Dims) => new Array<number>(geometry(dims).cells).fill(0);
const game = (dims: Dims, board: number[], turn: Side = GOLD, extra: Partial<Game> = {}): Game => ({ ...newGame({ dims, opponent: 'friend', you: GOLD, id: 1 }), board, turn, ...extra });
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);

/** Where a piece may go, worked out the slow way from its coordinates. */
function bruteTargets(dims: Dims, board: number[], from: number): number[] {
  const g = geometry(dims);
  const p = board[from]!;
  const side = Math.sign(p);
  const a = g.coords[from]!;
  const out: number[] = [];
  const clear = (to: number) => {
    // Every square strictly between on a straight or diagonal line is empty.
    const b = g.coords[to]!;
    const d = b.map((v, i) => v - a[i]!);
    const n = Math.max(...d.map(Math.abs));
    for (let k = 1; k < n; k++) if (board[at(dims, a.map((v, i) => v + (d[i]! / n) * k))] !== 0) return false;
    return true;
  };
  for (let to = 0; to < g.cells; to++) {
    if (to === from) continue;
    const q = board[to]!;
    if (Math.sign(q) === side) continue;
    const d = g.coords[to]!.map((v, i) => v - a[i]!);
    const moved = d.filter((v) => v !== 0);
    const sizes = sorted(moved.map(Math.abs));
    const kind = Math.abs(p);
    let ok = false;
    if (kind === TOWER) ok = moved.length === 1 && clear(to);
    else if (kind === SEER) ok = moved.length === 2 && sizes[0] === sizes[1] && clear(to);
    else if (kind === LEAPER) ok = moved.length === 2 && sizes[0] === 1 && sizes[1] === 2;
    else if (kind === CHALICE) ok = (moved.length === 1 || moved.length === 2) && sizes.every((s) => s === 1);
    else if (kind === SQUIRE) {
      const forward = moved.every((v) => v === side);
      ok = forward && ((moved.length === 1 && q === 0) || (moved.length === 2 && q !== 0));
    }
    if (ok) out.push(to);
  }
  return out;
}

describe('the board', () => {
  it('has 64, 256 and 243 squares, and every square a name', () => {
    expect(geometry(3).cells).toBe(64);
    expect(geometry(4).cells).toBe(256);
    expect(geometry(5).cells).toBe(243);
    expect(squareName(4, at(4, [1, 0, 3, 2]))).toBe('2·1·4·3');
  });

  it('sets the sides up as mirror images, with nothing to take on the first move', () => {
    for (const dims of DIMS) {
      const b = startBoard(dims);
      const pieces = { 3: 8, 4: 16, 5: 16 }[dims];
      expect(pieceCount(b)).toEqual([pieces, pieces]);
      for (let i = 0; i < b.length; i++) expect(b[i]).toBe(-b[b.length - 1 - i]! || 0);
      expect(chaliceOf(b, GOLD)).toBe(0);
      expect(chaliceOf(b, GARNET)).toBe(b.length - 1);
      for (const side of [GOLD, GARNET] as const) {
        const moves = movesFor(dims, b, side);
        expect(moves.length).toBeGreaterThan(10);
        expect(moves.filter((m) => b[m.to] !== 0)).toEqual([]);
      }
    }
  });
});

describe('the pieces', () => {
  it('move as the rules say, in every dimension, alone on the board', () => {
    for (const dims of DIMS) {
      const g = geometry(dims);
      for (const kind of [SQUIRE, LEAPER, SEER, TOWER, CHALICE])
        for (const side of [GOLD, GARNET] as const)
          for (let from = 0; from < g.cells; from += 7) {
            const b = empty(dims);
            b[from] = kind * side;
            expect(sorted(targets(dims, b, from)), `${dims}D ${kind} at ${from}`).toEqual(sorted(bruteTargets(dims, b, from)));
          }
    }
  });

  it('are blocked, and take, as the rules say in busy positions', () => {
    const random = seeded(7);
    for (const dims of DIMS) {
      const g = geometry(dims);
      for (let n = 0; n < 40; n++) {
        const b = empty(dims);
        for (let i = 0; i < g.cells; i++) if (random() < 0.3) b[i] = (1 + Math.floor(random() * 5)) * (random() < 0.5 ? 1 : -1);
        for (let from = 0; from < g.cells; from++) if (b[from]) expect(sorted(targets(dims, b, from))).toEqual(sorted(bruteTargets(dims, b, from)));
      }
    }
  });

  it('a Squire steps away from home and takes along two directions at once', () => {
    const b = empty(3);
    const from = at(3, [1, 1, 1]);
    b[from] = SQUIRE;
    b[at(3, [2, 1, 1])] = -TOWER; // blocks a step; can't be taken straight ahead
    b[at(3, [2, 2, 1])] = -SEER; // can be taken
    b[at(3, [0, 0, 1])] = -LEAPER; // behind: never
    expect(sorted(targets(3, b, from))).toEqual(sorted([at(3, [1, 2, 1]), at(3, [1, 1, 2]), at(3, [2, 2, 1])]));
  });

  it('knows what is under attack, and which moves leave the Chalice open', () => {
    const b = empty(4);
    b[at(4, [0, 0, 0, 0])] = CHALICE;
    b[at(4, [0, 0, 0, 3])] = -TOWER;
    b[at(4, [0, 0, 0, 2])] = SEER; // in the way
    expect(attacked(4, b, 0, GARNET)).toBe(false);
    const g = game(4, b);
    expect(leavesChaliceOpen(g, { from: at(4, [0, 0, 0, 2]), to: at(4, [1, 0, 1, 2]) })).toBe(true);
    expect(leavesChaliceOpen(g, { from: 0, to: at(4, [1, 0, 0, 0]) })).toBe(false);
  });
});

describe('a game', () => {
  it('plays, refuses illegal moves, and takes moves back', () => {
    let g = newGame({ dims: 3, opponent: 'friend', you: GOLD, id: 1 });
    const m = movesFor(3, g.board, GOLD)[0]!;
    expect(isLegal(g, { from: m.from, to: m.from })).toBe(false);
    expect(() => play(g, { from: g.board.length - 1, to: 0 })).toThrow();
    const after = play(g, m);
    expect(after.turn).toBe(GARNET);
    expect(after.quiet).toBe(1);
    expect(canUndo(after)).toBe(true);
    expect(undo(after)).toEqual(g);
    // Against the computer, taking back goes back to your turn.
    g = newGame({ dims: 3, opponent: 'easy', you: GOLD, id: 1 });
    const two = play(play(g, m), movesFor(3, play(g, m).board, GARNET)[0]!);
    expect(undo(two)).toEqual(g);
    expect(canUndo(g)).toBe(false);
  });

  it('is won by taking the Chalice', () => {
    const b = empty(3);
    b[0] = CHALICE;
    b[5] = SQUIRE;
    b[at(3, [3, 0, 0])] = TOWER;
    b[at(3, [3, 3, 3])] = -CHALICE;
    b[at(3, [3, 3, 0])] = -SQUIRE;
    b[at(3, [0, 3, 3])] = -SQUIRE;
    const end = play(game(3, b), { from: at(3, [3, 0, 0]), to: at(3, [3, 3, 0]) });
    expect(end.over).toBeNull();
    expect(captured(end).garnet).toEqual([SQUIRE]);
    const b2 = end.board.slice();
    const won = play(game(3, b2, GOLD), { from: at(3, [3, 3, 0]), to: at(3, [3, 3, 3]) });
    expect(won.over).toEqual({ winner: GOLD, why: 'chalice' });
  });

  it('is lost by the side left with only its Chalice', () => {
    const b = empty(3);
    b[0] = CHALICE;
    b[at(3, [0, 3, 0])] = TOWER;
    b[at(3, [3, 3, 3])] = -CHALICE;
    b[at(3, [0, 3, 3])] = -SEER;
    const g = play(game(3, b), { from: at(3, [0, 3, 0]), to: at(3, [0, 3, 3]) });
    expect(g.over).toEqual({ winner: GOLD, why: 'bare' });
  });

  it('is lost by the side with no move', () => {
    // Garnet's Chalice sits in the corner, walled in by its own Squires, which all point
    // into the corner and can't move either.
    const b = empty(3);
    b[at(3, [3, 3, 3])] = CHALICE;
    b[at(3, [3, 3, 2])] = TOWER;
    b[0] = -CHALICE;
    for (const c of geometry(3).steps[0]!) b[c] = -SQUIRE;
    const g = play(game(3, b), { from: at(3, [3, 3, 2]), to: at(3, [3, 3, 1]) });
    expect(movesFor(3, g.board, GARNET)).toEqual([]);
    expect(g.over).toEqual({ winner: GOLD, why: 'stuck' });
  });

  it('ends after a long quiet spell, the bigger side winning', () => {
    const b = startBoard(3);
    b[at(3, [1, 1, 1])] = 0; // Gold is a Squire down
    const g = game(3, b, GOLD, { quiet: QUIET_LIMIT - 1 });
    const end = play(g, movesFor(3, b, GOLD).find((m) => b[m.to] === 0)!);
    expect(end.over).toEqual({ winner: GARNET, why: 'quiet' });
    const even = play(game(3, startBoard(3), GOLD, { quiet: QUIET_LIMIT - 1 }), movesFor(3, startBoard(3), GOLD)[0]!);
    expect(even.over).toEqual({ winner: 0, why: 'quiet' });
  });

  it('can be resigned', () => {
    const g = resign(newGame({ dims: 5, opponent: 'hard', you: GARNET, id: 1 }), GARNET);
    expect(g.over).toEqual({ winner: GOLD, why: 'resigned' });
  });

  it('reads saved games back, and nothing else', () => {
    const g = play(newGame({ dims: 4, opponent: 'normal', you: GOLD, id: 9 }), movesFor(4, startBoard(4), GOLD)[3]!);
    expect(isGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    expect(isGame(null)).toBe(false);
    expect(isGame({ ...g, dims: 6 })).toBe(false);
    expect(isGame({ ...g, board: g.board.slice(1) })).toBe(false);
    expect(isGame({ ...g, board: g.board.map((p, i) => (i === 3 ? 9 : p)) })).toBe(false);
    expect(isGame({ ...g, opponent: 'grandmaster' })).toBe(false);
    expect(isGame({ ...g, history: [{ from: -1, to: 2, took: 0 }] })).toBe(false);
  });
});

describe('the computer', () => {
  it('takes a Chalice left open', () => {
    for (const dims of DIMS) {
      const g = geometry(dims);
      const b = startBoard(dims);
      // Garnet's Chalice wanders onto the far end of the line of Gold's Tower (axis 0),
      // and the Tower's way is cleared.
      b[g.cells - 1] = 0;
      const open = at(dims, g.coords[0]!.map((_, a) => (a === 0 ? g.side - 1 : 0)));
      b[open] = -CHALICE;
      for (let v = 2; v < g.side - 1; v++) b[at(dims, g.coords[0]!.map((_, a) => (a === 0 ? v : 0)))] = 0;
      const tower = at(dims, g.coords[0]!.map((_, a) => (a === 0 ? 1 : 0)));
      expect(b[tower]).toBe(TOWER);
      expect(targets(dims, b, tower)).toContain(open);
      for (const level of ['easy', 'normal', 'hard'] as const) expect(bestMove({ dims, board: b, turn: GOLD }, level, seeded(1))).toEqual({ from: tower, to: open });
    }
  });

  it('plays whole games to the end on every board', { timeout: 120_000 }, () => {
    for (const dims of DIMS) {
      const random = seeded(dims);
      let g = newGame({ dims, opponent: 'easy', you: GOLD, id: 1 });
      for (let n = 0; n < 600 && !g.over; n++) {
        const m = bestMove(g, n % 2 ? 'easy' : dims === 3 ? 'normal' : 'easy', random);
        expect(m).not.toBeNull();
        g = play(g, m!);
      }
      expect(g.over, `${dims}D`).not.toBeNull();
    }
  });
});

describe('the layout', () => {
  it('gives every square its own place, inside the board', () => {
    for (const dims of DIMS)
      for (const o of ['wide', 'tall'] as const) {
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
        expect([...l.across, ...l.down].sort()).toEqual([...Array(dims).keys()]);
        expect(placeOf(l, 0)).toEqual({ dir: 'across', level: 0 });
        expect(placeOf(l, 1)).toEqual({ dir: 'down', level: 0 });
      }
  });

  it('picks the shape that gives the biggest squares', () => {
    for (const dims of [3, 5] as const) {
      expect(bestLayout(dims, 1200, 500).layout.orientation).toBe('wide');
      expect(bestLayout(dims, 360, 700).layout.orientation).toBe('tall');
    }
  });

  it('steps along a direction and stops at the edge', () => {
    expect(stepAlong(3, 0, 2, 1)).toBe(at(3, [0, 0, 1]));
    expect(stepAlong(3, 0, 2, -1)).toBe(0);
    expect(stepAlong(5, at(5, [2, 2, 2, 2, 1]), 4, 1)).toBe(at(5, [2, 2, 2, 2, 2]));
  });
});
