/**
 * Webecke Quest's pictures and props: the icon, the Box, marbles, power-ups, dice and the
 * teams' tokens (tokens.tsx). Shapes only; nothing here draws a goat. The props don't belong
 * to any one map.
 */
import { useId } from 'react';
import { cn } from '@webecke/ui';
import type { PowerUpId } from '../../../shared/quest/items';
import { BoxDefs, BoxShadow, ClosedBody } from './box';
import { OneDie } from './dice';
import { MarbleArt } from './marbles';

export { TheBox, BoxReveal, BOX_REVEAL_MS } from './box';
export { Marble, MarbleCount, MarbleBurst, MARBLE_HUE } from './marbles';
export { Die, DieRoll, DIE_FACES, DIE_LOOKS, ROLL_MS, LAND_MS, type DieFace } from './dice';
export { type PieceOutfit } from './piece';
export { Token, TokenChip, TOKEN_NAMES } from './tokens';
export { PIECE_COLORS, colorFor, type PieceColor } from './props';

/** Marbles tumbling down the mountain in the icon: where, how big and what color. */
const ICON_MARBLES = [
  { x: 304, y: 366, r: 19, hue: 340 },
  { x: 352, y: 404, r: 25, hue: 212 },
  { x: 398, y: 440, r: 29, hue: 150 },
  { x: 440, y: 476, r: 31, hue: 42 },
  { x: 196, y: 384, r: 20, hue: 22 },
  { x: 142, y: 428, r: 27, hue: 275 },
  { x: 88, y: 470, r: 30, hue: 190 },
];

