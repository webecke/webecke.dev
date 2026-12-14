// Tidepool's rules: the pool, moving and shoving shells, sinking them, the end, and the computer players.
import { describe, expect, it } from 'vitest';
import { CELLS, MAX_PLY, PIECES, SEA_WIN, botMove, cellAt, checkMove, legalMoves, lostOf, mirror, newGame, parseMove, play, startCells, tidepool, viewFor, type Piece, type State } from '../shared/tidepool';

const E = 0, NE = 1, NW = 2, W = 3, SE = 5;
const at = (q: number, r: number) => cellAt(q, r);

/** A pool with only these shells (seat 0's, then seat 1's) and no rocks unless given. */
function pool(mine: [number, number][], theirs: [number, number][], rocks: [number, number][] = [], turn: 0 | 1 = 0): State {
  const pieces: Piece[] = [
    ...mine.map(([q, r]) => ({ seat: 0 as const, cell: at(q, r) })),
    ...theirs.map(([q, r]) => ({ seat: 1 as const, cell: at(q, r) })),
  ].map((p, id) => ({ ...p, id }));
  return { ...newGame(), pieces, rocks: rocks.map(([q, r]) => at(q, r)), turn };
}
const ok = (s: State, seat: number, cells: [number, number][], dir: number) => {
  const r = play(s, seat, { cells: cells.map(([q, r]) => at(q, r)), dir });
  if ('error' in r) throw new Error(r.error);
  return r;
};
const why = (s: State, seat: number, cells: [number, number][], dir: number) => checkMove(s, seat, { cells: cells.map(([q, r]) => at(q, r)), dir });
const cellOf = (s: State, id: number) => s.pieces.find((p) => p.id === id)!.cell;

describe('the pool', () => {
  it('has 61 cells, 11 shells a side and two rocks across the middle from each other', () => {
    expect(CELLS).toHaveLength(61);
    for (let i = 0; i < 20; i++) {
      const s = newGame();
      expect(s.pieces.filter((p) => p.seat === 0)).toHaveLength(PIECES);
      expect(s.pieces.filter((p) => p.seat === 1)).toHaveLength(PIECES);
      expect(s.rocks[1]).toBe(mirror(s.rocks[0]!));
      expect(s.rocks[0]).not.toBe(s.rocks[1]);
      for (const r of s.rocks) expect(s.pieces.some((p) => p.cell === r)).toBe(false);
    }
    expect(startCells(1).map(mirror).sort()).toEqual(startCells(0).sort());
  });
});

describe('moving', () => {
  it('steps one shell into an empty cell, then it’s the other player’s move', () => {
    const s = ok(pool([[0, 0]], [[0, -4]]), 0, [[0, 0]], E);
    expect(cellOf(s, 0)).toBe(at(1, 0));
    expect(s.turn).toBe(1);
    expect(why(s, 0, [[1, 0]], E)).toMatch(/not your move/);
  });

  it('won’t move the other player’s shells or step into the sea', () => {
    const s = pool([[4, 0]], [[0, 0]]);
    expect(why(s, 0, [[0, 0]], E)).toMatch(/own shells/);
    expect(why(s, 0, [[4, 0]], E)).toMatch(/sea/);
  });

  it('moves a line along itself, and sideways only into empty cells', () => {
    let s = pool([[-1, 0], [0, 0], [1, 0]], [[0, -4]]);
    s = ok(s, 0, [[1, 0], [-1, 0], [0, 0]], W);
    expect([0, 1, 2].map((id) => cellOf(s, id))).toEqual([at(-2, 0), at(-1, 0), at(0, 0)]);
    s = { ...s, turn: 0 };
    s = ok(s, 0, [[-2, 0], [-1, 0], [0, 0]], SE);
    expect([0, 1, 2].map((id) => cellOf(s, id))).toEqual([at(-2, 1), at(-1, 1), at(0, 1)]);
    const blocked = pool([[0, 0], [1, 0]], [[1, 1]]);
    expect(why(blocked, 0, [[0, 0], [1, 0]], SE)).toMatch(/empty cells/);
  });

  it('refuses shells that aren’t one straight touching line', () => {
    const s = pool([[0, 0], [2, 0], [0, 1]], [[0, -4]]);
    expect(why(s, 0, [[0, 0], [2, 0]], E)).toMatch(/straight line/);
    expect(why(s, 0, [[2, 0], [0, 1]], E)).toMatch(/straight line/);
  });
});

