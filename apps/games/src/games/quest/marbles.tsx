/** Webecke Quest's money: glass marbles. Shapes only. */
import { useId, type CSSProperties } from 'react';
import { cn } from '@webecke/ui';

/** The marble's own color when none is given: a deep cobalt glass. */
export const MARBLE_HUE = 212;

/** A marble's glass, drawn in a 64 by 64 square; `id` keeps its gradients apart from other marbles'. */
export function MarbleArt({ id, hue = MARBLE_HUE }: { id: string; hue?: number }) {
  const h = ((hue % 360) + 360) % 360;
  const swirl = (h + 38) % 360;
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-glass`} cx="0.38" cy="0.32" r="0.78">
          <stop offset="0" stopColor={`hsl(${h} 95% 86%)`} />
          <stop offset="0.38" stopColor={`hsl(${h} 82% 58%)`} />
          <stop offset="0.82" stopColor={`hsl(${h} 80% 34%)`} />
          <stop offset="1" stopColor={`hsl(${h} 85% 22%)`} />
        </radialGradient>
        <radialGradient id={`${id}-bounce`} cx="0.62" cy="0.9" r="0.45">
          <stop offset="0" stopColor={`hsl(${h} 100% 82%)`} stopOpacity="0.85" />
          <stop offset="1" stopColor={`hsl(${h} 100% 70%)`} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-swirl`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${swirl} 100% 92%)`} />
          <stop offset="1" stopColor={`hsl(${swirl} 95% 62%)`} />
        </linearGradient>
        <clipPath id={`${id}-in`}>
          <circle cx="32" cy="32" r="29" />
        </clipPath>
      </defs>
      <circle cx="32" cy="32" r="30" fill={`hsl(${h} 85% 18%)`} />
      <circle cx="32" cy="32" r="29" fill={`url(#${id}-glass)`} />
      <g clipPath={`url(#${id}-in)`}>
        {/* The cat's-eye ribbon twisting through the glass: a far, dimmer half and a near, bright one. */}
        <path d="M6 44C18 30 26 48 36 34S52 14 62 20L62 26C52 22 46 40 36 42S18 40 6 52Z" fill={`hsl(${swirl} 90% 45%)`} opacity="0.45" />
        <path d="M2 30C14 18 24 36 34 26S50 8 60 12L60 17C50 15 44 31 34 33S14 28 4 38Z" fill={`url(#${id}-swirl)`} opacity="0.92" />
        <path d="M8 31C16 24 24 33 32 28" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.4" fill="none" strokeLinecap="round" />
        <circle cx="32" cy="32" r="29" fill={`url(#${id}-bounce)`} />
      </g>
      {/* Glass catches the light: a soft rim, a window, and a pin of light. */}
      <circle cx="32" cy="32" r="28.2" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.2" />
      <ellipse cx="22" cy="18.5" rx="10" ry="6.2" fill="#fff" opacity="0.82" transform="rotate(-32 22 18.5)" />
      <circle cx="15.5" cy="27" r="2.2" fill="#fff" opacity="0.75" />
      <path d="M42 53a24 24 0 0 0 11-10" stroke="#fff" strokeOpacity="0.5" strokeWidth="2" fill="none" strokeLinecap="round" />
    </g>
  );
}

/**
 * A glossy glass marble: colored glass lit from the top left, a ribbon of color swirling
 * through it, a bright window highlight and a soft bounce of light at the bottom.
 */
export function Marble({ hue = MARBLE_HUE, className, style }: { hue?: number; className?: string; style?: CSSProperties }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={cn('block', className)} style={style} aria-hidden>
      <MarbleArt id={id} hue={hue} />
    </svg>
  );
}

/** A marble and a number, for scoreboards. The number is ordinary text. */
export function MarbleCount({ n, hue, className }: { n: number; hue?: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-[0.3em] font-semibold tabular-nums', className)}>
      <Marble hue={hue} className="size-[1.15em] shrink-0" />
      <span>{n}</span>
      <span className="sr-only">{n === 1 ? 'marble' : 'marbles'}</span>
    </span>
  );
}

/** The marbles of a burst: where each flies to (in em), when, and its color. */
const BURST: { x: number; y: number; d: number; hue: number; s: number }[] = [
  { x: -1.9, y: -2.2, d: 0, hue: MARBLE_HUE, s: 1 },
  { x: 1.7, y: -2.6, d: 0.06, hue: 42, s: 0.9 },
  { x: -0.6, y: -3.3, d: 0.12, hue: 340, s: 0.8 },
  { x: 0.8, y: -1.7, d: 0.18, hue: 150, s: 0.75 },
  { x: -1.2, y: -1.3, d: 0.24, hue: 275, s: 0.7 },
];

/**
 * Marbles leaping up and fading, for marbles won ("+10"). Shows `+n` when given. It plays
 * once each time it's mounted (give it a new `key` to play it again); people who reduce
 * motion see only the number.
 */
export function MarbleBurst({ n, className }: { n?: number; className?: string }) {
  return (
    <span className={cn('quest-burst relative inline-flex items-center justify-center', className)} role={n === undefined ? undefined : 'status'}>
      <span className="pointer-events-none absolute left-1/2 top-1/2" aria-hidden>
        {BURST.map((m, i) => (
          <Marble
            key={i}
            hue={m.hue}
            className="quest-burst-marble absolute -ml-[0.5em] -mt-[0.5em] size-[1em]"
            style={{ '--x': `${m.x}em`, '--y': `${m.y}em`, '--d': `${m.d}s`, '--s': m.s } as CSSProperties}
          />
        ))}
      </span>
      {n !== undefined && (
        <span className="quest-burst-n relative font-heading font-bold tabular-nums text-[1.6em] leading-none">
          {n >= 0 ? `+${n}` : n}
          <span className="sr-only"> marbles</span>
        </span>
      )}
    </span>
  );
}
