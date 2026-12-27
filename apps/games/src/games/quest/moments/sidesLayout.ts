/**
 * The TV's "two sides" moment (TakingSides.tsx), as plain math so it's tested
 * (tests/quest-tv-fit.test.ts): when each thing happens in the `SIDES_MS` the rules give it,
 * and where each piece's card goes on the TV, first in rows and then on its side. In rem, on
 * the stage's own box.
 */
import type { SideColor, Split } from '../../../../shared/quest/sides';
import { perRow } from './rows';

/** The first green space's coin goes up. */
export const FLIP_FROM_MS = 1_500;
/** How long a coin turns before it shows its side. */
export const FLIP_MS = 800;
/** The last coin goes up no later than this after the first, however many there are. */
const FLIPS_WITHIN_MS = 1_500;
/** The sides slide apart. */
export const APART_MS = 4_100;
/** The TV has shown who's on which side: phones may say so. */
export const SIDES_SHOWN_MS = 4_900;

/** When each green piece's coin lands, by piece (null: it wasn't on a green space, or nobody's on it). */
export function flipsAt(split: Pick<Split, 'from' | 'color'>): (number | null)[] {
  const greens = split.from.map((f, i) => (f === 'green' && split.color[i] ? i : -1)).filter((i) => i >= 0);
  const gap = greens.length > 1 ? Math.min(400, FLIPS_WITHIN_MS / (greens.length - 1)) : 0;
  return split.from.map((_, i) => (greens.includes(i) ? FLIP_FROM_MS + greens.indexOf(i) * gap + FLIP_MS : null));
}

/** The stage the cards stand on, and a card. */
export const STAGE = { w: 87, h: 33 };
export const CARD = { w: 9.6, h: 14.2 };
const GAP = 0.8;
/** The gutter between the two sides, and the room over each for its name. */
const GUTTER = 5;
export const SIDE_HEAD = 3.4;

export interface Spot {
  x: number;
  y: number;
}

function rows(n: number, box: { x: number; y: number; w: number; h: number }): Spot[] {
  const per = Math.max(1, perRow(n, (box.w + GAP) / (CARD.w + GAP)));
  const lines = Math.ceil(n / per);
  const top = box.y + (box.h - lines * CARD.h - (lines - 1) * GAP) / 2;
  return Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / per);
    const inRow = Math.min(per, n - row * per);
    return { x: box.x + (box.w - inRow * CARD.w - (inRow - 1) * GAP) / 2 + (i % per) * (CARD.w + GAP), y: top + row * (CARD.h + GAP) };
  });
}

/** The box each side has: red on the left, blue on the right. */
export function sideBox(side: SideColor): { x: number; w: number } {
  const w = (STAGE.w - GUTTER) / 2;
  return { x: side === 'red' ? 0 : w + GUTTER, w };
}

/** Where each piece's card is (top left), together and then apart; null for a piece nobody's on. */
export function sidesLayout(color: (SideColor | null)[]): ({ together: Spot; apart: Spot } | null)[] {
  const on = color.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  const together = rows(on.length, { x: 0, y: 0, w: STAGE.w, h: STAGE.h });
  const side = (c: SideColor) => {
    const mine = on.filter((i) => color[i] === c);
    return { mine, at: rows(mine.length, { ...sideBox(c), y: SIDE_HEAD, h: STAGE.h - SIDE_HEAD }) };
  };
  const at = { red: side('red'), blue: side('blue') };
  return color.map((c, i) => (c ? { together: together[on.indexOf(i)]!, apart: at[c].at[at[c].mine.indexOf(i)]! } : null));
}
