// Dots and Boxes' rules: drawing lines, closing boxes and going again, the end, the clock, and the computer players.
import { describe, expect, it } from 'vitest';
import { SIZES, botMove, dots, gridOf, newGame, openLines, parseMove, parseOptions, play, scoreOf, viewFor, type Options, type State } from '../shared/dots';
import type { BotLevel } from '../shared/table/rules';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const ok = (r: State | { error: string }): State => {
  if ('error' in r) throw new Error(r.error);
  return r;
};
const go = (s: State, edge: number) => ok(play(s, s.turn, edge));
const why = (r: State | { error: string }) => ('error' in r ? r.error : null);
const game = (size: Options['size'] = 5, clock: Options['clock'] = 0) => newGame({ size, clock }, 1000);
/** A box's lines: top, bottom, left, right. */
const box = (s: State, b: number) => gridOf(s.size).around[b]!;
/** Draws lines for whoever's turn it is, then says it's `turn`'s. */
const drawn = (s: State, edges: number[], turn: 0 | 1 = 0): State => ({ ...edges.reduce(go, s), turn });
/** Everything drawn except these lines, all of it by nobody in particular. */
const only = (size: number, open: number[], turn: 0 | 1 = 0): State => {
  const g = gridOf(size);
  const left = new Set(open);
  const lines = g.lines.map((_, e) => (left.has(e) ? null : (0 as const)));
  const boxes = g.around.map((four, b) => (four.some((e) => left.has(e)) ? null : ((b % 2) as 0 | 1)));
  return { ...newGame({ size: size as Options['size'], clock: 0 }), lines, boxes, turn, log: lines.flatMap((l, edge) => (l === null ? [] : [{ seat: 0 as const, edge, closed: [] }])) };
};

describe('the board', () => {
  it('has the right lines and boxes at each size', () => {
    for (const size of SIZES) {
      const s = game(size);
      expect(s.lines).toHaveLength(2 * size * (size + 1));
      expect(s.boxes).toHaveLength(size * size);
      const g = gridOf(size);
      expect(g.sides.filter((x) => x.length === 1)).toHaveLength(4 * size);
      expect(g.sides.every((x) => x.length === 1 || x.length === 2)).toBe(true);
      expect(g.around.every((four, b) => new Set(four).size === 4 && four.every((e) => g.sides[e]!.includes(b)))).toBe(true);
    }
    // Box 6 of a 5 by 5: second row, second column.
    expect(box(game(), 6).map((e) => gridOf(5).lines[e])).toEqual([
      { across: true, row: 1, col: 1 },
      { across: true, row: 2, col: 1 },
      { across: false, row: 1, col: 1 },
      { across: false, row: 1, col: 2 },
    ]);
  });
});

