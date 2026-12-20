/**
 * Gem Nook pictures: round gems, each color with its own mark so they tell apart
 * without color, the holding tray, and the icon on the games list.
 */
import { cn } from '@webecke/ui';

export const GEM_LOOK = [
  { fill: '#e23d4a', light: '#ffb3b8', dark: '#8f1d28', mark: 'dot' },
  { fill: '#f0a202', light: '#ffe08a', dark: '#9a6400', mark: 'bar' },
  { fill: '#2f9e44', light: '#b2f2bb', dark: '#1b5e28', mark: 'plus' },
  { fill: '#2b7de9', light: '#a5d0ff', dark: '#154a96', mark: 'ring' },
  { fill: '#8b5cf6', light: '#ddd0ff', dark: '#5b2bb0', mark: 'diamond' },
  { fill: '#0d9488', light: '#99f6e4', dark: '#115e59', mark: 'cross' },
] as const;

function Mark({ kind }: { kind: (typeof GEM_LOOK)[number]['mark'] }) {
  if (kind === 'dot') return <circle cx="50" cy="50" r="8" fill="#fff" opacity="0.85" />;
  if (kind === 'bar') return <rect x="32" y="46" width="36" height="8" rx="4" fill="#fff" opacity="0.85" />;
  if (kind === 'plus')
    return (
      <g fill="#fff" opacity="0.85">
        <rect x="46" y="32" width="8" height="36" rx="3" />
        <rect x="32" y="46" width="36" height="8" rx="3" />
      </g>
    );
  if (kind === 'ring') return <circle cx="50" cy="50" r="10" fill="none" stroke="#fff" strokeWidth="5" opacity="0.9" />;
  if (kind === 'diamond') return <path d="M50 34 L66 50 L50 66 L34 50 Z" fill="#fff" opacity="0.85" />;
  return (
    <g stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.9">
      <path d="M36 36 L64 64" />
      <path d="M64 36 L36 64" />
    </g>
  );
}

/** A round gem of color 1–6. */
export function GemArt({ color, className }: { color: number; className?: string }) {
  const look = GEM_LOOK[color - 1];
  if (!look) return null;
  const id = `gn${color}`;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={id} cx="35%" cy="30%" r="70%">
          <stop offset="0" stopColor={look.light} />
          <stop offset="0.55" stopColor={look.fill} />
          <stop offset="1" stopColor={look.dark} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="52" r="40" fill={look.dark} opacity="0.25" />
      <circle cx="50" cy="48" r="38" fill={`url(#${id})`} stroke={look.dark} strokeWidth="4" />
      <ellipse cx="38" cy="34" rx="10" ry="6" fill="#fff" opacity="0.45" transform="rotate(-25 38 34)" />
      <Mark kind={look.mark} />
    </svg>
  );
}

/** Gem Nook on the games list: a flower of round gems over a small tray. */
export function GemnookIcon({ className }: { className?: string }) {
  const gems: [number, number, number][] = [
    [256, 150, 1],
    [196, 196, 1],
    [316, 196, 1],
    [256, 210, 2],
    [196, 256, 1],
    [316, 256, 1],
    [256, 268, 1],
    [256, 330, 3],
  ];
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#3b2458" />
      <circle cx="256" cy="230" r="190" fill="#f2c14e" opacity="0.12" />
      {gems.map(([x, y, c], i) => {
        const look = GEM_LOOK[c - 1]!;
        return <circle key={i} cx={x} cy={y} r="34" fill={look.fill} stroke={look.dark} strokeWidth="6" />;
      })}
      <rect x="96" y="400" width="320" height="56" rx="16" fill="#2a1840" stroke="#f2c14e" strokeWidth="6" />
      <circle cx="160" cy="428" r="16" fill={GEM_LOOK[0].fill} />
      <circle cx="220" cy="428" r="16" fill={GEM_LOOK[3].fill} />
      <circle cx="280" cy="428" r="16" fill={GEM_LOOK[2].fill} />
    </svg>
  );
}
