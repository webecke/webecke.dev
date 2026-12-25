// Connect 4's rules: dropping discs, every way to win, the draw, the clock, and the computer players.
import { describe, expect, it } from 'vitest';
import { CELLS, botMove, cellAt, connect4, landing, newGame, openColumns, parseMove, parseOptions, play, viewFor, type State } from '../shared/connect4';
import type { BotLevel } from '../shared/table/rules';

/** Plays these columns in turn from an empty board. */
function after(cols: number[] | string, s: State = newGame()): State {
  for (const c of cols) {
    const r = play(s, s.turn, { col: Number(c) });
    if ('error' in r) throw new Error(`${r.error} (column ${c})`);
    s = r;
  }
  return s;
}
const refused = (s: State, seat: number, col: number) => {
  const r = play(s, seat, { col });
  return 'error' in r ? r.error : null;
};
/** Numbers from 0 up to 1, the same every run. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Finds a drawn game by playing at random, away from wins. */
function drawnGame(): State {
  for (let seed = 1; seed < 400; seed++) {
    const rand = seeded(seed);
    let s = newGame();
    while (!s.places) {
      const safe = openColumns(s.cells).filter((col) => !(play(s, s.turn, { col }) as State).lines.length);
      if (!safe.length) break;
      s = play(s, s.turn, { col: safe[Math.floor(rand() * safe.length)]! }) as State;
    }
    if (s.places && !s.lines.length) return s;
  }
  throw new Error('no drawn game found');
}

