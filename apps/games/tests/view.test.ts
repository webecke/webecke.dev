// How a round looks: its turn and colors (src/games/waddle/view.ts).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TURNS, makePuzzle, seededRandom, turnSquare } from '../shared/waddle';
import { dailyRound, levelRound, puzzleFor } from '../src/games/waddle/levels';
import { MORE_COLORS, PALETTE, SIMILAR, colorsFor, isView, randomView, touchingFloes } from '../src/games/waddle/view';

/** A board of each size to color. */
const boards = new Map([5, 6, 7, 8, 9, 10, 11].map((size) => [size, makePuzzle(size, size, { carving: true })]));
const board = (size: number) => boards.get(size)!;

describe('a new look', () => {
  it('turns the board one of eight ways and gives every floe its own color', () => {
    const rand = seededRandom(7);
    const turns = new Set<number>();
    const colors = new Set<number>();
    for (let i = 0; i < 200; i++) {
      for (const size of [5, 6, 7, 8, 9]) {
        const v = randomView(board(size), rand);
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
    const firsts = new Set(Array.from({ length: 50 }, () => randomView(board(5), rand).colors.join(',')));
    expect(firsts.size).toBeGreaterThan(40);
  });
});

describe('playing a round again', () => {
  it('always turns or flips it a different way, with different colors', () => {
    const rand = seededRandom(3);
    const turns = new Set<number>();
    for (const size of [5, 6, 7, 8, 9]) {
      let view = randomView(board(size), rand);
      for (let i = 0; i < 300; i++) {
        const next = randomView(board(size), rand, view);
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
    const before = randomView(board(5), zero);
    const after = randomView(board(5), zero, before);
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
  it('also use the two extra colors, and smaller boards never do', () => {
    const rand = seededRandom(5);
    const used = new Set<number>();
    for (let i = 0; i < 200; i++) {
      for (const size of [10, 11]) {
        const v = randomView(board(size), rand);
        expect(isView(v, size)).toBe(true);
        v.colors.forEach((c) => used.add(c));
      }
    }
    expect([...used].sort((a, b) => a - b)).toEqual([...Array(PALETTE + MORE_COLORS).keys()]);
    // A 9×9 round can't claim an extra color.
    expect(isView({ turn: 0, colors: [0, 1, 2, 3, 4, 5, 6, 7, 9] }, 9)).toBe(false);
    expect(colorsFor(9)).toBe(PALETTE);
    expect(colorsFor(11)).toBe(11);
  });
});

describe('similar colors', () => {
  /** How far apart two colors look (OKLab distance, times 100). */
  const oklab = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const css = String(readFileSync(fileURLToPath(new URL('../src/styles.css', import.meta.url).href)));
  const labs = Array.from({ length: PALETTE + MORE_COLORS }, (_, i) => oklab(css.match(new RegExp(`\\.floe-${i} \\{ background-color: (#[0-9a-f]{6}); \\}`))![1]!));
  const apart = (a: number, b: number) => 100 * Math.hypot(...labs[a]!.map((x, i) => x - labs[b]![i]!));

  it('are all listed', () => {
    const listed = SIMILAR.map((p) => p.join());
    for (let a = 0; a < labs.length; a++) {
      for (let b = a + 1; b < labs.length; b++) if (apart(a, b) < 10.85) expect(listed).toContain(`${a},${b}`);
    }
    expect(listed).toContain('5,10'); // The two blues.
  });

  it('never touch, on any size of board, not even at a corner', () => {
    const rand = seededRandom(9);
    const puzzles = [
      ...Array.from({ length: 80 }, (_, i) => puzzleFor(levelRound(i + 1))),
      ...Array.from({ length: 28 }, (_, i) => puzzleFor(dailyRound(`2026-12-${String(i + 1).padStart(2, '0')}`))),
      ...boards.values(),
    ];
    for (const puzzle of puzzles) {
      const touching = touchingFloes(puzzle);
      let view = randomView(puzzle, rand);
      for (let go = 0; go < 5; go++) {
        expect(isView(view, puzzle.size)).toBe(true);
        for (const [a, b] of SIMILAR) {
          const [x, y] = [view.colors.indexOf(a), view.colors.indexOf(b)];
          if (x !== -1 && y !== -1) expect(touching[x]!.has(y), `colors ${a} and ${b}`).toBe(false);
        }
        view = randomView(puzzle, rand, view);
      }
    }
  }, 60_000);

  it('still gives every floe its own color when there is no way to keep them apart', () => {
    // Squares dealt out at random, so all nine floes touch each other: no real board does this.
    const rand = seededRandom(1);
    const puzzle = { size: 9, regions: Array.from({ length: 81 }, () => Math.floor(rand() * 9)) };
    expect(touchingFloes(puzzle).every((t) => t.size === 8)).toBe(true);
    const v = randomView(puzzle, rand);
    expect(isView(v, 9)).toBe(true);
  });
});
