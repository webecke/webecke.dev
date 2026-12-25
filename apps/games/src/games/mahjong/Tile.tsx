/**
 * Mahjong's tiles, drawn in code: an ivory face on a jade back, 30 × 40. Suited tiles carry
 * their number in the corner too, so anyone can read them. Kinds as in shared/mahjong.ts;
 * -1 is a tile face down.
 */
import { cn } from '@webecke/ui';
import { memo } from 'react';
import { KINDS, rankOf, suitOf, tileName } from '../../../shared/mahjong';

const NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WINDS = ['東', '南', '西', '北'];
const WIND_LETTERS = ['E', 'S', 'W', 'N'];
const CJK = '"Noto Serif SC","Songti SC","SimSun","Noto Sans SC","PingFang SC","Hiragino Sans","Microsoft YaHei","WenQuanYi Zen Hei",serif';

const INK = '#1d2b4f';
const RED = '#c8282e';
const GREEN = '#17804f';
const BLUE = '#1f5fa8';

/** Where each dot sits, by count (in a 30 × 40 face). */
const DOT_SPOTS: [number, number][][] = [
  [[15, 21]],
  [[15, 12], [15, 30]],
  [[8, 11], [15, 21], [22, 31]],
  [[9, 13], [21, 13], [9, 29], [21, 29]],
  [[9, 12], [21, 12], [15, 21], [9, 30], [21, 30]],
  [[9.5, 10], [20.5, 10], [9.5, 21], [20.5, 21], [9.5, 32], [20.5, 32]],
  [[7, 8], [15, 12], [23, 16], [10, 24], [20, 24], [10, 33], [20, 33]],
  [[9.5, 8], [20.5, 8], [9.5, 16.5], [20.5, 16.5], [9.5, 25], [20.5, 25], [9.5, 33.5], [20.5, 33.5]],
  [[7.5, 10], [15, 10], [22.5, 10], [7.5, 21], [15, 21], [22.5, 21], [7.5, 32], [15, 32], [22.5, 32]],
];
const DOT_COLORS = [RED, GREEN, BLUE];

function Dots({ n }: { n: number }) {
  const spots = DOT_SPOTS[n - 1]!;
  const r = n === 1 ? 9 : n <= 4 ? 5 : n <= 6 ? 4.4 : 3.6;
  return (
    <g>
      {spots.map(([x, y], i) => {
        const c = n === 1 ? RED : n === 7 && i < 3 ? GREEN : n === 5 && i === 2 ? RED : DOT_COLORS[(i + n) % 3]!;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r} fill={c} />
            <circle cx={x} cy={y} r={r * 0.62} fill="#fffaf0" />
            <circle cx={x} cy={y} r={r * 0.34} fill={c} />
            {n === 1 && <circle cx={x} cy={y} r={r * 0.86} fill="none" stroke="#fffaf0" strokeWidth={0.8} strokeDasharray="1.6 1.4" />}
          </g>
        );
      })}
    </g>
  );
}

/** Where each bamboo stick stands (its centre), by count. */
const STICK_SPOTS: [number, number][][] = [
  [],
  [[15, 13], [15, 29]],
  [[15, 13], [9, 29], [21, 29]],
  [[10, 13], [20, 13], [10, 29], [20, 29]],
  [[8, 13], [22, 13], [15, 21], [8, 29], [22, 29]],
  [[7.5, 13], [15, 13], [22.5, 13], [7.5, 29], [15, 29], [22.5, 29]],
  [[15, 8], [7.5, 21], [15, 21], [22.5, 21], [7.5, 33], [15, 33], [22.5, 33]],
  [[7, 13], [12.3, 13], [17.7, 13], [23, 13], [7, 29], [12.3, 29], [17.7, 29], [23, 29]],
  [[7.5, 9], [15, 9], [22.5, 9], [7.5, 21], [15, 21], [22.5, 21], [7.5, 33], [15, 33], [22.5, 33]],
];

function Stick({ x, y, h, color }: { x: number; y: number; h: number; color: string }) {
  return (
    <g>
      <rect x={x - 1.7} y={y - h / 2} width={3.4} height={h} rx={1.6} fill={color} />
      <rect x={x - 2.2} y={y - 0.7} width={4.4} height={1.4} rx={0.7} fill={color} />
      <rect x={x - 0.5} y={y - h / 2 + 1.2} width={1} height={h - 2.4} rx={0.5} fill="#fffaf0" opacity={0.35} />
    </g>
  );
}

function Bamboo({ n }: { n: number }) {
  if (n === 1)
    // The one of bamboo: a young sprout with two leaves.
    return (
      <g>
        <path d="M15 34 C15 26 14 20 15 10" stroke={GREEN} strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <path d="M15 22 C9 21 6 16 6 11 C11 12 14 16 15 22Z" fill={GREEN} />
        <path d="M15 17 C21 16 24 11 24 6 C19 7 16 11 15 17Z" fill="#3fa36b" />
        <circle cx={15} cy={9} r={2.4} fill={RED} />
        <path d="M11 35 h8" stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
      </g>
    );
  const spots = STICK_SPOTS[n - 1]!;
  const h = n >= 7 ? 9.5 : 13;
  return (
    <g>
      {spots.map(([x, y], i) => (
        <Stick key={i} x={x} y={y} h={h} color={(n === 5 && i === 2) || (n === 7 && i === 0) || (n === 9 && i % 3 === 1) ? RED : n === 8 && (i === 1 || i === 6) ? BLUE : GREEN} />
      ))}
    </g>
  );
}

