/**
 * Emberwild's art, all shapes (no pictures, no text): the icon, the units' marks, and
 * what stands on a tile (trees, hills, resources, buildings, villages, cities). Board
 * pieces are drawn around (0, 0) in hex units, a tile being about 1.73 wide.
 */
import { cn } from '@webecke/ui';
import type { ReactNode } from 'react';
import type { Build, Resource, Terrain, UnitKind } from '../../../shared/ember/data';
import { CORNERS } from '../../../shared/ember/hex';

/** Emberwild on the games list: a hex of land with a camp and a flame rising off it. */
export function EmberIcon({ className }: { className?: string }) {
  const hex = (r: number) => CORNERS.map(([x, y]) => `${256 + x * r},${272 + y * r}`).join(' ');
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2a211b" />
      <polygon points={hex(196)} fill="#3e5a2c" />
      <polygon points={hex(196)} fill="none" stroke="#e8792b" strokeWidth="14" strokeLinejoin="round" />
      <polygon points={hex(150)} fill="#5f8a3d" />
      {/* Two trees and a hill. */}
      <polygon points="150,330 180,262 210,330" fill="#2f6b3a" />
      <polygon points="300,346 334,268 368,346" fill="#2f6b3a" />
      {/* The flame. */}
      <path d="M256 360c-52 0-78-38-70-80 6-32 30-48 40-82 22 22 28 44 24 66 18-10 26-30 26-50 34 30 54 64 50 98-4 30-28 48-70 48z" fill="#e8792b" />
      <path d="M256 346c-26 0-40-18-36-40 3-16 16-26 22-42 12 14 16 26 14 38 10-6 14-16 14-26 16 16 24 32 22 48-2 14-14 22-36 22z" fill="#ffd36e" />
      <circle cx="318" cy="168" r="10" fill="#ffb04a" />
      <circle cx="196" cy="140" r="7" fill="#ffb04a" />
      <circle cx="286" cy="112" r="6" fill="#ffd36e" />
    </svg>
  );
}

/** The land's color under everything else. */
export const LAND: Record<Terrain, string> = {
  field: '#a9c46b',
  forest: '#86ab5a',
  hill: '#c0ae70',
  mountain: '#9d958c',
  shallow: '#73bad2',
  deep: '#2f6f9c',
};

/** What stands on the land: trees, a hill's hump, a peak, ripples. */
export function TerrainMark({ t }: { t: Terrain }) {
  switch (t) {
    case 'forest':
      return (
        <g>
          <polygon points="-0.55,0.28 -0.32,-0.3 -0.09,0.28" fill="#2f6b3a" />
          <polygon points="0.08,0.42 0.34,-0.2 0.6,0.42" fill="#2a5f33" />
          <polygon points="-0.2,0.6 0.02,0.05 0.24,0.6" fill="#367a42" />
        </g>
      );
    case 'hill':
      return (
        <g>
          <path d="M-0.7 0.38 Q-0.3 -0.32 0.12 0.38z" fill="#a38f52" />
          <path d="M-0.1 0.5 Q0.3 -0.12 0.7 0.5z" fill="#b19e60" />
        </g>
      );
    case 'mountain':
      return (
        <g>
          <polygon points="-0.68,0.5 -0.08,-0.62 0.52,0.5" fill="#726b65" />
          <polygon points="-0.27,-0.26 -0.08,-0.62 0.11,-0.26 0.0,-0.18 -0.1,-0.3 -0.18,-0.18" fill="#f1efe9" />
          <polygon points="0.12,0.5 0.42,-0.08 0.72,0.5" fill="#857d76" />
        </g>
      );
    case 'shallow':
      return <path d="M-0.5 0.15 q0.12 -0.1 0.24 0 t0.24 0 M0.05 -0.25 q0.12 -0.1 0.24 0 t0.24 0" fill="none" stroke="#a9dcec" strokeWidth="0.06" strokeLinecap="round" />;
    case 'deep':
      return <path d="M-0.45 0.2 q0.12 -0.1 0.24 0 t0.24 0 M0.0 -0.22 q0.12 -0.1 0.24 0 t0.24 0" fill="none" stroke="#4d8fbd" strokeWidth="0.06" strokeLinecap="round" />;
    default:
      return null;
  }
}

