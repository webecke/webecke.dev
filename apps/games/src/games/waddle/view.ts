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

/**
 * Colors a board can use: the first nine floe colors. The tenth (lilac) is close to pink
 * and purple, so it stays out; boards are at most 9×9.
 */
export const PALETTE = 9;

/** A new look: a random turn, and `size` different colors in a random order. */
export function randomView(size: number, rand: () => number = Math.random): View {
  const colors = Array.from({ length: Math.max(PALETTE, size) }, (_, i) => i);
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [colors[i], colors[j]] = [colors[j]!, colors[i]!];
  }
  return { turn: Math.floor(rand() * TURNS), colors: colors.slice(0, size) };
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
    view.colors.every((c) => Number.isInteger(c) && c >= 0 && c < Math.max(PALETTE, size))
  );
}
