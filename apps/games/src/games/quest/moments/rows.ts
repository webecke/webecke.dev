/**
 * Laying out a row of things (faces, cards) that may need to wrap onto more rows on the TV:
 * as few rows as fit, each as full as the others, so 12 faces are two rows of 6, not 11 and
 * a lonely 1. Plain math, so it's tested (tests/quest-tv-fit.test.ts).
 */

/** What `rowWidth` adds, in the same units: much less than a gap. */
export const SLACK = 0.1;

/** How many to put on each row: `n` things, at most `most` to a row, rows as even as can be. */
export function perRow(n: number, most: number): number {
  if (n <= 0) return 0;
  const cap = Math.max(1, Math.floor(most));
  return Math.ceil(n / Math.ceil(n / cap));
}

/** How many rows that makes. */
export function rowsOf(n: number, most: number): number {
  const per = perRow(n, most);
  return per ? Math.ceil(n / per) : 0;
}

/**
 * The widest a wrapping row may be (in the units `item` and `gap` are in) so it breaks after
 * `perRow(n, most)`: give it as the list's max-width. It's a hair over (`SLACK`), so rounding
 * to whole pixels never pushes the last one in a row onto the next.
 */
export function rowWidth(n: number, most: number, item: number, gap: number): number {
  const per = perRow(n, most);
  return per ? per * item + (per - 1) * gap + SLACK : 0;
}