/** A resource waiting to be used. */
export function ResourceMark({ res }: { res: Resource }) {
  switch (res) {
    case 'fruit':
      return (
        <g>
          <path d="M-0.05 -0.42 q0.1 -0.12 0.24 -0.08" fill="none" stroke="#3b6b2a" strokeWidth="0.06" strokeLinecap="round" />
          <circle cx="-0.16" cy="-0.16" r="0.15" fill="#b8325a" />
          <circle cx="0.14" cy="-0.16" r="0.15" fill="#c63e66" />
          <circle cx="-0.01" cy="0.1" r="0.15" fill="#a72a50" />
        </g>
      );
    case 'crop':
      return (
        <g stroke="#7d6216" strokeWidth="0.05" strokeLinecap="round">
          {[-0.24, 0, 0.24].map((x) => (
            <g key={x}>
              <line x1={x} y1="0.34" x2={x} y2="-0.2" />
              <ellipse cx={x} cy="-0.24" rx="0.07" ry="0.16" fill="#e6c24c" stroke="none" />
            </g>
          ))}
        </g>
      );
    case 'game':
      return (
        <g>
          <ellipse cx="0" cy="0.12" rx="0.3" ry="0.16" fill="#9a6235" />
          <circle cx="0.28" cy="-0.08" r="0.11" fill="#9a6235" />
          <path d="M0.26 -0.18 l-0.08 -0.22 M0.32 -0.18 l0.1 -0.22 M0.2 -0.32 l-0.1 -0.04 M0.39 -0.32 l0.1 -0.04" stroke="#5c3a1c" strokeWidth="0.05" strokeLinecap="round" />
          <path d="M-0.2 0.24 v0.18 M0.18 0.24 v0.18" stroke="#5c3a1c" strokeWidth="0.06" strokeLinecap="round" />
        </g>
      );
    case 'ore':
      return (
        <g>
          <polygon points="-0.34,0.28 -0.22,-0.1 0.06,-0.2 0.3,0.0 0.34,0.28" fill="#5e5a57" />
          <circle cx="-0.08" cy="0.04" r="0.06" fill="#f2c14e" />
          <circle cx="0.16" cy="0.12" r="0.05" fill="#f2c14e" />
          <circle cx="0.06" cy="-0.08" r="0.04" fill="#f6dc8a" />
        </g>
      );
    case 'fish':
      return (
        <g>
          <ellipse cx="-0.04" cy="0" rx="0.26" ry="0.13" fill="#f0a35a" />
          <polygon points="0.18,0 0.38,-0.14 0.38,0.14" fill="#f0a35a" />
          <circle cx="-0.18" cy="-0.03" r="0.03" fill="#2a211b" />
        </g>
      );
  }
}

