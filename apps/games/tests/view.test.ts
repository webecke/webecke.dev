// How a round looks: its turn and colors (src/games/waddle/view.ts).
import { describe, expect, it } from 'vitest';
import { TURNS, seededRandom, turnSquare } from '../shared/waddle';
import { PALETTE, PATTERNS, colorsFor, isView, randomView } from '../src/games/waddle/view';

describe('a new look', () => {
  it('turns the board one of eight ways and gives every floe its own color', () => {
    const rand = seededRandom(7);
    const turns = new Set<number>();
    const colors = new Set<number>();
    for (let i = 0; i < 200; i++) {
      for (const size of [5, 6, 7, 8, 9]) {
        const v = randomView(size, rand);
        expect(isView(v, size)).toBe(true);
        turns.add(v.turn);
        v.colors.forEach((c) => colors.add(c));
      }
    }
    expect([...turns].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // Every color in the palette gets used, and none outside it.
    expect([...colors].sort((a, b) => a - b)).toEqual([...Array(PALETTE).keys()]);
  });

  it('mixes the colors up, rather than always the same ones in order', () => {
    const rand = seededRandom(11);
    const firsts = new Set(Array.from({ length: 50 }, () => randomView(5, rand).colors.join(',')));
    expect(firsts.size).toBeGreaterThan(40);
  });
});

describe('playing a round again', () => {
  it('always turns or flips it a different way, with different colors', () => {
    const rand = seededRandom(3);
    const turns = new Set<number>();
    for (const size of [5, 6, 7, 8, 9]) {
      let view = randomView(size, rand);
      for (let i = 0; i < 300; i++) {
        const next = randomView(size, rand, view);
        expect(isView(next, size)).toBe(true);
        expect(next.turn).not.toBe(view.turn);
        expect(next.colors).not.toEqual(view.colors);
        turns.add(next.turn);
        view = next;
      }
    }
    expect([...turns].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('gets different colors even when the shuffle comes out the same', () => {
    // A "random" that always gives 0 shuffles the colors the same way every time.
    const zero = () => 0;
    const before = randomView(5, zero);
    const after = randomView(5, zero, before);
    expect(after.colors).not.toEqual(before.colors);
    expect(isView(after, 5)).toBe(true);
  });
});

describe('the eight ways to turn or flip a board', () => {
  // Where each corner of a 5×5 board goes: top left (0,0), top right (0,4), bottom left (4,0).
  const corners = (turn: number) => [turnSquare(5, turn, 0, 0), turnSquare(5, turn, 0, 4), turnSquare(5, turn, 4, 0)];
  const mirror = (f: (r: number, c: number) => [number, number]) => [f(0, 0), f(0, 4), f(4, 0)];

  it('include mirroring left to right, top to bottom, and across both diagonals', () => {
    const all = Array.from({ length: TURNS }, (_, t) => JSON.stringify(corners(t)));
    expect(new Set(all).size).toBe(TURNS);
    for (const [name, f] of [
      ['left to right', (r: number, c: number) => [r, 4 - c]],
      ['top to bottom', (r: number, c: number) => [4 - r, c]],
      ['across the main diagonal', (r: number, c: number) => [c, r]],
      ['across the other diagonal', (r: number, c: number) => [4 - c, 4 - r]],
    ] as const) {
      expect(all, name).toContain(JSON.stringify(mirror(f as (r: number, c: number) => [number, number])));
    }
  });
});

describe('boards bigger than 9×9', () => {
  it('also use the two patterned colors, and smaller boards never do', () => {
    const rand = seededRandom(5);
    const used = new Set<number>();
    for (let i = 0; i < 200; i++) {
      for (const size of [10, 11]) {
        const v = randomView(size, rand);
        expect(isView(v, size)).toBe(true);
        v.colors.forEach((c) => used.add(c));
      }
    }
    expect([...used].sort((a, b) => a - b)).toEqual([...Array(PALETTE + PATTERNS).keys()]);
    // A 9×9 round can't claim a patterned color.
    expect(isView({ turn: 0, colors: [0, 1, 2, 3, 4, 5, 6, 7, 9] }, 9)).toBe(false);
    expect(colorsFor(9)).toBe(PALETTE);
    expect(colorsFor(11)).toBe(11);
  });
});