describe('shoving', () => {
  it('lets 2 shove 1 and 3 shove 2, but not 1 shove 1 or 2 shove 2', () => {
    let s = ok(pool([[-1, 0], [0, 0]], [[1, 0]]), 0, [[-1, 0], [0, 0]], E);
    expect(cellOf(s, 2)).toBe(at(2, 0));
    s = ok(pool([[-2, 0], [-1, 0], [0, 0]], [[1, 0], [2, 0]]), 0, [[-2, 0], [-1, 0], [0, 0]], E);
    expect([3, 4].map((id) => cellOf(s, id))).toEqual([at(2, 0), at(3, 0)]);
    expect(why(pool([[0, 0]], [[1, 0]]), 0, [[0, 0]], E)).toMatch(/can’t shove/);
    expect(why(pool([[-1, 0], [0, 0]], [[1, 0], [2, 0]]), 0, [[-1, 0], [0, 0]], E)).toMatch(/only shove 1/);
    expect(why(pool([[-2, 0], [-1, 0], [0, 0]], [[1, 0], [2, 0], [3, 0]]), 0, [[-2, 0], [-1, 0], [0, 0]], E)).toMatch(/not 3/);
  });

  it('is stopped by a rock or your own shell behind theirs', () => {
    expect(why(pool([[-1, 0], [0, 0]], [[1, 0]], [[2, 0]]), 0, [[-1, 0], [0, 0]], E)).toMatch(/rock/);
    expect(why(pool([[-1, 0], [0, 0], [2, 0]], [[1, 0]]), 0, [[-1, 0], [0, 0]], E)).toMatch(/own shell/);
    expect(why(pool([[0, 0]], [[0, -4]], [[1, 0]]), 0, [[0, 0]], E)).toMatch(/rock/);
  });

  it('sinks a shell shoved over the edge', () => {
    const s = ok(pool([[2, -1], [3, -1]], [[4, -1]]), 0, [[2, -1], [3, -1]], E);
    expect(cellOf(s, 2)).toBeNull();
    expect(lostOf(s)).toEqual([0, 1]);
    expect(s.log.at(-1)).toMatchObject({ seat: 0, sunk: 1 });
    // Diagonally too.
    const d = ok(pool([[0, 2], [0, 3]], [[0, 1]]), 0, [[0, 2], [0, 3]], NW);
    expect(cellOf(d, 2)).toBe(at(0, 0));
    expect(NE).toBe(1);
  });
});

describe('the end', () => {
  it(`goes to whoever sinks ${SEA_WIN} first`, () => {
    let s = pool([[2, -1], [3, -1]], [[4, -1], [0, -4]]);
    s = { ...s, pieces: [...s.pieces, ...[0, 1, 2].map((i) => ({ id: 10 + i, seat: 1 as const, cell: null }))] };
    s = ok(s, 0, [[2, -1], [3, -1]], E);
    expect(s.places).toEqual([1, 2]);
    expect(tidepool.toAct(s)).toEqual([]);
    expect(checkMove(s, 1, { cells: [at(0, -4)], dir: SE })).toMatch(/over/);
  });

  it('after the last move, goes to whoever lost fewer, or is a draw', () => {
    const base = pool([[0, 0]], [[0, -4]]);
    const s = { ...base, log: Array.from({ length: MAX_PLY - 1 }, () => ({ seat: 0 as const, move: null, steps: [], sunk: 0 })), turn: 1 as const };
    const end = play(s, 1, { cells: [at(0, -4)], dir: SE });
    expect('error' in end ? null : end.places).toEqual([1, 1]);
  });

  it('skips the move of a player whose clock runs out', () => {
    const s = newGame({ clock: 30 }, Math.random, 1000);
    expect(tidepool.deadline!(s)).toBe(31_000);
    expect(tidepool.timeout!(s, { now: 20_000, rand: Math.random })).toBeNull();
    const after = tidepool.timeout!(s, { now: 31_000, rand: Math.random })!;
    expect(after.turn).toBe(1);
    expect(after.log.at(-1)).toMatchObject({ seat: 0, move: null });
    expect(after.deadline).toBe(61_000);
  });
});

describe('as a table game', () => {
  it('checks what the page sends', () => {
    expect(parseMove({ cells: [1, 2], dir: 3 })).toEqual({ cells: [1, 2], dir: 3 });
    expect(parseMove({ cells: [1, 2, 3, 4], dir: 3 })).toBeNull();
    expect(parseMove({ cells: [1.5], dir: 3 })).toBeNull();
    expect(parseMove({ cells: [1], dir: 'e' })).toBeNull();
    expect(tidepool.parseOptions({ clock: 30 })).toEqual({ clock: 30 });
    expect(tidepool.parseOptions({ clock: 31 })).toBeNull();
  });

  it('shows everyone the whole pool, with what each side has lost', () => {
    const s = newGame();
    const v = viewFor(s, null, 0);
    expect(v.pieces).toEqual(s.pieces);
    expect(v.lost).toEqual([0, 0]);
    expect(tidepool.toAct(s)).toEqual([0]);
  });
});

describe('the computer players', () => {
  it('always make a legal move, and hard beats easy', () => {
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let s = newGame({ clock: 0 }, rand);
    while (!s.places) {
      const m = botMove(s, s.turn, s.turn === 0 ? 'hard' : 'easy', rand);
      expect(checkMove(s, s.turn, m)).toBeNull();
      const r = play(s, s.turn, m);
      if ('error' in r) throw new Error(r.error);
      s = r;
    }
    expect(s.places).toEqual([1, 2]);
  }, 30_000);

  it('take a shell that’s there for the shoving', () => {
    const s = pool([[2, -1], [3, -1], [-3, 3]], [[4, -1], [-3, -1]]);
    for (const level of ['easy', 'medium', 'hard'] as const) {
      const m = botMove(s, 0, level, () => 0.9);
      const r = play(s, 0, m);
      expect('error' in r ? null : lostOf(r)).toEqual([0, 1]);
    }
    expect(legalMoves(s, 0).length).toBeGreaterThan(5);
  });
});