/** A building on a tile. (Picking, hunting and fishing leave nothing behind.) */
export function BuildMark({ build }: { build: Build }) {
  switch (build) {
    case 'farm':
      return (
        <g>
          <polygon points="-0.55,-0.1 0.35,-0.3 0.55,0.25 -0.35,0.45" fill="#d9b13e" />
          <path d="M-0.42 0.0 L0.42 -0.18 M-0.36 0.16 L0.48 -0.02 M-0.3 0.32 L0.52 0.14" stroke="#9c7a1e" strokeWidth="0.05" />
        </g>
      );
    case 'mine':
      return (
        <g>
          <path d="M-0.36 0.4 v-0.3 a0.36 0.36 0 0 1 0.72 0 v0.3z" fill="#4a3a2c" />
          <path d="M-0.2 0.4 v-0.24 a0.2 0.2 0 0 1 0.4 0 v0.24z" fill="#17110c" />
          <circle cx="0.36" cy="-0.26" r="0.06" fill="#f2c14e" />
        </g>
      );
    case 'lumber':
      return (
        <g>
          {[
            [-0.18, 0.22],
            [0.18, 0.22],
            [0, -0.02],
          ].map(([x, y]) => (
            <g key={`${x},${y}`}>
              <rect x={x! - 0.18} y={y! - 0.1} width="0.36" height="0.2" rx="0.06" fill="#8b5a2b" />
              <circle cx={x! + 0.18} cy={y} r="0.1" fill="#d8b27a" />
            </g>
          ))}
        </g>
      );
    case 'market':
      return (
        <g>
          <polygon points="-0.42,0.0 0,-0.38 0.42,0.0" fill="#d0473c" />
          <path d="M-0.28 -0.12 L0 -0.38 M0.0 -0.38 L0.0 0.0 M0 -0.38 L0.28 -0.12" stroke="#f6e6c8" strokeWidth="0.06" />
          <rect x="-0.36" y="0" width="0.72" height="0.32" fill="#e9d5a8" />
          <rect x="-0.12" y="0.08" width="0.24" height="0.24" fill="#8b5a2b" />
        </g>
      );
    case 'shrine':
      return (
        <g>
          <rect x="-0.32" y="0.3" width="0.64" height="0.12" fill="#cfc6b6" />
          <polygon points="-0.14,0.3 -0.1,-0.4 0,-0.52 0.1,-0.4 0.14,0.3" fill="#efe9dc" />
          <circle cx="0" cy="-0.6" r="0.08" fill="#ffb04a" />
        </g>
      );
    default:
      return null;
  }
}

/** An unclaimed village: two huts. */
export function VillageMark() {
  return (
    <g>
      {[
        [-0.26, 0.08, 0.3],
        [0.22, 0.2, 0.26],
      ].map(([x, y, s]) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <rect x="-0.8" y="-0.2" width="1.6" height="1.0" fill="#e3d2ae" />
          <polygon points="-1.0,-0.2 0,-1.0 1.0,-0.2" fill="#8b5a2b" />
          <rect x="-0.22" y="0.2" width="0.44" height="0.6" fill="#5c3a1c" />
        </g>
      ))}
      <circle cx="0.02" cy="-0.3" r="0.07" fill="#ffb04a" />
    </g>
  );
}

