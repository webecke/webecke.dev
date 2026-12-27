/**
 * How Quest's two sides look everywhere (the TV's moments, the phones): red with a triangle,
 * blue with a circle, and green, the coin flip, with a diamond. The shape and the word always
 * go with the color, so nothing depends on telling red from blue.
 */
import { cn } from '@webecke/ui';
import type { SideColor, SpaceColor } from '../../../../shared/quest/sides';

/** Each one's word and colors; white text reads on `bg` in light and dark. */
export const SIDE_LOOK: Record<SpaceColor, { word: string; bg: string; light: string }> = {
  red: { word: 'Red', bg: '#c22b38', light: '#ff9aa0' },
  blue: { word: 'Blue', bg: '#1f5fc4', light: '#9cc6ff' },
  green: { word: 'Green', bg: '#1c7a45', light: '#8be3ae' },
};

/** ▲, ● or ◆, in the text's color. */
export function SideMark({ side, className }: { side: SpaceColor; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={cn('size-[1em] shrink-0', className)} aria-hidden>
      {side === 'red' ? <path d="M12 3 L22.5 21 H1.5 Z" /> : side === 'blue' ? <circle cx="12" cy="12" r="9.5" /> : <path d="M12 1.5 L22.5 12 L12 22.5 L1.5 12 Z" />}
    </svg>
  );
}

/** "Red side wins!" */
export const sideWins = (side: SideColor) => `${SIDE_LOOK[side].word} side wins!`;
