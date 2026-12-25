/**
 * Copycat's four marbles (shared/quest/minigames/copycat.ts), the same on the TV and the
 * phones: Quest's glass marbles, each in its own color and place, with its own shape on
 * it (so it never rests on color alone) and its own note. Shapes only.
 */
import { cn } from '@webecke/ui';
import { useId, type CSSProperties } from 'react';
import { MarbleArt } from '../marbles';

export type PadShape = 'triangle' | 'star' | 'square' | 'heart';

/** Top left, top right, bottom left, bottom right; keys 1 to 4. Colors after the color-blind safe set in props.ts. */
export const PADS: { name: string; shape: PadShape; hue: number; glow: string; note: number }[] = [
  { name: 'Green triangle', shape: 'triangle', hue: 152, glow: '#1fe0a5', note: 392.0 },
  { name: 'Red star', shape: 'star', hue: 8, glow: '#ff5a2a', note: 523.25 },
  { name: 'Yellow square', shape: 'square', hue: 50, glow: '#ffe14d', note: 659.25 },
  { name: 'Blue heart', shape: 'heart', hue: 212, glow: '#3aa0ff', note: 783.99 },
];

const star = (() => {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 15.5 : 6.6;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(32 + r * Math.cos(a)).toFixed(2)},${(33 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
})();

/** A pad's shape, white with a dark edge, in the marble's 64 by 64 square. */
export function PadSymbol({ shape }: { shape: PadShape }) {
  const look = { fill: '#fff', stroke: 'rgb(0 0 0 / 0.55)', strokeWidth: 2.4, strokeLinejoin: 'round' as const, paintOrder: 'stroke' as const };
  switch (shape) {
    case 'triangle':
      return <path d="M32 17.5 L46.5 43 L17.5 43 Z" {...look} />;
    case 'star':
      return <polygon points={star} {...look} />;
    case 'square':
      return <rect x="19.5" y="19.5" width="25" height="25" rx="3.5" {...look} />;
    case 'heart':
      return <path d="M32 46.5C18.5 38 14.5 30 18.6 24C22.5 18.6 29.2 19.4 32 25.2C34.8 19.4 41.5 18.6 45.4 24C49.5 30 45.5 38 32 46.5Z" {...look} />;
  }
}

/** One pad's marble with its shape on it. */
export function PadMarble({ pad, className, style }: { pad: number; className?: string; style?: CSSProperties }) {
  const id = useId();
  const p = PADS[pad]!;
  return (
    <svg viewBox="0 0 64 64" className={cn('block', className)} style={style} aria-hidden>
      <MarbleArt id={id} hue={p.hue} />
      <PadSymbol shape={p.shape} />
    </svg>
  );
}

/** The minigame's icon: the four marbles in their places. */
export function CopycatIcon({ className }: { className?: string }) {
  return (
    <span className={cn('grid grid-cols-2 gap-[6%]', className)} aria-hidden>
      {PADS.map((_, i) => (
        <PadMarble key={i} pad={i} className="size-full" />
      ))}
    </span>
  );
}
