/**
 * Rock Paper Scissors' hands (shared/quest/minigames/rps.ts), drawn in code: a cartoon
 * glove in any color with a white cuff and a dark outline, the same on the TV and the
 * phones. Shapes only. Each hand points right; `dir` turns it to point left (the player
 * on the right, facing the other) or up (the phone's buttons).
 */
import { cn } from '@webecke/ui';
import type { Hand } from '../../../../shared/quest/minigames/rps';

const INK = '#1e293b';

interface Part {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, about the part's left middle. */
  turn?: number;
}

/** A finger, thumb or knuckle: a rounded bar. */
function Bar({ x, y, w, h, turn, fill }: Part & { fill: string }) {
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={h / 2}
      transform={turn ? `rotate(${turn} ${x + h / 2} ${y + h / 2})` : undefined}
      style={{ fill }}
      stroke={INK}
      strokeWidth={3.4}
      strokeLinejoin="round"
    />
  );
}

/** In a 120 by 100 box, pointing right: what's behind the palm, then what's in front of it. */
const SHAPES: Record<Hand, { behind: Part[]; front: Part[] }> = {
  // A fist: four knuckles stacked at the front, the thumb across the top.
  rock: {
    behind: [],
    front: [
      { x: 54, y: 25, w: 31, h: 14.5 },
      { x: 54, y: 38.5, w: 33, h: 14.5 },
      { x: 54, y: 52, w: 32, h: 14.5 },
      { x: 54, y: 65.5, w: 28, h: 14 },
      { x: 30, y: 17, w: 46, h: 15 },
    ],
  },
  // Flat: four fingers straight out, the thumb up.
  paper: {
    behind: [{ x: 42.5, y: 22.5, w: 46, h: 15, turn: -55 }],
    front: [
      { x: 52, y: 26, w: 56, h: 13 },
      { x: 52, y: 38.5, w: 62, h: 13 },
      { x: 52, y: 51, w: 58, h: 13 },
      { x: 52, y: 63.5, w: 48, h: 13 },
    ],
  },
  // Two fingers out in a V, the other two curled.
  scissors: {
    behind: [
      { x: 50, y: 25, w: 64, h: 13.5, turn: -15 },
      { x: 50, y: 39, w: 64, h: 13.5, turn: 9 },
    ],
    front: [
      { x: 54, y: 51, w: 30, h: 14.5 },
      { x: 54, y: 64.5, w: 27, h: 14.5 },
    ],
  },
};

export const HAND_NAMES: Record<Hand, string> = { rock: 'Rock', paper: 'Paper', scissors: 'Scissors' };

/** One hand. `color` fills the glove; the cuff is white. */
export function HandArt({ hand, color, dir = 'right', className }: { hand: Hand; color: string; dir?: 'right' | 'left' | 'up'; className?: string }) {
  const s = SHAPES[hand];
  const turn = dir === 'left' ? 'translate(120 0) scale(-1 1)' : dir === 'up' ? 'rotate(-90 60 50)' : undefined;
  return (
    <svg viewBox={dir === 'up' ? '10 -12 100 124' : '-2 -2 124 104'} className={cn('block overflow-visible', className)} aria-hidden>
      <g transform={turn}>
        {s.behind.map((b, i) => (
          <Bar key={`b${i}`} {...b} fill={color} />
        ))}
        <rect x={2} y={31} width={20} height={40} rx={5} fill="#f8fafc" stroke={INK} strokeWidth={3.4} />
        <rect x={15} y={24} width={56} height={56} rx={22} style={{ fill: color }} stroke={INK} strokeWidth={3.4} />
        {s.front.map((b, i) => (
          <Bar key={`f${i}`} {...b} fill={color} />
        ))}
      </g>
    </svg>
  );
}

/** The minigame's icon: a fist and a V of scissors, facing off. */
export function RpsIcon({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center justify-center', className)} aria-hidden>
      <span className="flex w-full items-center">
        <HandArt hand="rock" color="#fbbf24" className="-mr-[6%] w-1/2" />
        <HandArt hand="scissors" color="#38bdf8" dir="left" className="-ml-[6%] w-1/2" />
      </span>
    </span>
  );
}
