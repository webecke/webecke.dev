/**
 * How a round looks: which way the board is turned, and which color each floe gets.
 * Every time a level starts fresh it gets a new look, so the same puzzle doesn't look
 * the same twice; the floe shapes and the answer don't change, so everyone still plays
 * the same puzzle (see turnPuzzle in shared/waddle.ts).
 */
import { TURNS } from '../../../shared/waddle';

export interface View {
  /** 0 to 7: see turnSquare. */
  turn: number;
  /** colors[floe] is that floe's color, an index into the floe-N classes. */
  colors: number[];
}

/** The nine solid floe colors: every board up to 9×9 uses only these. */
export const PALETTE = 9;

/**
 * Bigger boards (10×10 and 11×11) need more colors than can be told apart, so they also
 * draw from two patterned ones (speckled and checked, `floe-9` and `floe-10`).
 */
export const PATTERNS = 2;

/** How many colors a board this size picks from. */
export const colorsFor = (size: number) => (size <= PALETTE ? PALETTE : PALETTE + PATTERNS);

/**
 * A new look: one of the eight ways to turn or flip the board (four turns, and mirrored
 * left to right, top to bottom, or across either diagonal: see turnSquare), and `size`
 * different colors in a random order. Given the look before (`after`), the board turns
 * or flips a different way and the floes get different colors, so playing a round again
 * never looks the same as the go before it.
 */
export function randomView(size: number, rand: () => number = Math.random, after?: View): View {
  const colors = Array.from({ length: colorsFor(size) }, (_, i) => i);
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [colors[i], colors[j]] = [colors[j]!, colors[i]!];
  }
  const picked = colors.slice(0, size);
  if (!after) return { turn: Math.floor(rand() * TURNS), colors: picked };
  // Any turn but the last one: pick from the other seven.
  const turn = (after.turn + 1 + Math.floor(rand() * (TURNS - 1))) % TURNS;
  // The same colors in the same order is all but impossible; if it happens, move them along one.
  const same = picked.every((c, i) => c === after.colors[i]);
  return { turn, colors: same ? [...picked.slice(1), picked[0]!] : picked };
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
