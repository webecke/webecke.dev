/**
 * Dungeon Dash's art: every sprite drawn in a 100×100 square, as SVG shapes, for the
 * board (and the icon).
 */
import type { ReactNode } from 'react';
import type { EnemyKind } from '../../../shared/dash';

export function Hero({ facing = 1, dead = false }: { facing?: 1 | -1; dead?: boolean }) {
  return (
    <g transform={facing === -1 ? 'translate(100 0) scale(-1 1)' : undefined} opacity={dead ? 0.45 : 1}>
      <ellipse cx="50" cy="86" rx="24" ry="6" fill="#000" opacity="0.35" />
      {/* Sword */}
      <rect x="74" y="30" width="7" height="36" rx="3" fill="#e2e8f0" />
      <rect x="68" y="62" width="19" height="6" rx="3" fill="#b7791f" />
      <rect x="75" y="67" width="5" height="10" rx="2" fill="#7c4a12" />
      {/* Tunic */}
      <rect x="29" y="50" width="42" height="34" rx="13" fill="#ffb703" />
      <rect x="29" y="66" width="42" height="6" fill="#d98e04" />
      {/* Helmet */}
      <circle cx="50" cy="38" r="21" fill="#cfd8e3" />
      <path d="M50 17c4-9 14-11 18-8-6 1-10 5-12 11z" fill="#e5484d" />
      <rect x="36" y="34" width="28" height="7" rx="3.5" fill="#1f2a37" />
      <circle cx="44" cy="25" r="5" fill="#fff" opacity="0.5" />
    </g>
  );
}

export function Monster({ kind, resting }: { kind: EnemyKind; resting: boolean }) {
  return (
    <g>
      <ellipse cx="50" cy="86" rx={kind === 'ogre' ? 30 : 22} ry="6" fill="#000" opacity={kind === 'ghost' || kind === 'bat' ? 0.15 : 0.35} />
      {ART[kind]}
      {resting && (
        <text x="80" y="24" fill="#cbd5e1" fontSize="22" fontWeight="700" fontFamily="Inter, sans-serif">
          z
        </text>
      )}
    </g>
  );
}

const eyes = (y: number, gap: number, r = 4, color = '#111827') => (
  <>
    <circle cx={50 - gap} cy={y} r={r} fill={color} />
    <circle cx={50 + gap} cy={y} r={r} fill={color} />
  </>
);

