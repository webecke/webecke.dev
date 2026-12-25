// Filler's rules: the deal, flooding, what can't be picked, every way it ends, the clock and the computer players.
import { describe, expect, it } from 'vitest';
import { COLORS, DRY_MAX, SIZES, boardAfter, botMove, checkMove, colorOf, corner, filler, flood, legalColors, neighbors, newGame, opening, parseMove, parseOptions, play, scoreOf, takes, viewFor, type State } from '../shared/filler';
import type { BotLevel } from '../shared/table/rules';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** A game on a small board drawn as rows of color digits; `own` draws who owns what (a, b or .). */
function board(rows: string[], own?: string[], turn: 0 | 1 = 0): State {
  const size = { cols: rows[0]!.length, rows: rows.length };
  const dealt = [...rows.join('')].map(Number);
  const s: State = { ...newGame(), ...opening(size, dealt), dealt, turn };
  return own ? { ...s, owner: [...own.join('')].map((c) => (c === 'a' ? 0 : c === 'b' ? 1 : -1)) } : s;
}
const ok = (s: State, seat: number, color: number) => {
  const r = play(s, seat, { color });
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('the deal', () => {
  it('never puts one color side by side, and gives the corners different colors with something to take', () => {
    const rand = seeded(5);
    for (const size of ['regular', 'large'] as const)
      for (let i = 0; i < 200; i++) {
        const s = newGame({ clock: 0, size }, rand);
        expect(s.cells).toHaveLength(SIZES[size].cols * SIZES[size].rows);
        const near = neighbors(s);
        s.cells.forEach((c, k) => {
          expect(c >= 0 && c < COLORS).toBe(true);
          for (const n of near[k]!) expect(s.cells[n]).not.toBe(c);
        });
        expect(colorOf(s, 0)).not.toBe(colorOf(s, 1));
        expect(scoreOf(s)).toEqual([1, 1]);
        for (const seat of [0, 1]) expect(legalColors(s).some((c) => takes(s, seat, c).length)).toBe(true);
      }
  });

  it('starts seat 0 bottom left and seat 1 top right', () => {
    const s = newGame();
    expect([corner(s, 0), corner(s, 1)]).toEqual([48, 7]);
    expect(filler.toAct(s)).toEqual([0]);
    expect(filler.result(s)).toBeNull();
  });
});

describe('picking a color', () => {
  it('recolors your land and takes tiles of that color, running on through matching ones', () => {
    const s = board(['4445', '3401', '0221']);
    const r = ok(s, 0, 2);
    expect(r.owner).toEqual([-1, -1, -1, 1, -1, -1, -1, -1, 0, 0, 0, -1]);
    expect(r.cells.slice(8)).toEqual([2, 2, 2, 1]);
    expect(r.turn).toBe(1);
    expect(r.log).toEqual([{ seat: 0, color: 2, took: 2, timedOut: false }]);
    expect(scoreOf(r)).toEqual([3, 1]);
  });

  it('doesn’t reach across corners, or take the other player’s land', () => {
    expect(takes(board(['145', '213', '032']), 0, 1)).toEqual([]);
    const s = board(['012', '301', '412'], ['abb', 'abb', 'a..']);
    expect(ok(s, 0, 1).owner).toEqual([0, 1, 1, 0, 1, 1, 0, 0, -1]);
  });

  it('refuses your own color, theirs, a color that isn’t one, the wrong turn and a finished game', () => {
    const s = newGame({ clock: 0, size: 'regular' }, seeded(3));
    expect(checkMove(s, 0, { color: colorOf(s, 0) })).toMatch(/already your color/);
    expect(checkMove(s, 0, { color: colorOf(s, 1) })).toMatch(/other player has/);
    for (const color of [-1, 6, 1.5, NaN]) expect(checkMove(s, 0, { color })).toMatch(/six colors/);
    const free = legalColors(s)[0]!;
    expect(legalColors(s)).toHaveLength(4);
    expect(checkMove(s, 1, { color: free })).toMatch(/not your move/);
    expect(checkMove({ ...s, places: [1, 2] }, 0, { color: free })).toMatch(/over/);
    expect(play(s, 1, { color: free })).toEqual({ error: expect.any(String) });
  });

  it('never changes the state it’s given', () => {
    const s = newGame({ clock: 30, size: 'regular' }, seeded(8), 5);
    const before = structuredClone(s);
    ok(s, 0, legalColors(s)[0]!);
    for (const level of ['easy', 'medium', 'hard'] as const) botMove(s, 0, level, seeded(1));
    filler.timeout!(s, { now: 1e9, rand: seeded(2) });
    expect(s).toEqual(before);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('the end', () => {
  it('comes as soon as someone owns more than half', () => {
    const s = board(['012', '301', '412'], ['..b', 'a..', 'aa.']);
    expect(ok({ ...s, cells: [0, 1, 2, 4, 0, 1, 4, 4, 5] }, 0, 1).places).toBeNull();
    const won = ok({ ...s, cells: [0, 1, 2, 4, 0, 1, 4, 4, 5] }, 0, 0);
    expect(scoreOf(won)).toEqual([5, 1]);
    expect(won.places).toEqual([1, 2]);
    expect(filler.toAct(won)).toEqual([]);
    expect(filler.deadline!(won)).toBeNull();
  });

  it('exactly half isn’t enough, and a full board split evenly is a draw', () => {
    const half = ok(board(['35', '04'], ['.b', 'a.']), 0, 4);
    expect(scoreOf(half)).toEqual([2, 1]);
    expect(half.places).toBeNull();
    const full = ok(half, 1, 3);
    expect(full.places).toEqual([1, 1]);
  });

  it(`comes after ${DRY_MAX} moves in a row that take nothing, for whoever has more`, () => {
    // Seat 0 is shut in; seat 1 keeps passing up the 5 it could take.
    let s = board(['5012', '1111', '0111'], ['.bbb', 'bb..', 'a...']);
    s = { ...s, cells: [5, 1, 1, 1, 1, 1, 5, 5, 0, 5, 5, 5], owner: [-1, 1, 1, 1, 1, 1, -1, -1, 0, -1, -1, -1] };
    for (let i = 0; i < DRY_MAX; i++) {
      expect(s.places).toBeNull();
      expect(s.dry).toBe(i);
      s = ok(s, s.turn, legalColors(s).find((c) => c !== 5)!);
    }
    expect(s.places).toEqual([2, 1]);
    // Taking something starts the count again.
    expect(ok({ ...s, places: null, dry: 5 }, 0, 5).dry).toBe(0);
  });
});

describe('the clock', () => {
  it('picks a random allowed color for whoever runs out, and always reaches an end', () => {
    const rand = seeded(9);
    let s = newGame({ clock: 30, size: 'regular' }, rand, 1000);
    expect(filler.deadline!(s)).toBe(31_000);
    expect(filler.timeout!(s, { now: 30_999, rand })).toBeNull();
    expect(filler.timeout!(newGame(), { now: 1e12, rand })).toBeNull();
    const first = filler.timeout!(s, { now: 31_000, rand })!;
    expect(first.log).toMatchObject([{ seat: 0, timedOut: true }]);
    expect(first.turn).toBe(1);
    expect(first.deadline).toBe(61_000);
    let n = 0;
    while (!s.places) {
      expect(++n).toBeLessThan(2000);
      s = filler.timeout!(s, { now: s.deadline!, rand })!;
    }
    expect(filler.timeout!(s, { now: 1e12, rand })).toBeNull();
    for (const r of [0, 0.999999, 1]) expect(filler.timeout!(newGame({ clock: 30, size: 'regular' }), { now: 1e9, rand: () => r })).not.toBeNull();
  });
});

describe('as a table game', () => {
  it('checks what the page sends', () => {
    expect(parseMove({ color: 3, x: 1 })).toEqual({ color: 3 });
    for (const bad of [null, 3, 'red', {}, [], { color: '3' }, { color: 6 }, { color: -1 }, { color: 1.5 }, { color: NaN }, { color: null }]) expect(parseMove(bad)).toBeNull();
    expect(parseOptions({ clock: 30, size: 'large' })).toEqual({ clock: 30, size: 'large' });
    for (const bad of [null, 'x', {}, { clock: 30 }, { size: 'large' }, { clock: 31, size: 'large' }, { clock: 0, size: 'huge' }, { clock: 0, size: 'toString' }, { clock: '30', size: 'large' }]) expect(parseOptions(bad)).toBeNull();
    expect(parseOptions(filler.defaultOptions)).toEqual(filler.defaultOptions);
  });

  it('gives a view that can show any point of the game', () => {
    const rand = seeded(21);
    let s = newGame({ clock: 60, size: 'large' }, rand);
    while (!s.places) {
      const v = viewFor(s, null, 10_000);
      expect(v.timeLeft).toBe(50_000);
      const b = boardAfter(v, v.log.length);
      expect([b.cells, b.owner]).toEqual([s.cells, s.owner]);
      s = ok(s, s.turn, botMove(s, s.turn, 'medium', rand).color);
    }
    expect(viewFor(s, 1, 0)).toMatchObject({ timeLeft: null, places: s.places });
    expect(boardAfter(s, 0).cells).toEqual(s.dealt);
    expect(boardAfter(s, 1)).toEqual(flood(opening(s, s.dealt), 0, s.log[0]!.color).board);
  });
});

describe('the computer players', () => {
  /** Plays a match, going first in turn, and returns the first level's wins and draws. */
  function match(a: BotLevel, b: BotLevel, games: number, size: 'regular' | 'large' = 'regular') {
    const rand = seeded(77);
    let wins = 0;
    let slowest = 0;
    for (let g = 0; g < games; g++) {
      let s = newGame({ clock: 0, size }, rand);
      const seatA = g % 2;
      while (!s.places) {
        const level = s.turn === seatA ? a : b;
        const at = performance.now();
        const m = botMove(s, s.turn, level, rand);
        if (level === 'hard') slowest = Math.max(slowest, performance.now() - at);
        expect(checkMove(s, s.turn, m)).toBeNull();
        s = ok(s, s.turn, m.color);
      }
      wins += s.places[seatA] === 1 ? (s.places[1 - seatA] === 1 ? 0.5 : 1) : 0;
    }
    return { rate: wins / games, slowest };
  }

  it('play legal games to the end, each level beating the one below', () => {
    const me = match('medium', 'easy', 60);
    const hm = match('hard', 'medium', 14);
    const he = match('hard', 'easy', 8);
    const big = match('hard', 'medium', 2, 'large');
    expect(me.rate).toBeGreaterThan(0.7);
    expect(hm.rate).toBeGreaterThan(0.7);
    expect(he.rate).toBeGreaterThan(0.85);
    // Loose, as other tests run alongside: well under 100ms alone.
    expect(Math.max(hm.slowest, big.slowest)).toBeLessThan(400);
  }, 30_000);
});