/** Webecke Quest on the games list: the Box on a snowy summit at dusk, marbles spilling down. */
export function QuestIcon({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1b2a5a" />
          <stop offset="0.45" stopColor="#58508f" />
          <stop offset="0.75" stopColor="#d9858a" />
          <stop offset="1" stopColor="#ffbd7a" />
        </linearGradient>
        <radialGradient id={`${id}-sun`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff3c4" stopOpacity="0.95" />
          <stop offset="0.4" stopColor="#ffd27a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff9f6b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-rockL`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7d8fc4" />
          <stop offset="1" stopColor="#3b4775" />
        </linearGradient>
        <linearGradient id={`${id}-rockR`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4f5d94" />
          <stop offset="1" stopColor="#262f57" />
        </linearGradient>
        <linearGradient id={`${id}-snow`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d6e1f5" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="#1b2a5a" />
      <rect width="512" height="512" fill={`url(#${id}-sky)`} />
      {/* Stars coming out, and the sun glowing behind the summit. */}
      <g fill="#fff">
        <circle cx="64" cy="70" r="3.5" opacity="0.85" />
        <circle cx="140" cy="40" r="2.5" opacity="0.6" />
        <circle cx="430" cy="58" r="3.5" opacity="0.8" />
        <circle cx="468" cy="132" r="2.5" opacity="0.55" />
        <circle cx="36" cy="160" r="2.5" opacity="0.5" />
        <circle cx="380" cy="24" r="2" opacity="0.6" />
      </g>
      <circle cx="256" cy="236" r="210" fill={`url(#${id}-sun)`} />
      {/* Far peaks. */}
      <path d="M-10 360L70 270L120 310L190 240L256 330L330 230L400 300L450 260L522 330V520H-10Z" fill="#6b5f9c" opacity="0.55" />
      {/* The mountain: a lit face, a shaded face, and a broad snowy top for the Box to sit on. */}
      <path d="M-30 540L104 388L146 304L246 282L330 540Z" fill={`url(#${id}-rockL)`} />
      <path d="M246 282L366 294L404 372L548 540H330Z" fill={`url(#${id}-rockR)`} />
      <g stroke="#1d2547" strokeOpacity="0.35" strokeWidth="5" strokeLinecap="round" fill="none">
        <path d="M150 440L180 470L170 520M70 470L96 500M262 430L250 480L272 520" />
        <path d="M380 420L410 470M446 440L470 470M340 460L352 520" />
      </g>
      <path d="M96 408Q122 372 138 316Q150 292 196 284Q246 274 300 280Q350 284 370 304Q390 352 424 404Q404 396 390 410Q372 392 354 414Q338 396 320 418L306 398Q286 416 270 402Q250 424 230 404Q208 420 194 400Q172 418 154 402Q130 418 96 408Z" fill={`url(#${id}-snow)`} />
      <path d="M246 280L300 280Q350 284 370 304Q390 352 424 404Q404 396 390 410Q372 392 354 414Q338 396 320 418L306 398Q286 416 270 402Z" fill="#a9b9df" opacity="0.5" />
      <path d="M150 318Q160 300 196 294" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" />
      <path d="M60 456L104 432L88 474ZM432 452L474 474L444 490Z" fill="#fff" opacity="0.3" />
      {/* The Box, on top of the world. */}
      <g transform="translate(118 84) scale(1.38)">
        <BoxDefs id={id} />
        <BoxShadow id={id} />
        <ClosedBody id={id} label={false} />
      </g>
      {/* Marbles spilling down both sides. */}
      {ICON_MARBLES.map((m, i) => (
        <g key={i} transform={`translate(${m.x - m.r} ${m.y - m.r}) scale(${(m.r * 2) / 64})`}>
          <ellipse cx="34" cy="62" rx="24" ry="5" fill="#0d1230" opacity="0.35" />
          <MarbleArt id={`${id}-m${i}`} hue={m.hue} />
        </g>
      ))}
    </svg>
  );
}

/** Each power-up's card color. Dice power-ups match their die (`DIE_LOOKS`). */
export const POWER_UP_COLORS: Record<PowerUpId, string> = {
  double: '#7650f0',
  steady: '#15a586',
  gamble: '#d42b58',
  extra: '#f07a14',
  shield: '#2f6fd6',
};

function mix(hex: string, amount: number) {
  const n = parseInt(hex.replace('#', ''), 16);
  const m = (c: number) => Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount);
  return `#${((m((n >> 16) & 255) << 16) | (m((n >> 8) & 255) << 8) | m(n & 255)).toString(16).padStart(6, '0')}`;
}

const INK = '#1c1a26';

/** A four-pointed sparkle around (x, y). */
function Sparkle({ x, y, r, opacity = 1 }: { x: number; y: number; r: number; opacity?: number }) {
  const k = r * 0.28;
  return <path d={`M${x} ${y - r}Q${x + k} ${y - k} ${x + r} ${y}Q${x + k} ${y + k} ${x} ${y + r}Q${x - k} ${y + k} ${x - r} ${y}Q${x - k} ${y - k} ${x} ${y - r}Z`} fill="#fff" opacity={opacity} />;
}

/** What's on each card, in the card's 100 by 120 frame. */
function PowerUpArt({ id, power }: { id: string; power: PowerUpId }) {
  switch (power) {
    case 'double':
      return (
        <g>
          <g transform="translate(2 26) scale(0.6) rotate(-12 50 50)">
            <OneDie kind="double" face={5} />
          </g>
          <g transform="translate(40 44) scale(0.6) rotate(10 50 50)">
            <OneDie kind="double" face={6} />
          </g>
          <Sparkle x={82} y={30} r={6} />
        </g>
      );
    case 'steady':
      return (
        <g>
          <g transform="translate(19 20) scale(0.64)">
            <OneDie kind="steady" face={3} />
          </g>
          {/* A spirit level, its bubble dead center. */}
          <rect x={16} y={84} width={68} height={18} rx={9} fill="#f3f7f5" stroke={INK} strokeWidth={2.4} />
          <rect x={30} y={88.5} width={40} height={9} rx={4.5} fill="#c8f08a" stroke="#5f8a2a" strokeWidth={1.2} />
          <ellipse cx={50} cy={93} rx={6} ry={3.2} fill="#fff" stroke="#5f8a2a" strokeWidth={1} />
          <path d="M42 87.5V98.5M58 87.5V98.5" stroke={INK} strokeWidth={1.6} />
        </g>
      );
    case 'gamble':
      return (
        <g>
          <g transform="translate(14 22) scale(0.72) rotate(-6 50 50)">
            <OneDie kind="gamble" face={10} />
          </g>
          <Sparkle x={20} y={30} r={7} />
          <Sparkle x={84} y={86} r={6} opacity={0.9} />
          <Sparkle x={82} y={28} r={4} opacity={0.8} />
        </g>
      );
    case 'extra':
      return (
        <g>
          {/* Round again: an arrow circling the die. */}
          <path d="M80 62A31 31 0 1 1 66 34" fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" />
          <path d="M80 62A31 31 0 1 1 66 34" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
          <path d="M58 22L80 30L66 48Z" fill="#fff" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          <g transform="translate(28 38) scale(0.46)">
            <OneDie kind="plain" face={6} />
          </g>
        </g>
      );
    case 'shield':
      return (
        <g>
          {/* Horns curling up from the shield's shoulders. */}
          {[1, -1].map((s) => (
            <g key={s} transform={s === -1 ? 'translate(100 0) scale(-1 1)' : undefined}>
              <path d="M34 42C24 40 14 32 14 18C14 12 18 8 22 10C20 18 26 28 40 34Z" fill={`url(#${id}-horn)`} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />
              <path d="M20 16C21 20 23 23 27 26M18 22C20 26 24 29 30 31" stroke="#b49a6c" strokeWidth={1.4} fill="none" strokeLinecap="round" />
            </g>
          ))}
          <path d="M24 38Q50 28 76 38V62Q76 88 50 102Q24 88 24 62Z" fill="#e8eef7" stroke={INK} strokeWidth={2.6} strokeLinejoin="round" />
          <path d="M30 42Q50 34 70 42V62Q70 83 50 95Q30 83 30 62Z" fill={`url(#${id}-field)`} />
          <path d="M50 37V95" stroke="#fff" strokeOpacity={0.25} strokeWidth={8} />
          {/* A gold boss in the middle, like a marble set in the shield. */}
          <circle cx={50} cy={63} r={10} fill="#ffcf3d" stroke={INK} strokeWidth={2.2} />
          <circle cx={46.5} cy={59.5} r={3.4} fill="#fff6cf" />
          <path d="M33 46Q50 40 67 46" stroke="#fff" strokeOpacity={0.55} strokeWidth={2.2} fill="none" strokeLinecap="round" />
        </g>
      );
  }
}

/**
 * A power-up as a collectible card: its own color, a spotlight behind its picture, a gold
 * corner gem and a glossy sheen. 100 by 120. Its name is in `POWER_UPS` (shared/quest/items).
 */
export function PowerUpIcon({ id: power, className }: { id: PowerUpId; className?: string }) {
  const id = useId();
  const c = POWER_UP_COLORS[power];
  return (
    <svg viewBox="0 0 100 120" className={cn('block', className)} aria-hidden>
      <defs>
        <linearGradient id={`${id}-frame`} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={mix(c, 0.35)} />
          <stop offset="0.5" stopColor={c} />
          <stop offset="1" stopColor={mix(c, -0.35)} />
        </linearGradient>
        <radialGradient id={`${id}-panel`} cx="0.5" cy="0.42" r="0.7">
          <stop offset="0" stopColor={mix(c, 0.82)} />
          <stop offset="0.55" stopColor={mix(c, 0.45)} />
          <stop offset="1" stopColor={mix(c, 0.05)} />
        </radialGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="0.46" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-horn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff7e6" />
          <stop offset="1" stopColor="#d9c39a" />
        </linearGradient>
        <linearGradient id={`${id}-field`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5d9bff" />
          <stop offset="1" stopColor="#1f4fae" />
        </linearGradient>
        <clipPath id={`${id}-clip`}>
          <rect x={9} y={9} width={82} height={102} rx={9} />
        </clipPath>
      </defs>
      <rect x={1.5} y={1.5} width={97} height={117} rx={15} fill={mix(c, -0.55)} />
      <rect x={3.5} y={3.5} width={93} height={113} rx={13} fill={`url(#${id}-frame)`} />
      <rect x={9} y={9} width={82} height={102} rx={9} fill={`url(#${id}-panel)`} />
      <g clipPath={`url(#${id}-clip)`}>
        {/* A sunburst behind the picture. */}
        <g opacity={0.35}>
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M50 60L44 -20H56Z" fill="#fff" transform={`rotate(${i * 30} 50 60)`} />
          ))}
        </g>
        <PowerUpArt id={id} power={power} />
        <rect x={9} y={9} width={82} height={102} fill={`url(#${id}-sheen)`} />
      </g>
      <rect x={9} y={9} width={82} height={102} rx={9} fill="none" stroke={mix(c, -0.45)} strokeWidth={1.6} />
      <rect x={4.5} y={4.5} width={91} height={111} rx={12} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={1} />
      {/* A gold gem in the top corners, like a rare card. */}
      {[14, 86].map((x) => (
        <g key={x}>
          <path d={`M${x} 3L${x + 4.5} 7.5L${x} 12L${x - 4.5} 7.5Z`} fill="#ffd34d" stroke={mix(c, -0.55)} strokeWidth={1.2} strokeLinejoin="round" />
          <path d={`M${x} 4.6L${x + 2} 7.5L${x} 7.5Z`} fill="#fff7c2" />
        </g>
      ))}
    </svg>
  );
}
