/**
 * Spellweave's pictures: the five gems (each its own shape as well as its own color, so
 * they tell apart without color) and their charges, the Storm orb, the hex stone, the
 * relic, the glyph under a cell, the match shapes for how to play, and the icon on the
 * games list.
 */
import { cn } from '@webecke/ui';
import type { Piece, Power } from '../../../shared/weave';

/** Each gem's color: the fill, a lighter top and a darker edge. */
export const GEM_COLORS = [
  { fill: '#ff5a36', light: '#ffb199', dark: '#a8240c' }, // Flame
  { fill: '#2f9bff', light: '#a6d4ff', dark: '#0d4f99' }, // Tide
  { fill: '#ffc93c', light: '#fff0b3', dark: '#b07800' }, // Spark
  { fill: '#3fcf6a', light: '#b5f5c6', dark: '#167a35' }, // Leaf
  { fill: '#b07cff', light: '#e3d0ff', dark: '#5b2bb0' }, // Dusk
] as const;

/** The shape of each gem, in a 100 × 100 box. */
const GEM_SHAPES = [
  // Flame: a flame with a curl at the tip.
  'M50 8C58 26 80 38 80 62A30 30 0 0 1 20 62C20 46 30 38 36 28C38 40 44 46 50 46C46 32 46 20 50 8Z',
  // Tide: a drop.
  'M50 8C64 30 82 46 82 64A32 32 0 0 1 18 64C18 46 36 30 50 8Z',
  // Spark: a four-pointed star.
  'M50 6L61 39L94 50L61 61L50 94L39 61L6 50L39 39Z',
  // Leaf: a leaf on a slant.
  'M18 82C14 50 34 18 84 14C86 60 58 86 18 82Z',
  // Dusk: a crescent moon.
  'M62 10A40 40 0 1 0 90 64A32 32 0 1 1 62 10Z',
] as const;

/** A gem, with its charge drawn over it if it has one. */
export function GemArt({ color, power, className }: { color: number; power?: Power; className?: string }) {
  const c = GEM_COLORS[color]!;
  const id = `wg${color}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.45" stopColor={c.fill} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
      </defs>
      {power === 'nova' && <circle cx="50" cy="52" r="47" fill={c.fill} opacity="0.35" stroke="#fff4c2" strokeWidth="4" strokeDasharray="10 8" />}
      <path d={GEM_SHAPES[color]} fill={`url(#${id})`} stroke={c.dark} strokeWidth="4" strokeLinejoin="round" />
      <ellipse cx="40" cy="40" rx="9" ry="6" fill="#fff" opacity="0.55" transform="rotate(-30 40 40)" />
      {power && <Charge power={power} />}
    </svg>
  );
}

/** What a charged gem wears: Fire's arrows across or up and down, Nova's star, a Wisp's wings. */
function Charge({ power }: { power: Power }) {
  const stroke = { stroke: '#fffbe6', strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  if (power === 'fire-h' || power === 'fire-v')
    return (
      <g transform={power === 'fire-v' ? 'rotate(90 50 52)' : undefined}>
        <path d="M22 52H78" {...stroke} strokeWidth={9} opacity="0.55" />
        <path d="M22 52H78" {...stroke} strokeWidth={4} />
        <path d="M30 40L16 52L30 64M70 40L84 52L70 64" {...stroke} />
      </g>
    );
  if (power === 'nova') return <path d="M50 34L55 47L68 52L55 57L50 70L45 57L32 52L45 47Z" fill="#fffbe6" stroke="#b07800" strokeWidth="2" />;
  return (
    <g fill="#fffbe6" stroke="#5b4a1a" strokeWidth="2">
      <path d="M44 50C30 36 14 38 8 46C18 46 26 54 44 56Z" />
      <path d="M56 50C70 36 86 38 92 46C82 46 74 54 56 56Z" />
      <circle cx="50" cy="53" r="6" />
    </g>
  );
}

/** A Storm orb: dark, with a spark of every kind of gem going round it. */
export function StormArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id="wstorm" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#8e7bff" />
          <stop offset="0.55" stopColor="#2d1a66" />
          <stop offset="1" stopColor="#120a2e" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="40" fill="url(#wstorm)" stroke="#fff4c2" strokeWidth="3" />
      <g className="weave-storm-spin">
        {GEM_COLORS.map((c, n) => {
          const a = (n / GEM_COLORS.length) * Math.PI * 2;
          return <circle key={n} cx={50 + Math.cos(a) * 27} cy={50 + Math.sin(a) * 27} r="7" fill={c.fill} stroke="#fff" strokeWidth="1.5" />;
        })}
      </g>
      <path d="M54 26L40 52H52L44 74L62 44H50Z" fill="#fff4c2" stroke="#b07800" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

/** A hex stone. Thick ones wear a gold ring, one for each crack past the first. */
export function HexArt({ hp, className }: { hp: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x="7" y="7" width="86" height="86" rx="18" fill="#2a1631" stroke={hp > 1 ? '#d9a441' : '#6d2a7f'} strokeWidth={hp > 1 ? 7 : 5} />
      <rect x="16" y="16" width="68" height="68" rx="12" fill="#1c0e22" />
      <g fill="none" stroke="#ff4fd8" strokeWidth="5" strokeLinecap="round" opacity="0.9">
        <path d="M30 50Q50 28 70 50Q50 72 30 50Z" />
        <circle cx="50" cy="50" r="6" fill="#ff4fd8" />
        <path d="M50 22V30M50 70V78M24 50H18M82 50H76" />
      </g>
      {hp > 1 && <rect x="2" y="2" width="96" height="96" rx="22" fill="none" stroke="#d9a441" strokeWidth="2" opacity="0.7" />}
      {hp > 2 && <rect x="21" y="21" width="58" height="58" rx="9" fill="none" stroke="#d9a441" strokeWidth="3" opacity="0.85" />}
    </svg>
  );
}

/** A relic: a small gilded spellbook with a clasp. */
export function RelicArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <path d="M22 18H72A8 8 0 0 1 80 26V86H30A8 8 0 0 1 22 78Z" fill="#7a3b1c" stroke="#3d1a08" strokeWidth="4" strokeLinejoin="round" />
      <path d="M30 78H80V86H30A4 4 0 0 1 30 78Z" fill="#f6ecd0" stroke="#3d1a08" strokeWidth="3" />
      <path d="M22 26V78" stroke="#f2c14e" strokeWidth="5" />
      <circle cx="52" cy="46" r="15" fill="none" stroke="#f2c14e" strokeWidth="5" />
      <path d="M52 34L56 44L66 46L56 49L52 58L48 49L38 46L48 44Z" fill="#f2c14e" />
      <rect x="74" y="42" width="12" height="12" rx="3" fill="#f2c14e" stroke="#8a5a00" strokeWidth="2" />
    </svg>
  );
}