describe('dropping discs', () => {
  it('starts empty, seat 0 first', () => {
    const s = connect4.start(2, { clock: 0 }, { now: 5, rand: () => 0 });
    expect(s.cells).toEqual(Array(CELLS).fill(-1));
    expect(connect4.toAct(s)).toEqual([0]);
    expect(connect4.result(s)).toBeNull();
  });

  it('falls to the lowest empty cell, and the turn passes', () => {
    const s = after('330');
    expect(s.cells[cellAt(3, 0)]).toBe(0);
    expect(s.cells[cellAt(3, 1)]).toBe(1);
    expect(s.cells[cellAt(0, 0)]).toBe(0);
    expect(connect4.toAct(s)).toEqual([1]);
    expect(s.log).toEqual([
      { seat: 0, col: 3, row: 0, auto: false },
      { seat: 1, col: 3, row: 1, auto: false },
      { seat: 0, col: 0, row: 0, auto: false },
    ]);
  });

  it('refuses a full column, a column that isn’t there, and playing out of turn', () => {
    const s = after('222222');
    expect(landing(s.cells, 2)).toBe(-1);
    expect(openColumns(s.cells)).toEqual([0, 1, 3, 4, 5, 6]);
    expect(refused(s, 0, 2)).toMatch(/full/);
    for (const col of [-1, 7, 1.5, NaN]) expect(refused(s, 0, col)).toMatch(/7 columns/);
    expect(refused(s, 1, 0)).toMatch(/not your move/);
  });

  it('never changes what it’s given, and stays plain JSON', () => {
    const s = after('3344');
    const before = structuredClone(s);
    play(s, 0, { col: 1 });
    for (const level of ['easy', 'medium', 'hard'] as const) botMove(s, 0, level, seeded(1));
    viewFor(s, null, 0);
    expect(s).toEqual(before);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it('shows every seat and a watcher the same board', () => {
    const s = after('334');
    expect(viewFor(s, 0, 0)).toEqual(viewFor(s, 1, 0));
    expect(viewFor(s, null, 0)).toEqual(viewFor(s, 1, 0));
  });
});

describe('winning', () => {
  it('across', () => {
    const s = after('0011223');
    expect(s.places).toEqual([1, 2]);
    expect(s.lines).toEqual([[0, 1, 2, 3]]);
    expect(connect4.toAct(s)).toEqual([]);
    expect(refused(s, 1, 5)).toMatch(/over/);
  });

  it('up, for the second player', () => {
    const s = after('01010161');
    expect(s.places).toEqual([2, 1]);
    expect(s.lines).toEqual([[1, 8, 15, 22]]);
  });

  it('on both slants', () => {
    const up = after('01122323363');
    expect(up.places).toEqual([1, 2]);
    expect(up.lines).toEqual([[cellAt(0, 0), cellAt(1, 1), cellAt(2, 2), cellAt(3, 3)]]);
    const down = after('65544343303');
    expect(down.places).toEqual([1, 2]);
    expect(new Set(down.lines[0])).toEqual(new Set([cellAt(6, 0), cellAt(5, 1), cellAt(4, 2), cellAt(3, 3)]));
  });

  it('three isn’t enough, and a line doesn’t wrap round the edge', () => {
    expect(after('001122').places).toBeNull();
    // Seat 0 on the bottom at 4, 5, 6 and at the start of the next row up.
    expect(after('4051620').places).toBeNull();
  });

  it('a disc can finish a line of 5, or two lines at once', () => {
    const five = after('001133442');
    expect(five.lines).toEqual([[0, 1, 2, 3, 4]]);
    const s: State = { ...newGame(), cells: [...newGame().cells] };
    // Three across to the left, three down below, and the corner they share open.
    for (const [c, r] of [[0, 3], [1, 3], [2, 3], [3, 0], [3, 1], [3, 2]] as const) s.cells[cellAt(c, r)] = 0;
    for (const c of [0, 1, 2]) for (const r of [0, 1, 2]) s.cells[cellAt(c, r)] = 1;
    const two = play(s, 0, { col: 3 }) as State;
    expect(two.lines).toHaveLength(2);
    expect(new Set(two.lines.flat()).size).toBe(7);
  });

  it('a full board with no line is a draw', () => {
    const s = drawnGame();
    expect(s.log).toHaveLength(CELLS);
    expect(s.places).toEqual([1, 1]);
    expect(s.lines).toEqual([]);
    expect(connect4.toAct(s)).toEqual([]);
  });

  it('the very last disc can still win', () => {
    let found = false;
    for (let seed = 1; seed < 3000 && !found; seed++) {
      const rand = seeded(seed);
      let s = newGame();
      while (!s.places) {
        const left = openColumns(s.cells);
        const ok = s.log.length === CELLS - 1 ? left : left.filter((col) => !(play(s, s.turn, { col }) as State).lines.length);
        if (!ok.length) break;
        s = play(s, s.turn, { col: ok[Math.floor(rand() * ok.length)]! }) as State;
      }
      if (s.log.length === CELLS && s.lines.length) {
        found = true;
        expect(s.places).toEqual([2, 1]);
      }
    }
    expect(found).toBe(true);
  });
});

describe('what the page sends', () => {
  it('takes only a column from 0 to 6', () => {
    expect(parseMove({ col: 0 })).toEqual({ col: 0 });
    expect(parseMove({ col: 6, extra: 1 })).toEqual({ col: 6 });
    for (const bad of [null, undefined, 3, '3', [], {}, { col: '3' }, { col: 1.5 }, { col: -1 }, { col: 7 }, { col: NaN }, { col: null }, { col: [3] }]) expect(parseMove(bad)).toBeNull();
  });

  it('takes only the clocks there are', () => {
    for (const clock of [0, 30, 60]) expect(parseOptions({ clock })).toEqual({ clock });
    for (const bad of [null, undefined, 30, {}, [], { clock: '30' }, { clock: 15 }, { clock: null }]) expect(parseOptions(bad)).toBeNull();
  });
});

describe('the clock', () => {
  it('drops a disc in a random open column when it runs out', () => {
    const s = connect4.start(2, { clock: 30 }, { now: 1000, rand: () => 0 });
    expect(connect4.deadline!(s)).toBe(31_000);
    expect(viewFor(s, 0, 11_000).timeLeft).toBe(20_000);
    expect(connect4.timeout!(s, { now: 30_999, rand: () => 0 })).toBeNull();
    const next = connect4.timeout!(s, { now: 31_000, rand: () => 0.99 })!;
    expect(next.log).toEqual([{ seat: 0, col: 6, row: 0, auto: true }]);
    expect(connect4.toAct(next)).toEqual([1]);
    expect(connect4.deadline!(next)).toBe(61_000);
  });

  it('skips full columns, and always gets a game to its end', () => {
    const rand = seeded(7);
    for (let game = 0; game < 50; game++) {
      let s = newGame({ clock: 30 }, 0);
      let turns = 0;
      while (!s.places) {
        const next = connect4.timeout!(s, { now: s.deadline!, rand })!;
        expect(next.log.length).toBe(s.log.length + 1);
        s = next;
        expect(++turns).toBeLessThanOrEqual(CELLS);
      }
      expect(connect4.deadline!(s)).toBeNull();
      expect(connect4.timeout!(s, { now: 1e12, rand })).toBeNull();
    }
  });

  it('never runs on a table without one', () => {
    expect(connect4.deadline!(newGame())).toBeNull();
    expect(connect4.timeout!(newGame(), { now: 1e12, rand: () => 0 })).toBeNull();
  });
});

describe('computer players', () => {
  /** Plays a game out between two levels; returns the end and hard's slowest move. */
  function game(levels: [BotLevel, BotLevel], rand: () => number) {
    let s = newGame();
    let slowest = 0;
    while (!s.places) {
      const level = levels[s.turn];
      const t = performance.now();
      const m = botMove(s, s.turn, level, rand);
      if (level === 'hard') slowest = Math.max(slowest, performance.now() - t);
      const r = play(s, s.turn, m);
      if ('error' in r) throw new Error(`${level}: ${r.error}`);
      s = r;
    }
    return { s, slowest };
  }
  /** `a`'s points out of `n` games against `b`, going first in half of them. */
  function match(a: BotLevel, b: BotLevel, n: number, seed: number) {
    const rand = seeded(seed);
    let points = 0;
    for (let i = 0; i < n; i++) {
      const first = i % 2 === 0;
      const { places } = game(first ? [a, b] : [b, a], rand).s;
      points += places![0] === places![1] ? 0.5 : places![first ? 0 : 1] === 1 ? 1 : 0;
    }
    return points;
  }

  it('only make legal moves, through many whole games', () => {
    const rand = seeded(3);
    for (let i = 0; i < 150; i++) game(i % 2 ? ['easy', 'medium'] : ['medium', 'easy'], rand);
  });

  it('medium and hard take a win over a block, and block when they have to', () => {
    for (const level of ['medium', 'hard'] as const)
      for (let seed = 0; seed < 10; seed++) {
        // Both have three up: finish yours.
        expect(botMove(after('010101'), 0, level, seeded(seed)).col).toBe(0);
        // Only they have three up.
        expect(botMove(after('30303'), 1, level, seeded(seed)).col).toBe(3);
        // Three across the bottom, open at one end.
        expect(botMove(after('00112'), 1, level, seeded(seed)).col).toBe(3);
      }
  });

  it('hard never misses a win or a forced block in random positions', () => {
    const rand = seeded(11);
    let wins = 0;
    let blocks = 0;
    for (let i = 0; i < 400; i++) {
      let s = newGame();
      const n = 6 + Math.floor(rand() * 26);
      while (!s.places && s.log.length < n) s = play(s, s.turn, { col: openColumns(s.cells)[Math.floor(rand() * openColumns(s.cells).length)]! }) as State;
      if (s.places) continue;
      const winsFor = (seat: 0 | 1) => openColumns(s.cells).filter((col) => (play({ ...s, turn: seat }, seat, { col }) as State).lines.length);
      const mine = winsFor(s.turn);
      const theirs = winsFor((1 - s.turn) as 0 | 1);
      if (!mine.length && !theirs.length) continue;
      const { col } = botMove(s, s.turn, 'hard', rand);
      expect(mine.length ? mine : theirs).toContain(col);
      if (mine.length) wins++;
      else blocks++;
    }
    expect(wins).toBeGreaterThan(20);
    expect(blocks).toBeGreaterThan(20);
  });

  it('each level beats the one below it', () => {
    expect(match('medium', 'easy', 60, 5)).toBeGreaterThan(48);
    expect(match('hard', 'medium', 8, 6)).toBeGreaterThan(6);
    expect(match('hard', 'easy', 8, 7)).toBeGreaterThan(7);
  }, 20_000);

  it('hard is quick enough to answer inside a request', () => {
    const { slowest } = game(['hard', 'hard'], seeded(9));
    expect(slowest).toBeLessThan(150);
  });
});