describe('drawing', () => {
  it('passes the turn after a line that closes nothing', () => {
    const s = go(game(), 0);
    expect(s.lines[0]).toBe(0);
    expect(s.turn).toBe(1);
    expect(s.log).toEqual([{ seat: 0, edge: 0, closed: [] }]);
  });

  it('gives you the box and another go when you close one', () => {
    let s = game();
    const [top, bottom, left, right] = box(s, 0) as [number, number, number, number];
    s = [top, bottom, left].reduce(go, s);
    expect(s.turn).toBe(1);
    s = go(s, right);
    expect(s.boxes[0]).toBe(1);
    expect(scoreOf(s.boxes)).toEqual([0, 1]);
    expect(s.log.at(-1)).toEqual({ seat: 1, edge: right, closed: [0] });
    expect(s.turn).toBe(1);
    expect(go(s, box(s, 24)[1]!).turn).toBe(0);
  });

  it('closes two boxes with one line, for one more go', () => {
    let s = game();
    const shared = box(s, 0)[3]!;
    s = drawn(s, [...box(s, 0), ...box(s, 1)].filter((e) => e !== shared), 0);
    s = go(s, shared);
    expect([s.boxes[0], s.boxes[1]]).toEqual([0, 0]);
    expect(s.log.at(-1)!.closed).toEqual([0, 1]);
    expect(s.turn).toBe(0);
  });

  it('only ever says the player who goes again has to move, so nobody else is told it’s their turn', () => {
    let s = game();
    s = drawn(s, box(s, 0).slice(0, 3), 0);
    expect(dots.toAct(s)).toEqual([0]);
    s = ok(dots.move(s, 0, { edge: box(s, 0)[3]! }, { now: 0, rand: Math.random }));
    expect(dots.toAct(s)).toEqual([0]);
    s = ok(dots.move(s, 0, { edge: box(s, 24)[1]! }, { now: 0, rand: Math.random }));
    expect(dots.toAct(s)).toEqual([1]);
    // All through a game: the seat changes exactly when nothing was closed.
    const rand = seeded(5);
    s = game();
    while (!s.places) {
      const before = dots.toAct(s);
      s = go(s, botMove(s, s.turn, 'medium', rand).edge);
      const again = s.log.at(-1)!.closed.length > 0;
      if (!s.places) expect(dots.toAct(s)).toEqual(again ? before : [1 - before[0]!]);
    }
    expect(dots.toAct(s)).toEqual([]);
  });

  it('refuses a line out of turn, off the board, or already drawn', () => {
    const s = go(game(), 0);
    expect(why(play(s, 0, 1))).toMatch(/not your move/);
    expect(why(play(s, 1, 0))).toMatch(/already drawn/);
    expect(why(play(s, 1, 60))).toMatch(/no line there/);
    expect(why(play(s, 1, -1))).toMatch(/no line there/);
    expect(why(play(s, 1, 1.5))).toMatch(/no line there/);
  });

  it('never changes the state it’s given', () => {
    let s = game();
    s = drawn(s, box(s, 0).slice(0, 3));
    const before = structuredClone(s);
    go(s, box(s, 0)[3]!);
    for (const level of ['easy', 'medium', 'hard'] as const) botMove(s, 0, level, seeded(3));
    viewFor(s, 0, 0);
    expect(s).toEqual(before);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('the end', () => {
  const last = (mine: number, size: Options['size']): State => {
    const e = gridOf(size).around[0]![0]!;
    const s = only(size, [e]);
    return { ...s, boxes: s.boxes.map((_, i) => (i === 0 ? null : i <= mine ? 0 : 1)) };
  };

  it('comes with the last line, to whoever has the most boxes', () => {
    let s = last(12, 5);
    expect(dots.result(s)).toBeNull();
    s = go(s, 0);
    expect(scoreOf(s.boxes)).toEqual([13, 12]);
    expect(dots.result(s)).toEqual([1, 2]);
    expect(dots.toAct(s)).toEqual([]);
    expect(why(play(s, 0, 0))).toMatch(/over/);
    expect(dots.result(go(last(5, 5), 0))).toEqual([2, 1]);
  });

  it('is a draw when they have the same', () => {
    expect(dots.result(go(last(7, 4), 0))).toEqual([1, 1]);
    expect(dots.result(go(last(17, 6), 0))).toEqual([1, 1]);
  });
});

describe('the clock', () => {
  const at = (now: number, r = 0) => ({ now, rand: () => r });

  it('draws a random line for a player who runs out', () => {
    const s = game(5, 30);
    expect(dots.deadline!(s)).toBe(31_000);
    expect(viewFor(s, 0, 11_000).timeLeft).toBe(20_000);
    expect(dots.timeout!(s, at(30_999))).toBeNull();
    const after = dots.timeout!(s, at(31_000, 0.5))!;
    expect(after.log).toEqual([{ seat: 0, edge: 30, closed: [], late: true }]);
    expect(after.turn).toBe(1);
    expect(after.deadline).toBe(61_000);
  });

  it('gives them another go and a fresh clock if it closed a box', () => {
    let s = game(5, 30);
    s = { ...drawn(s, box(s, 0).slice(1)), deadline: 5000 };
    const after = dots.timeout!(s, at(5000, 0))!;
    expect(after.log.at(-1)).toMatchObject({ seat: 0, edge: 0, closed: [0], late: true });
    expect(after.turn).toBe(0);
    expect(after.deadline).toBe(35_000);
  });

  it('plays a whole game out by itself, then stops', () => {
    const rand = seeded(9);
    let s = game(4, 60);
    for (let i = 0; i < 40; i++) s = dots.timeout!(s, { now: s.deadline!, rand })!;
    expect(s.places).not.toBeNull();
    expect(dots.deadline!(s)).toBeNull();
    expect(dots.timeout!(s, at(1e12))).toBeNull();
    expect(viewFor(s, null, 0).timeLeft).toBeNull();
    expect(dots.timeout!(game(), at(1e12))).toBeNull();
  });
});

describe('as a table game', () => {
  it('checks what the page sends', () => {
    expect(parseMove({ edge: 3, more: 1 })).toEqual({ edge: 3 });
    for (const bad of [null, 3, 'x', [], {}, { edge: '3' }, { edge: 1.5 }, { edge: -1 }, { edge: 84 }, { edge: NaN }, { edge: null }]) expect(parseMove(bad)).toBeNull();
    expect(parseOptions({ size: 6, clock: 30, more: 1 })).toEqual({ size: 6, clock: 30 });
    for (const bad of [null, 5, {}, { size: 5 }, { clock: 0 }, { size: 3, clock: 0 }, { size: '5', clock: 0 }, { size: 5, clock: 31 }]) expect(parseOptions(bad)).toBeNull();
    expect(parseOptions(dots.defaultOptions)).toEqual({ size: 5, clock: 0 });
  });

  it('shows everyone the whole board, with the score', () => {
    const s = go(game(), 7);
    expect(viewFor(s, null, 0)).toEqual(viewFor(s, 1, 0));
    expect(viewFor(s, null, 0)).toMatchObject({ size: 5, lines: s.lines, score: [0, 0], turn: 1, timeLeft: null, places: null });
  });
});

/** The most boxes the player to move can end up ahead by from here, trying everything. */
function solve(s: State): number {
  const g = gridOf(s.size);
  const edges = openLines(s);
  const left = g.around.map((four) => four.filter((e) => s.lines[e] === null).length);
  const memo = new Map<number, number>();
  const from = (m: number): number => {
    if (!m) return 0;
    const known = memo.get(m);
    if (known !== undefined) return known;
    let best = -Infinity;
    edges.forEach((e, i) => {
      if (!((m >> i) & 1)) return;
      let closed = 0;
      for (const b of g.sides[e]!) if (--left[b]! === 0) closed++;
      const rest = from(m ^ (1 << i));
      for (const b of g.sides[e]!) left[b]!++;
      best = Math.max(best, closed ? closed + rest : -rest);
    });
    memo.set(m, best);
    return best;
  };
  return from((1 << edges.length) - 1);
}

describe('the computer players', () => {
  /** Plays a game out, checking every move; the score. */
  function match(a: BotLevel, b: BotLevel, size: Options['size'], rand: () => number, times: number[] = []): [number, number] {
    let s = game(size);
    while (!s.places) {
      const from = performance.now();
      const { edge } = botMove(s, s.turn, s.turn === 0 ? a : b, rand);
      times.push(performance.now() - from);
      expect(s.lines[edge]).toBeNull();
      s = go(s, edge);
    }
    return scoreOf(s.boxes);
  }

  it('play legal games at every size, each level beating the one below', () => {
    const rand = seeded(11);
    const times: number[] = [];
    for (const [better, worse] of [['hard', 'easy'], ['hard', 'medium'], ['medium', 'easy']] as const) {
      let won = 0;
      for (let i = 0; i < 12; i++) {
        const size = SIZES[i % 3]!;
        const [x, y] = i % 2 ? match(better, worse, size, rand, times) : match(worse, better, size, rand, times).reverse() as [number, number];
        if (x > y) won++;
      }
      expect(won, `${better} against ${worse}`).toBeGreaterThanOrEqual(10);
    }
    // Nearly every move is quick, however busy the machine running this is.
    times.sort((a, b) => a - b);
    expect(times[Math.floor(times.length * 0.98)]!).toBeLessThan(150);
  }, 30_000);

  it('hard finishes a game perfectly', () => {
    const rand = seeded(21);
    for (let i = 0; i < 12; i++) {
      let s = game(4);
      while (openLines(s).length > 11) s = go(s, botMove(s, s.turn, i % 2 ? 'medium' : 'hard', rand).edge);
      while (!s.places) {
        const best = solve(s);
        const n = go(s, botMove(s, s.turn, 'hard', rand).edge);
        const closed = n.log.at(-1)!.closed.length;
        expect(closed ? closed + solve(n) : -solve(n)).toBe(best);
        s = n;
      }
    }
  });

  it('hard leaves the last 2 boxes of a chain when that wins the next one', () => {
    // The top row and the third row of a 4 by 4 are chains of 4, open at both ends. One end of the top one was just drawn.
    const g = gridOf(4);
    const row = (r: number) => Array.from({ length: 5 }, (_, col) => g.lines.findIndex((l) => !l.across && l.row === r && l.col === col));
    const [, ...top] = row(0);
    let s = only(4, [...top, ...row(2)]);
    s = go(s, botMove(s, 0, 'hard', Math.random).edge);
    s = go(s, botMove(s, 0, 'hard', Math.random).edge);
    expect([s.boxes[0], s.boxes[1], s.turn]).toEqual([0, 0, 0]);
    // The far end, not the box: they get 2, then have to open the other chain.
    expect(botMove(s, 0, 'hard', Math.random).edge).toBe(top[3]);
    // With nothing else left it just takes them.
    const end = { ...s, lines: s.lines.map((l, e) => (row(2).includes(e) ? (0 as const) : l)) };
    expect(botMove(end, 0, 'hard', Math.random).edge).toBe(top[2]);
  });

  it('hard leaves 4 of a loop when that wins what’s left', () => {
    const g = gridOf(5);
    const inner = (a: number, b: number) => g.around[a]!.find((e) => g.around[b]!.includes(e))!;
    // A loop of 4 in the corner, just opened, and the bottom row as a chain of 5.
    const loop = [inner(0, 1), inner(1, 6), inner(6, 5)];
    const s = only(5, [...loop, ...g.lines.flatMap((l, e) => (!l.across && l.row === 4 ? [e] : []))]);
    const { edge } = botMove(s, 0, 'hard', Math.random);
    expect(edge).toBe(loop[1]);
    expect(-solve(go(s, edge))).toBe(solve(s));
  });

  it('opens the shortest chain when it has to', () => {
    const g = gridOf(4);
    const row = (r: number) => g.lines.flatMap((l, e) => (!l.across && l.row === r ? [e] : []));
    // A chain of 4 across the top, one box alone in the bottom corner.
    const lone = [g.around[15]![1]!, g.around[15]![3]!];
    const s = only(4, [...row(0), ...lone]);
    expect(lone).toContain(botMove(s, 0, 'hard', Math.random).edge);
  });

  it('medium takes a box when there is one, and won’t hand one over while it can help it', () => {
    const rand = seeded(4);
    let s = game();
    s = drawn(s, box(s, 12).slice(0, 3));
    expect(botMove(s, 0, 'medium', rand).edge).toBe(box(s, 12)[3]);
    s = drawn(game(), box(s, 12).slice(0, 2));
    for (let i = 0; i < 100; i++) expect(box(s, 12)).not.toContain(botMove(s, 0, 'medium', rand).edge);
  });
});
