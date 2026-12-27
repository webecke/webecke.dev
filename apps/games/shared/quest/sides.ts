/**
 * Two sides (docs/quest.md, "Two sides"): some rounds, the space each piece ends its turn on
 * says which side it's on, and the round's minigame is one or two pieces against everyone, or
 * half against half. Plain functions; the rules (rules.ts) say when. No React.
 *
 * Blue spaces are the good ones (marbles, power-ups, the Box's, Start), thorns are red, and
 * the rest are green: each turns blue or red.
 */
import type { SpaceKind } from './map';
import type { SidesShape } from './minigame';

export type SpaceColor = 'blue' | 'red' | 'green';
export type SideColor = Exclude<SpaceColor, 'green'>;

const COLORS: Record<SpaceKind, SpaceColor> = {
  start: 'blue',
  marbles: 'blue',
  powerup: 'blue',
  boxspot: 'blue',
  summit: 'blue',
  thorns: 'red',
  surprise: 'green',
  duel: 'green',
  shop: 'green',
  fork: 'green',
};

export const spaceColor = (kind: SpaceKind): SpaceColor => COLORS[kind];

/** From this many pieces, two can take on the rest. With fewer, two against three is closer to halves. */
export const TWO_FEW_FROM = 6;

/**
 * The minigame a split makes: `small` pieces on the smaller side, of `n`. One against two or
 * more, or two against four or more, is a few against everyone; even sides, or one apart, is
 * half and half; anything else (or everyone on one side) is a free-for-all (null).
 */
export function shapeOf(small: number, n: number): SidesShape | null {
  if (small === 1 && n > 2) return 'few';
  if (small === 2 && n >= TWO_FEW_FROM) return 'few';
  if (small >= 2 && n - 2 * small <= 1) return 'half';
  return null;
}

/** The Library's halves are two against two at least, as Quest's always are. */
export const HALVES_FROM = 4;

/** The most who can be the few against `n` people, when they're picked by hand (The Library). */
export const mostFew = (n: number): number => (n < 3 ? 0 : n < 5 ? 1 : 2);

/** What each side's pieces win and lose, in marbles, before a double round doubles it. The few have it harder, so they win more. */
export const SIDE_PAYOUT: Record<SidesShape, { a: number; b: number; lost: number }> = {
  few: { a: 12, b: 6, lost: 2 },
  half: { a: 8, b: 8, lost: 2 },
};

/** A round's split, by piece: the color each started from, and the side it's on (null: nobody's on the piece). */
export interface Split {
  shape: SidesShape;
  from: SpaceColor[];
  color: (SideColor | null)[];
  /** The color of side `a`: the few, or red in halves (every minigame's halves call `a` red). */
  a: SideColor;
}

/** This many rounds are a free-for-all whatever the spaces say. In the rest the spaces make the sides, as they nearly always can with 3 or more pieces. */
export const FREE_FOR_ALL = 0.5;

/**
 * Splits the pieces by the spaces they're on (null for a piece nobody's on). `shapes`: the
 * sides there are minigames for. The greens turn whichever way makes one of those, as evenly as
 * coin flips would. Null when they can't.
 */
export function splitUp(kinds: (SpaceKind | null)[], shapes: readonly SidesShape[], rand: () => number): Split | null {
  const from = kinds.map((k) => (k === null ? 'green' : spaceColor(k)));
  const count = (c: SpaceColor) => kinds.filter((k, i) => k !== null && from[i] === c).length;
  const [red, greens] = [count('red'), count('green')];
  const n = red + greens + count('blue');
  // Each number of greens that could turn red, as likely as coin flips make it, and the sides it makes.
  let ways = 1;
  const ends: { reds: number; ways: number; shape: SidesShape }[] = [];
  for (let reds = 0; reds <= greens; reds++) {
    const shape = shapeOf(Math.min(red + reds, n - red - reds), n);
    if (shape && shapes.includes(shape)) ends.push({ reds, ways, shape });
    ways = (ways * (greens - reds)) / (reds + 1);
  }
  if (!ends.length) return null;
  let at = rand() * ends.reduce((sum, e) => sum + e.ways, 0);
  const end = ends.find((e) => (at -= e.ways) < 0) ?? ends.at(-1)!;
  // Which greens turn red: any that many of them.
  let [need, still] = [end.reds, greens];
  const color = kinds.map((k, i): SideColor | null => {
    if (k === null) return null;
    const c = from[i]!;
    if (c !== 'green') return c;
    const turns = need > 0 && rand() * still < need;
    still--;
    if (turns) need--;
    return turns ? 'red' : 'blue';
  });
  const reds = red + end.reds;
  return { shape: end.shape, from, color, a: end.shape === 'half' || reds <= n - reds ? 'red' : 'blue' };
}