function Glyph({ ch, y, size, color }: { ch: string; y: number; size: number; color: string }) {
  return (
    <text x={15} y={y} textAnchor="middle" dominantBaseline="central" fontFamily={CJK} fontSize={size} fontWeight={700} fill={color}>
      {ch}
    </text>
  );
}

function Corner({ label, color = INK }: { label: string; color?: string }) {
  return (
    <text x={3} y={6.4} fontFamily="Inter, system-ui, sans-serif" fontSize={6} fontWeight={800} fill={color}>
      {label}
    </text>
  );
}

function Flower({ n, season }: { n: number; season: boolean }) {
  const color = season ? ['#2e9b5d', '#e0a106', '#d0531f', '#3f6fb5'][n]! : ['#d94f7a', '#8a54c9', '#e09a12', '#2f8f6a'][n]!;
  if (season)
    return (
      <g>
        <circle cx={15} cy={20} r={8.5} fill={color} opacity={0.18} />
        <path d="M15 9 C22 14 22 26 15 31 C8 26 8 14 15 9Z" fill={color} />
        <path d="M15 11 V29" stroke="#fffaf0" strokeWidth={0.9} />
        <path d="M15 16 L19 13 M15 21 L19.5 18 M15 26 L19 23 M15 16 L11 13 M15 21 L10.5 18 M15 26 L11 23" stroke="#fffaf0" strokeWidth={0.7} />
        <Corner label={`${n + 1}`} color={color} />
      </g>
    );
  return (
    <g>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx={15} cy={14.5} rx={3.6} ry={5.6} fill={color} transform={`rotate(${a} 15 20)`} />
      ))}
      <circle cx={15} cy={20} r={3} fill="#ffd84a" />
      <path d="M15 26 C15 30 13 33 11 35" stroke={GREEN} strokeWidth={1.4} fill="none" />
      <Corner label={`${n + 1}`} color={color} />
    </g>
  );
}

function Face({ k }: { k: number }) {
  if (k < 9)
    return (
      <g>
        <Glyph ch={NUMERALS[k]!} y={13} size={12} color={INK} />
        <Glyph ch="萬" y={28} size={13} color={RED} />
        <Corner label={`${k + 1}`} />
      </g>
    );
  // Dots and bamboo shrink a little toward the bottom right, leaving the corner for the number.
  if (k < 18)
    return (
      <g>
        <g transform="translate(2.6 3.4) scale(0.88)">
          <Dots n={k - 8} />
        </g>
        <Corner label={`${k - 8}`} />
      </g>
    );
  if (k < 27)
    return (
      <g>
        <g transform="translate(2.6 3.4) scale(0.88)">
          <Bamboo n={k - 17} />
        </g>
        <Corner label={`${k - 17}`} />
      </g>
    );
  if (k < 31)
    return (
      <g>
        <Glyph ch={WINDS[k - 27]!} y={21} size={17} color={INK} />
        <Corner label={WIND_LETTERS[k - 27]!} color={BLUE} />
      </g>
    );
  if (k === 31) return <Glyph ch="中" y={21} size={19} color={RED} />;
  if (k === 32) return <Glyph ch="發" y={21} size={18} color={GREEN} />;
  if (k === 33)
    return (
      <g fill="none" stroke={BLUE}>
        <rect x={6} y={7} width={18} height={27} rx={2} strokeWidth={2} />
        <rect x={9} y={10} width={12} height={21} rx={1} strokeWidth={0.8} />
      </g>
    );
  return <Flower n={(k - KINDS) % 4} season={k - KINDS >= 4} />;
}

export interface TileProps {
  k: number;
  className?: string;
  /** Lie it on its side (a claimed tile in a meld). */
  sideways?: boolean;
  /** Dim it (a thrown tile someone claimed). */
  faded?: boolean;
  title?: string;
}

/** A tile drawn in any SVG at 30 × 40 (the tutorial pictures use it). */
export function TileArt({ k }: { k: number }) {
  return k < 0 ? (
      <g>
        <rect x={0.5} y={0.5} width={29} height={39} rx={4} fill="#0f6b4c" />
        <rect x={0.5} y={0.5} width={29} height={36} rx={4} fill="#17895f" />
        <path d="M15 8 L22 18 L15 28 L8 18Z" fill="none" stroke="#7fd1a8" strokeWidth={1.2} opacity={0.7} />
        <circle cx={15} cy={18} r={2.4} fill="#e9c46a" opacity={0.85} />
      </g>
    ) : (
      <g>
        <rect x={0.5} y={0.5} width={29} height={39} rx={4} fill="#0f6b4c" />
        <rect x={0.5} y={0.5} width={29} height={36.5} rx={4} fill="#fbf4e3" stroke="#d8cdb2" strokeWidth={0.6} />
        <rect x={2} y={1.6} width={26} height={2} rx={1} fill="#ffffff" opacity={0.7} />
        <g transform="translate(0 -1.2)">
          <Face k={k} />
        </g>
      </g>
    );
}

/** One tile. Its width comes from `className` (a w- class); the height follows. */
export const Tile = memo(function Tile({ k, className, sideways, faded, title }: TileProps) {
  const label = title ?? (k < 0 ? 'Face-down tile' : tileName(k));
  const body = <TileArt k={k} />;
  return (
    <svg
      viewBox={sideways ? '0 0 40 30' : '0 0 30 40'}
      className={cn('block shrink-0 select-none', faded && 'opacity-40', className)}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      {sideways ? <g transform="rotate(-90 15 15) translate(-10 0)">{body}</g> : body}
    </svg>
  );
});

/** A suit's plain name and number, for words: “3 Dots”. */
export const short = (k: number) => (k < 27 ? `${rankOf(k)} ${['Characters', 'Dots', 'Bamboo'][suitOf(k)]}` : tileName(k));
