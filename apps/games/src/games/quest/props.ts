/** The data behind Webecke Quest's props: the pieces' team colors and each die's faces. No React. */
import type { DieKind } from '../../../shared/quest/items';

/**
 * The pieces' team colors, in the order they're handed out: Okabe and Ito's color-blind
 * safe set, with snow white for the eighth. Every ring has a dark outline and a light rim,
 * so each reads on a pale sky and on dark rock. `ink` is the text color that reads on it.
 */
export const PIECE_COLORS = [
  { name: 'Blue', hex: '#0072B2', ink: '#ffffff' },
  { name: 'Orange', hex: '#E69F00', ink: '#1a1200' },
  { name: 'Green', hex: '#009E73', ink: '#ffffff' },
  { name: 'Pink', hex: '#CC79A7', ink: '#1f0a16' },
  { name: 'Sky', hex: '#56B4E9', ink: '#04121c' },
  { name: 'Red', hex: '#D55E00', ink: '#ffffff' },
  { name: 'Yellow', hex: '#F0E442', ink: '#1a1800' },
  { name: 'Snow', hex: '#F1F3F6', ink: '#1b1f27' },
] as const;

export type PieceColor = (typeof PIECE_COLORS)[number];

/** The faces each kind can roll. */
export const DIE_FACES: Record<DieKind, readonly number[]> = {
  plain: [1, 2, 3, 4, 5, 6],
  double: [1, 2, 3, 4, 5, 6],
  steady: [1, 2, 3],
  gamble: [0, 10],
};
