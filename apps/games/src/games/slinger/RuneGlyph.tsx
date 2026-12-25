/** Spell Slinger's runes as little pictures: a line for Fire, a circle for Frost, a V for Storm. */
import type { Rune } from '../../../shared/slinger';
import { RUNE_COLORS } from './draw';

/** A rune's shape, for the buttons. */
export function RuneGlyph({ rune, className }: { rune: Rune; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke={RUNE_COLORS[rune]} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {rune === 'line' && <path d="M4 12h16" />}
      {rune === 'circle' && <circle cx="12" cy="12" r="7.5" />}
      {rune === 'vee' && <path d="M5 6l7 12 7-12" />}
    </svg>
  );
}