/** Any piece, drawn to fill its cell. */
export function PieceArt({ piece, className }: { piece: Piece; className?: string }) {
  if (piece.kind === 'gem') return <GemArt color={piece.color} power={piece.power} className={className} />;
  if (piece.kind === 'storm') return <StormArt className={className} />;
  if (piece.kind === 'relic') return <RelicArt className={className} />;
  return <HexArt hp={piece.hp} className={className} />;
}

/** A glyph under a cell: a gold rune, with a second ring when it's two deep. */
export function GlyphArt({ layers, className }: { layers: number; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <rect x="4" y="4" width="92" height="92" rx="14" fill="#f2c14e" opacity={layers > 1 ? 0.32 : 0.18} />
      <g fill="none" stroke="#f2c14e" strokeWidth="4" strokeLinecap="round" opacity="0.85">
        <circle cx="50" cy="50" r="30" />
        <path d="M50 24V76M28 38L72 62M28 62L72 38" opacity="0.7" />
        {layers > 1 && <rect x="9" y="9" width="82" height="82" rx="12" strokeWidth="5" />}
      </g>
    </svg>
  );
}

/** A match's shape as dots on a little grid, for how to play: what it makes. */
export type MatchShape = 'fire' | 'nova' | 'wisp' | 'storm';

export function MatchShapeArt({ shape, color, className }: { shape: MatchShape; color: number; className?: string }) {
  const cells: [number, number][] = {
    fire: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
    storm: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
    ],
    nova: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
    wisp: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  }[shape] as [number, number][];
  return (
    <svg viewBox="0 0 50 30" className={className} aria-hidden>
      {Array.from({ length: 15 }, (_, n) => (
        <circle key={n} cx={5 + (n % 5) * 10} cy={5 + Math.floor(n / 5) * 10} r="2" fill="currentColor" opacity="0.25" />
      ))}
      {cells.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={5 + x * 10} cy={5 + y * 10} r="4.2" fill={GEM_COLORS[color]!.fill} stroke={GEM_COLORS[color]!.dark} strokeWidth="1" />
      ))}
    </svg>
  );
}

/** Spellweave on the games list: gems in a row over an open spellbook, a hex stone below. */
export function WeaveIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#0f2a22" />
      <circle cx="256" cy="230" r="190" fill="#f2c14e" opacity="0.12" />
      <path d="M64 360Q160 320 256 360Q352 320 448 360V420Q352 380 256 420Q160 380 64 420Z" fill="#e9dfc4" />
      <path d="M256 360V420" stroke="#b9a77a" strokeWidth="8" />
      <g transform="translate(76 120) scale(1.2)">
        <path d={GEM_SHAPES[0]} fill={GEM_COLORS[0].fill} stroke={GEM_COLORS[0].dark} strokeWidth="5" />
      </g>
      <g transform="translate(196 92) scale(1.2)">
        <path d={GEM_SHAPES[2]} fill={GEM_COLORS[2].fill} stroke={GEM_COLORS[2].dark} strokeWidth="5" />
      </g>
      <g transform="translate(316 120) scale(1.2)">
        <path d={GEM_SHAPES[1]} fill={GEM_COLORS[1].fill} stroke={GEM_COLORS[1].dark} strokeWidth="5" />
      </g>
      <path d="M96 230H416" stroke="#f2c14e" strokeWidth="10" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}
