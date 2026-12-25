/** The data behind Webecke Quest's props: the teams' colors and each die's faces. No React. */
import type { DieKind } from '../../../shared/quest/items';
import type { ColorId } from '../../../shared/quest/tokens';

/**
 * The team colors, one per team (`COLOR_IDS` in shared/quest/tokens.ts says which ids there
 * are): twelve that stay apart on a TV across the room, bright and dark, warm and cool. Each
 * team's piece is also its own shape, so no two teams rely on color alone. Every piece has a
 * dark outline and a light shine, so each reads on a pale sky and on dark rock. `ink` is the
 * text color that reads on it.
 */
export const PIECE_COLORS = [
  { id: 'red', name: 'Red', hex: '#E23B3F', ink: '#ffffff' },
  { id: 'orange', name: 'Orange', hex: '#F5861F', ink: '#1a0d00' },
  { id: 'yellow', name: 'Yellow', hex: '#F6D133', ink: '#1a1600' },
  { id: 'lime', name: 'Lime', hex: '#97CC3A', ink: '#111a00' },
  { id: 'green', name: 'Green', hex: '#14894B', ink: '#ffffff' },
  { id: 'teal', name: 'Teal', hex: '#17B8A8', ink: '#001a17' },
  { id: 'sky', name: 'Sky', hex: '#5DB8F5', ink: '#04121c' },
  { id: 'blue', name: 'Blue', hex: '#2D58D2', ink: '#ffffff' },
  { id: 'purple', name: 'Purple', hex: '#8650D8', ink: '#ffffff' },
  { id: 'pink', name: 'Pink', hex: '#F26CB3', ink: '#1f0a16' },
  { id: 'brown', name: 'Brown', hex: '#8E5A34', ink: '#ffffff' },
  { id: 'snow', name: 'White', hex: '#F1F3F6', ink: '#1b1f27' },
] as const satisfies readonly { id: ColorId; name: string; hex: string; ink: string }[];

/** A team color by its id; a soft grey for a team that hasn't picked one yet. */
export function colorFor(id: ColorId | null | undefined) {
  return PIECE_COLORS.find((c) => c.id === id) ?? NO_PIECE_COLOR;
}
export const NO_PIECE_COLOR = { id: null, name: 'No color yet', hex: '#9aa3b2', ink: '#10131a' } as const;

export type PieceColor = (typeof PIECE_COLORS)[number];

/** The faces each kind can roll. */
export const DIE_FACES: Record<DieKind, readonly number[]> = {
  plain: [1, 2, 3, 4, 5, 6],
  double: [1, 2, 3, 4, 5, 6],
  steady: [1, 2, 3],
  gamble: [0, 10],
};

/** Text that reads on a name tag of `color` (a team's, as `#rrggbb`): dark on light colors, white on the rest. */
export function inkOn(color: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color);
  if (!m) return '#ffffff';
  const n = parseInt(m[1]!, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 125 ? '#1f2937' : '#ffffff';
}
