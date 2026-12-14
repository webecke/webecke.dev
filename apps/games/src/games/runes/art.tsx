/** Rune Duel's art: each rune's glyph and color, the game's icon, and the arena's sigil. */
import { cn } from '@webecke/ui';
import type { RuneId } from '../../../shared/runes';

/** Each rune's color, bright enough on the dark sanctum in light and dark mode alike. */
export const RUNE_COLORS: Record<RuneId, string> = {
  spark: '#ff8a3d',
  frost: '#7fd8ff',
  storm: '#c39bff',
  ward: '#f2c14e',
  mirror: '#d9e2ec',
  mend: '#6fe39a',
  focus: '#ff7ac8',
};

/** A rune's glyph, drawn as strokes in its color (or `color`). */
export function RuneGlyph({ rune, className, color }: { rune: RuneId; className?: string; color?: string }) {
  const c = color ?? RUNE_COLORS[rune];
  const common = { fill: 'none', stroke: c, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 64 64" className={cn('size-10', className)} aria-hidden>
      {rune === 'spark' && (
        <>
          <path d="M36 6 16 36h14l-4 22 22-32H34z" {...common} fill={c} fillOpacity={0.25} />
        </>
      )}
      {rune === 'frost' && (
        <>
          <path d="M32 6v52M9.5 19l45 26M9.5 45l45-26" {...common} />
          <path d="M25 10l7 7 7-7M25 54l7-7 7 7M8 28l9 2-3 9M56 36l-9-2 3-9M8 36l9-2-3-9M56 28l-9 2 3 9" {...common} strokeWidth={4} />
        </>
      )}
      {rune === 'storm' && (
        <>
          <path d="M14 30c-6 0-9-5-7-10 2-6 9-7 12-4 2-7 10-11 17-8 6 2 9 8 8 13 6-1 11 3 11 8 0 5-4 8-9 8" {...common} />
          <path d="M34 30 24 46h10l-6 14 16-20H34l6-10z" {...common} fill={c} fillOpacity={0.3} strokeWidth={4} />
        </>
      )}
      {rune === 'ward' && (
        <>
          <path d="M32 6 54 14v16c0 14-9 23-22 28C19 53 10 44 10 30V14z" {...common} fill={c} fillOpacity={0.18} />
          <path d="M32 18v26M22 26h20" {...common} strokeWidth={4} />
        </>
      )}
      {rune === 'mirror' && (
        <>
          <path d="M32 4 54 32 32 60 10 32z" {...common} fill={c} fillOpacity={0.15} />
          <path d="M22 26l14-10M24 38l18-14M30 46l8-6" {...common} strokeWidth={3.5} />
        </>
      )}
      {rune === 'mend' && (
        <>
          <path d="M32 56C10 42 6 30 10 20c4-9 15-11 22-2 7-9 18-7 22 2 4 10 0 22-22 36z" {...common} fill={c} fillOpacity={0.2} />
          <path d="M32 24v18M23 33h18" {...common} strokeWidth={4.5} />
        </>
      )}
      {rune === 'focus' && (
        <>
          <path d="M4 32c8-12 17-18 28-18s20 6 28 18c-8 12-17 18-28 18S12 44 4 32z" {...common} />
          <circle cx="32" cy="32" r="9" {...common} fill={c} fillOpacity={0.35} />
          <circle cx="32" cy="32" r="2.5" fill={c} />
        </>
      )}
    </svg>
  );
}

/** Rune Duel on the games list: two crossed bolts, fire and frost, in a rune circle. */
export function RunesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#0d1420" />
      <circle cx="256" cy="256" r="196" fill="#162236" />
      <circle cx="256" cy="256" r="172" fill="none" stroke="#e8a04a" strokeWidth="10" strokeDasharray="22 18" opacity="0.75" />
      <circle cx="256" cy="256" r="132" fill="none" stroke="#2c3e5c" strokeWidth="6" />
      {/* Fire from the left, frost from the right, meeting in a burst. */}
      <path d="M96 360 238 238" stroke="#ff8a3d" strokeWidth="26" strokeLinecap="round" />
      <path d="M416 360 274 238" stroke="#7fd8ff" strokeWidth="26" strokeLinecap="round" />
      <circle cx="256" cy="222" r="46" fill="#ffe7a8" />
      <path d="M256 140v32M256 272v32M174 222h32M306 222h32M198 164l22 22M292 258l22 22M314 164l-22 22M220 258l-22 22" stroke="#ffd07a" strokeWidth="12" strokeLinecap="round" />
      <circle cx="96" cy="360" r="26" fill="#ff8a3d" />
      <circle cx="416" cy="360" r="26" fill="#7fd8ff" />
    </svg>
  );
}

/** The faint rune circle behind the arena. */
export function Sigil({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={cn('pointer-events-none', className)} aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <circle cx="100" cy="100" r="96" />
        <circle cx="100" cy="100" r="80" strokeDasharray="4 6" />
        <circle cx="100" cy="100" r="50" />
        <path d="M100 4 183 148H17z" />
        <path d="M100 196 17 52h166z" />
      </g>
    </svg>
  );
}
