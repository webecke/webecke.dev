/**
 * Maki Loop's sushi: eight kinds, each its own shape on its own color of plate, so no
 * two tell apart by color alone. Drawn in SVG units around (0, 0), 40 across.
 */
import { cn } from '@webecke/ui';
import type { CSSProperties } from 'react';

export const SUSHI = [
  { name: 'salmon nigiri', plate: '#2563eb' },
  { name: 'tuna nigiri', plate: '#ca8a04' },
  { name: 'tamago', plate: '#dc2626' },
  { name: 'cucumber maki', plate: '#e2e8f0' },
  { name: 'shrimp', plate: '#16a34a' },
  { name: 'ikura', plate: '#db2777' },
  { name: 'onigiri', plate: '#7c3aed' },
  { name: 'inari', plate: '#0d9488' },
] as const;

const RICE = '#fdfbf4';
const RICE_EDGE = '#ddd5c0';
const NORI = '#1f2a24';

function Rice({ y = 4 }: { y?: number }) {
  return <ellipse cx="0" cy={y} rx="12.5" ry="7" fill={RICE} stroke={RICE_EDGE} strokeWidth="1" />;
}

function Topping({ kind }: { kind: number }) {
  switch (kind) {
    case 0: // Salmon nigiri: an orange slab with pale stripes.
      return (
        <g>
          <Rice />
          <path d="M-13 0c0-6 6-8 13-8s13 2 13 8c0 3-6 3-13 3s-13 0-13-3z" fill="#fb8a4c" />
          <path d="M-8 -6.5l-2 8M-2 -7.5l-2 9M4 -7.5l-2 9M10 -6l-2 7" stroke="#ffe3d1" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 1: // Tuna nigiri: a deep red slab, smooth.
      return (
        <g>
          <Rice />
          <path d="M-13 0c0-6 6-8 13-8s13 2 13 8c0 3-6 3-13 3s-13 0-13-3z" fill="#c2183a" />
          <path d="M-8 -4c4-2 10-2 15 0" stroke="#e8526f" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      );
    case 2: // Tamago: a yellow block tied with a band of nori.
      return (
        <g>
          <Rice y={6} />
          <rect x="-12.5" y="-9" width="25" height="12" rx="3" fill="#facc15" stroke="#d29c08" strokeWidth="1" />
          <rect x="-3" y="-9.5" width="6" height="16" rx="1" fill={NORI} />
        </g>
      );
    case 3: // Cucumber maki: a round roll, green in the middle.
      return (
        <g>
          <circle r="12" fill={NORI} />
          <circle r="9" fill={RICE} />
          <circle r="4.2" fill="#22c55e" stroke="#15803d" strokeWidth="1" />
        </g>
      );
    case 4: // Shrimp: a curled pink-striped shrimp with a red tail.
      return (
        <g>
          <Rice />
          <path d="M-12 1c0-6 5-9 11-9h7l-2 9c-6 2-12 2-16 0z" fill="#ffd2c2" stroke="#f0907a" strokeWidth="1" />
          <path d="M-7 -6v7M-2 -7.5v8M3 -7.5v8" stroke="#f26b4f" strokeWidth="2" strokeLinecap="round" />
          <path d="M5 -8l9 -3-2 6 3 5-9-1z" fill="#e0402c" />
        </g>
      );
    case 5: // Ikura: a nori cup heaped with orange pearls.
      return (
        <g>
          <rect x="-12" y="-5" width="24" height="13" rx="5" fill={NORI} />
          {[-7.5, -2.5, 2.5, 7.5, -5, 0, 5].map((x, i) => (
            <g key={i}>
              <circle cx={x} cy={i < 4 ? -5 : -9} r="3.3" fill="#f97316" stroke="#c2410c" strokeWidth="0.8" />
              <circle cx={x - 1} cy={(i < 4 ? -5 : -9) - 1} r="0.9" fill="#fff7ed" />
            </g>
          ))}
        </g>
      );
    case 6: // Onigiri: a rice triangle on a strip of nori.
      return (
        <g>
          <path d="M0 -13c2 0 13 16 13 19s-6 5-13 5-13-2-13-5 11-19 13-19z" fill={RICE} stroke={RICE_EDGE} strokeWidth="1" />
          <rect x="-6" y="1" width="12" height="10" rx="1.5" fill={NORI} />
        </g>
      );
    default: // Inari: a golden-brown tofu pouch, rice peeking out of the top.
      return (
        <g>
          <path d="M-12 -3c0-4 5-6 12-6s12 2 12 6v6c0 5-5 7-12 7s-12-2-12-7z" fill="#c27a2c" stroke="#8a4f16" strokeWidth="1" />
          <ellipse cx="0" cy="-5" rx="9" ry="3.4" fill={RICE} />
          <path d="M-7 3c4 1 10 1 14 0" stroke="#a5611f" strokeWidth="1.3" fill="none" strokeLinecap="round" />
        </g>
      );
  }
}

/** One piece of sushi on its plate, centred on (0, 0), 40 across. */
export function SushiPiece({ kind }: { kind: number }) {
  const plate = SUSHI[kind]?.plate ?? '#94a3b8';
  return (
    <g>
      <circle r="19" fill={plate} />
      <circle r="15.5" fill="#ffffff" opacity="0.92" />
      <circle r="15.5" fill="none" stroke={plate} strokeWidth="1.5" opacity="0.5" />
      <Topping kind={kind} />
    </g>
  );
}

/** A piece on its own, as a picture (the levels list, the how-to). */
export function Sushi({ kind, className, style }: { kind: number; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="-20 -20 40 40" className={cn('inline-block', className)} style={style} aria-hidden>
      <SushiPiece kind={kind} />
    </svg>
  );
}

/** Maki Loop on the games list: a loop of belt with sushi riding it. */
export function MakiIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <rect width="120" height="120" rx="26" fill="#1d3557" />
      <rect x="14" y="34" width="92" height="52" rx="26" fill="none" stroke="#5b6573" strokeWidth="16" />
      <rect x="14" y="34" width="92" height="52" rx="26" fill="none" stroke="#8b95a3" strokeWidth="2" strokeDasharray="4 6" />
      <g transform="translate(36 34) scale(0.6)">
        <SushiPiece kind={0} />
      </g>
      <g transform="translate(84 86) scale(0.6)">
        <SushiPiece kind={3} />
      </g>
      <g transform="translate(106 60) scale(0.6)">
        <SushiPiece kind={2} />
      </g>
      <g transform="translate(60 60) scale(0.7)">
        <SushiPiece kind={5} />
      </g>
    </svg>
  );
}
