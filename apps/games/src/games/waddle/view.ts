/**
 * How a round looks: which way the board is turned, and which color each floe gets.
 * Every time a level starts fresh it gets a new look, so the same puzzle doesn't look
 * the same twice; the floe shapes and the answer don't change, so everyone still plays
 * the same puzzle (see turnPuzzle in shared/waddle.ts).
 */
import { TURNS, type Puzzle } from '../../../shared/waddle';

export interface View {
  /** 0 to 7: see turnSquare. */
  turn: number;
  /** colors[floe] is that floe's color, an index into the floe-N classes. */
  colors: number[];
}

/** Boards up to 9×9 use only the first nine floe colors. */
export const PALETTE = 9;

/** 10×10 and 11×11 boards also draw from two more (a grass green and a deeper blue). */
export const MORE_COLORS = 2;

/** How many colors a board this size picks from. */
export const colorsFor = (size: number) => (size <= PALETTE ? PALETTE : PALETTE + MORE_COLORS);

/**
 * Colors that look alike, most alike first. Two of them can be on the same board, but not on
 * floes that touch, not even at a corner. A test measures the colors in styles.css and
 * checks that every close pair is here; the two blues, and teal and grass green, are a
 * little further apart but still read as the same color side by side.
 */
export const SIMILAR: readonly (readonly [number, number])[] = [
  [1, 8], // orange, tan
  [5, 10], // blue, deep blue
  [4, 5], // teal, blue
  [5, 6], // blue, purple
  [3, 4], // green, teal
  [2, 3], // yellow, green
  [0, 1], // pink, orange
  [1, 2], // orange, yellow
  [6, 10], // purple, deep blue
  [0, 8], // pink, tan
  [3, 8], // green, tan
  [3, 9], // green, grass green
  [4, 9], // teal, grass green
  [2, 8], // yellow, tan
];

type Floes = Pick<Puzzle, 'size' | 'regions'>;

/** touching[floe]: the floes it touches, corners included. */
export function touchingFloes({ size, regions }: Floes): Set<number>[] {
  const touching = Array.from({ length: size }, () => new Set<number>());
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const a = regions[row * size + col]!;
      // The squares after this one; the ones before it have already looked here.
      for (const [r, c] of [[row, col + 1], [row + 1, col - 1], [row + 1, col], [row + 1, col + 1]] as const) {
        if (r >= size || c < 0 || c >= size) continue;
        const b = regions[r * size + c]!;
        if (a === b) continue;
        touching[a]!.add(b);
        touching[b]!.add(a);
      }
    }
  }
  return touching;
}

/**
 * A different color for each floe, tried in `order`, with no `similar` pair touching, and
 * not the same as `not`. Null if there's no way to do it.
 */
function colorFloes(touching: Set<number>[], order: number[], similar: typeof SIMILAR, not?: readonly number[]): number[] | null {
  const alike = Array.from({ length: PALETTE + MORE_COLORS }, () => new Set<number>());
  for (const [a, b] of similar) {
    alike[a]!.add(b);
    alike[b]!.add(a);
  }
  const colors: number[] = touching.map(() => -1);
  const fits = (floe: number, color: number) => !colors.includes(color) && ![...touching[floe]!].some((f) => alike[color]!.has(colors[f]!));
  const fill = (): boolean => {
    // The floe with the fewest colors left goes next, so dead ends show up early.
    let next = -1;
    let options: number[] = [];
    for (let floe = 0; floe < colors.length; floe++) {
      if (colors[floe] !== -1) continue;
      const left = order.filter((c) => fits(floe, c));
      if (next === -1 || left.length < options.length) [next, options] = [floe, left];
    }
    if (next === -1) return !not || colors.some((c, i) => c !== not[i]);
    for (const color of options) {
      colors[next] = color;
      if (fill()) return true;
    }
    colors[next] = -1;
    return false;
  };
  return fill() ? colors : null;
}

/**
 * A new look for a puzzle: one of the eight ways to turn or flip the board (four turns, and
 * mirrored left to right, top to bottom, or across either diagonal: see turnSquare), and a
 * different color for every floe, at random but with no two similar ones touching. Given
 * the look before (`after`), the board turns or flips a different way and the floes get
 * different colors, so playing a round again never looks the same as the go before it.
 */
export function randomView(puzzle: Floes, rand: () => number = Math.random, after?: View): View {
  const order = Array.from({ length: colorsFor(puzzle.size) }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const touching = touchingFloes(puzzle);
  // Should a board ever have no way to keep every pair apart, the least similar ones may touch.
  let keepApart = SIMILAR.length;
  let colors = colorFloes(touching, order, SIMILAR, after?.colors);
  while (!colors && keepApart > 0) colors = colorFloes(touching, order, SIMILAR.slice(0, --keepApart), after?.colors);
  // Any turn but the last one: pick from the other seven.
  const turn = after ? (after.turn + 1 + Math.floor(rand() * (TURNS - 1))) % TURNS : Math.floor(rand() * TURNS);
  return { turn, colors: colors! };
}

export function isView(v: unknown, size: number): v is View {
  const view = v as Partial<View> | null;
  return (
    !!view &&
    Number.isInteger(view.turn) &&
    view.turn! >= 0 &&
    view.turn! < TURNS &&
    Array.isArray(view.colors) &&
    view.colors.length === size &&
    new Set(view.colors).size === size &&
    view.colors.every((c) => Number.isInteger(c) && c >= 0 && c < colorsFor(size))
  );
}