const ART: Record<EnemyKind, ReactNode> = {
  rat: (
    <g>
      <path d="M74 70c14 2 18-8 14-14" stroke="#f0a3b5" strokeWidth="4" fill="none" strokeLinecap="round" />
      <ellipse cx="54" cy="64" rx="24" ry="17" fill="#9aa3ad" />
      <circle cx="32" cy="58" r="13" fill="#aab3bd" />
      <circle cx="30" cy="44" r="7" fill="#f0a3b5" />
      <circle cx="42" cy="46" r="6" fill="#f0a3b5" />
      <circle cx="28" cy="56" r="3" fill="#111827" />
      <circle cx="20" cy="62" r="3" fill="#f0a3b5" />
    </g>
  ),
  slime: (
    <g>
      <path d="M18 80c0-30 14-48 32-48s32 18 32 48c0 4-4 6-8 6H26c-4 0-8-2-8-6z" fill="#57c26b" />
      <path d="M30 52c4-8 10-12 16-13" stroke="#b6f0c0" strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="62" r="7" fill="#fff" />
      <circle cx="60" cy="62" r="7" fill="#fff" />
      <circle cx="41" cy="63" r="3.5" fill="#111827" />
      <circle cx="61" cy="63" r="3.5" fill="#111827" />
    </g>
  ),
  bat: (
    <g>
      <path d="M50 52C38 34 16 34 8 46c8-2 12 2 12 8 6-4 12-2 14 4 4-6 10-6 16-6z" fill="#7c3aed" />
      <path d="M50 52c12-18 34-18 42-6-8-2-12 2-12 8-6-4-12-2-14 4-4-6-10-6-16-6z" fill="#7c3aed" />
      <circle cx="50" cy="54" r="14" fill="#8b5cf6" />
      <path d="M41 42l4 6M59 42l-4 6" stroke="#8b5cf6" strokeWidth="5" strokeLinecap="round" />
      {eyes(52, 5, 3, '#fde047')}
    </g>
  ),
  skeleton: (
    <g>
      <path d="M38 66h24M36 74h28M40 82h20" stroke="#e9e4d4" strokeWidth="5" strokeLinecap="round" />
      <rect x="47" y="58" width="6" height="28" rx="3" fill="#e9e4d4" />
      <circle cx="50" cy="38" r="20" fill="#e9e4d4" />
      <rect x="40" y="50" width="20" height="10" rx="3" fill="#e9e4d4" />
      {eyes(38, 8, 5.5, '#1f2937')}
      <path d="M44 54v5M50 54v5M56 54v5" stroke="#9ca3af" strokeWidth="2" />
    </g>
  ),
  ogre: (
    <g>
      <rect x="18" y="56" width="64" height="30" rx="14" fill="#5f6f2a" />
      <circle cx="50" cy="48" r="30" fill="#7a8f3a" />
      <path d="M34 36l12 5M66 36l-12 5" stroke="#2f3a12" strokeWidth="5" strokeLinecap="round" />
      {eyes(46, 10, 4.5)}
      <path d="M36 62q14 8 28 0" stroke="#2f3a12" strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M38 62l3-9 4 8zM62 62l-3-9-4 8z" fill="#fffbeb" />
    </g>
  ),
  ghost: (
    <g opacity="0.88">
      <path d="M22 84V46c0-17 12-28 28-28s28 11 28 28v38l-7-6-7 6-7-6-7 6-7-6-7 6-7-6z" fill="#e8f1ff" />
      <ellipse cx="41" cy="46" rx="5" ry="7" fill="#1e293b" />
      <ellipse cx="59" cy="46" rx="5" ry="7" fill="#1e293b" />
      <ellipse cx="50" cy="62" rx="5" ry="4" fill="#1e293b" />
    </g>
  ),
};

export function Gold() {
  return (
    <g>
      <ellipse cx="50" cy="80" rx="20" ry="5" fill="#000" opacity="0.3" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <ellipse cx={42 + i * 8} cy={72 - i * 10} rx="15" ry="7" fill="#b7791f" />
          <ellipse cx={42 + i * 8} cy={69 - i * 10} rx="15" ry="7" fill="#f5c542" />
        </g>
      ))}
    </g>
  );
}

export function Potion() {
  return (
    <g>
      <ellipse cx="50" cy="82" rx="16" ry="5" fill="#000" opacity="0.3" />
      <rect x="44" y="24" width="12" height="16" rx="2" fill="#cbd5e1" />
      <rect x="42" y="20" width="16" height="6" rx="2" fill="#a16207" />
      <circle cx="50" cy="60" r="20" fill="#e5484d" />
      <circle cx="43" cy="53" r="5" fill="#fff" opacity="0.55" />
    </g>
  );
}

export function Stairs() {
  return (
    <g>
      <rect x="10" y="10" width="80" height="80" rx="10" fill="#0b0d12" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={18 + i * 6} y={22 + i * 16} width={64 - i * 12} height="10" rx="2" fill={['#6b7280', '#4b5563', '#374151', '#1f2937'][i]} />
      ))}
    </g>
  );
}

/** Dungeon Dash on the games list: the hero, a slime and the stairs down. */
export function DashIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={['rounded-2xl', className].filter(Boolean).join(' ')} aria-hidden>
      <rect width="512" height="512" fill="#262a35" />
      <g fill="#30343f">
        <rect x="0" y="0" width="256" height="256" />
        <rect x="256" y="256" width="256" height="256" />
      </g>
      <g transform="translate(296 60) scale(1.5)">
        <Stairs />
      </g>
      <g transform="translate(40 230) scale(2.3)">
        <Hero />
      </g>
      <g transform="translate(290 290) scale(1.7)">
        <Monster kind="slime" resting={false} />
      </g>
    </svg>
  );
}