/** A city: more houses as it grows, roofs in its tribe's color, walls if it has them. */
export function CityMark({ level, color, dark, walls, capital }: { level: number; color: string; dark: string; walls: boolean; capital: boolean }) {
  const spots: [number, number, number][] = [
    [0, 0.02, 0.34],
    [-0.34, 0.2, 0.26],
    [0.34, 0.2, 0.26],
    [-0.2, -0.26, 0.22],
    [0.22, -0.26, 0.22],
  ];
  const houses = spots.slice(0, Math.min(spots.length, 1 + Math.ceil(level / 1.3)));
  return (
    <g>
      <ellipse cx="0" cy="0.22" rx="0.74" ry="0.46" fill="#d7c39a" opacity="0.85" />
      {walls ? <ellipse cx="0" cy="0.18" rx="0.8" ry="0.54" fill="none" stroke="#6d665e" strokeWidth="0.1" /> : null}
      {[...houses]
        .sort((a, b) => a[1] - b[1])
        .map(([x, y, s]) => (
          <g key={`${x},${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
            <rect x="-0.8" y="-0.2" width="1.6" height="1.0" fill="#f3e7cf" stroke={dark} strokeWidth="0.1" />
            <polygon points="-1.05,-0.15 0,-1.0 1.05,-0.15" fill={color} stroke={dark} strokeWidth="0.1" strokeLinejoin="round" />
            <rect x="-0.2" y="0.25" width="0.4" height="0.55" fill={dark} />
          </g>
        ))}
      {capital ? (
        <g transform="translate(0.46 -0.42)">
          <line x1="0" y1="0.32" x2="0" y2="-0.2" stroke="#3a2c22" strokeWidth="0.05" />
          <polygon points="0,-0.22 0.28,-0.12 0,-0.02" fill={color} stroke={dark} strokeWidth="0.03" />
        </g>
      ) : null}
    </g>
  );
}

/** A unit's mark, drawn in white inside its token, around (0, 0) at about ±0.32. */
export function UnitGlyph({ kind, color = '#fff' }: { kind: UnitKind; color?: string }) {
  const s = { stroke: color, strokeWidth: 0.08, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  switch (kind) {
    case 'spear':
      return (
        <g>
          <line x1="0" y1="0.34" x2="0" y2="-0.14" {...s} />
          <polygon points="-0.1,-0.12 0,-0.36 0.1,-0.12" fill={color} />
        </g>
      );
    case 'bow':
      return (
        <g>
          <path d="M-0.12 -0.32 Q0.3 0 -0.12 0.32" {...s} />
          <line x1="-0.12" y1="-0.32" x2="-0.12" y2="0.32" {...s} strokeWidth={0.04} />
          <line x1="-0.28" y1="0" x2="0.24" y2="0" {...s} strokeWidth={0.05} />
          <polygon points="0.22,-0.07 0.34,0 0.22,0.07" fill={color} />
        </g>
      );
    case 'rider':
      return <path d="M-0.22 -0.28 V0.04 A0.22 0.22 0 0 0 0.22 0.04 V-0.28" {...s} strokeWidth={0.12} />;
    case 'warden':
      return <path d="M0 -0.34 L0.28 -0.24 V0.0 Q0.28 0.24 0 0.36 Q-0.28 0.24 -0.28 0.0 V-0.24z" fill={color} />;
    case 'blade':
      return (
        <g>
          <polygon points="-0.05,0.12 -0.05,-0.26 0,-0.36 0.05,-0.26 0.05,0.12" fill={color} />
          <line x1="-0.18" y1="0.14" x2="0.18" y2="0.14" {...s} />
          <line x1="0" y1="0.16" x2="0" y2="0.34" {...s} />
        </g>
      );
    case 'trebuchet':
      return (
        <g>
          <path d="M-0.3 0.3 L0 -0.12 L0.3 0.3 M-0.34 0.3 H0.34" {...s} />
          <line x1="-0.3" y1="-0.3" x2="0.22" y2="0.04" {...s} />
          <circle cx="-0.3" cy="-0.3" r="0.07" fill={color} />
        </g>
      );
    case 'lancer':
      return (
        <g>
          <line x1="-0.3" y1="0.32" x2="0.28" y2="-0.3" {...s} />
          <polygon points="0.06,-0.08 0.24,-0.26 0.3,-0.02" fill={color} />
          <polygon points="0.28,-0.3 0.34,-0.36 0.32,-0.26" fill={color} />
        </g>
      );
  }
}

/** A unit's mark on its own, for buttons and the panel: a token in the tribe's color. */
export function UnitBadge({ kind, color, dark, className }: { kind: UnitKind; color: string; dark: string; className?: string }) {
  return (
    <svg viewBox="-0.6 -0.6 1.2 1.2" className={cn('size-9 shrink-0', className)} aria-hidden>
      <circle r="0.52" fill={color} stroke={dark} strokeWidth="0.08" />
      <UnitGlyph kind={kind} />
    </svg>
  );
}

/** A building's or resource's mark on its own, for the panel's buttons. */
export function TileBadge({ children, terrain, className }: { children: ReactNode; terrain: Terrain; className?: string }) {
  const hex = CORNERS.map(([x, y]) => `${x * 0.9},${y * 0.9}`).join(' ');
  return (
    <svg viewBox="-0.9 -0.9 1.8 1.8" className={cn('size-9 shrink-0', className)} aria-hidden>
      <polygon points={hex} fill={LAND[terrain]} />
      {children}
    </svg>
  );
}

/** A star, the game's money. */
export function Star({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('inline-block size-4 shrink-0', className)} aria-hidden>
      <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3 6.1 20.5l1.3-6.5L2.5 9.4l6.6-.8z" fill="#f2b33d" stroke="#b9791b" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
