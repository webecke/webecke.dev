/**
 * Maki Loop's sushi: eight kinds, each its own shape on its own color of plate, so no
 * two tell apart by color alone. Drawn in SVG units around (0, 0), 40 across, with flat
 * layers for shading (no gradients, so a piece needs nothing from the SVG it's drawn in).
 */
import { cn } from '@webecke/ui';
import type { CSSProperties } from 'react';

export const SUSHI = [
  { name: 'salmon nigiri', plate: '#2563eb' },
  { name: 'tuna nigiri', plate: '#d4a017' },
  { name: 'tamago', plate: '#dc2626' },
  { name: 'cucumber maki', plate: '#e5e7eb' },
  { name: 'shrimp', plate: '#16a34a' },
  { name: 'ikura', plate: '#db2777' },
  { name: 'onigiri', plate: '#7c3aed' },
  { name: 'inari', plate: '#0d9488' },
] as const;

const RICE = '#fffdf6';
const RICE_SHADE = '#e9e0c9';
const NORI = '#1c2620';
const NORI_SHEEN = '#3b4a40';

/** A bed of rice, with a shaded underside and a few grains. */
function Rice({ y = 5 }: { y?: number }) {
  return (
    <g>
      <ellipse cx="0" cy={y + 1.2} rx="14" ry="7.6" fill={RICE_SHADE} />
      <ellipse cx="0" cy={y} rx="13.6" ry="7" fill={RICE} />
      {[
        [-8, 2.5],
        [-3, 4.5],
        [3, 3.5],
        [8.5, 2],
        [-5.5, 0.5],
        [6, 5],
      ].map(([x, dy], i) => (
        <ellipse key={i} cx={x} cy={y + dy! - 1} rx="1.5" ry="0.8" fill={RICE_SHADE} transform={`rotate(${i * 37} ${x} ${y + dy! - 1})`} />
      ))}
    </g>
  );
}

/** A nigiri slab of fish: its color, a darker underside and a glossy top. */
function Slab({ color, under, gloss }: { color: string; under: string; gloss: string }) {
  return (
    <g>
      <path d="M-14.5 1.5c0-7 7-10 14.5-10s14.5 3 14.5 10c0 3.5-7 4-14.5 4s-14.5-.5-14.5-4z" fill={under} />
      <path d="M-14.5 0c0-7 7-9.5 14.5-9.5s14.5 2.5 14.5 9.5c0 3-7 3.5-14.5 3.5s-14.5-.5-14.5-3.5z" fill={color} />
      <path d="M-9 -6.5c5-2 13-2 17 0.5" stroke={gloss} strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.8" />
    </g>
  );
}

function Topping({ kind }: { kind: number }) {
  switch (kind) {
    case 0: // Salmon nigiri: orange, with pale fat stripes.
      return (
        <g>
          <Rice />
          <Slab color="#fb8a4c" under="#e0662c" gloss="#ffd0b0" />
          <path d="M-9 -7.5l-2.5 10M-2.5 -8.8l-2.4 11.5M4 -8.8l-2.4 11.5M10.5 -7l-2.3 9" stroke="#ffe8d8" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      );
    case 1: // Tuna nigiri: deep red, smooth and glossy.
      return (
        <g>
          <Rice />
          <Slab color="#c8193c" under="#951029" gloss="#ff8aa0" />
        </g>
      );
    case 2: // Tamago: a golden block, lighter on top, tied with nori.
      return (
        <g>
          <Rice y={7} />
          <rect x="-13.5" y="-10" width="27" height="14" rx="3" fill="#e9b308" />
          <rect x="-13.5" y="-10" width="27" height="7" rx="3" fill="#fde047" />
          <path d="M-10 -7.5h20" stroke="#fef9c3" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
          <rect x="-3.6" y="-10.6" width="7.2" height="18.5" rx="1.2" fill={NORI} />
          <path d="M-1.6 -9.5v16" stroke={NORI_SHEEN} strokeWidth="1.2" />
        </g>
      );
    case 3: // Cucumber maki: a round roll, nori outside, cucumber in the middle.
      return (
        <g>
          <circle cy="1" r="13.5" fill="#0f1713" />
          <circle r="13.5" fill={NORI} />
          <path d="M-9 -9a13 13 0 0 1 11 -4" stroke={NORI_SHEEN} strokeWidth="1.6" fill="none" strokeLinecap="round" />
          <circle r="10.2" fill={RICE} />
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const a = (i * Math.PI) / 4;
            return <ellipse key={i} cx={Math.cos(a) * 7.6} cy={Math.sin(a) * 7.6} rx="1.4" ry="0.8" fill={RICE_SHADE} transform={`rotate(${i * 45 + 90} ${Math.cos(a) * 7.6} ${Math.sin(a) * 7.6})`} />;
          })}
          <circle r="5" fill="#15803d" />
          <circle r="3.6" fill="#4ade80" />
          <circle cx="-0.8" cy="0.6" r="0.7" fill="#dcfce7" />
          <circle cx="1.2" cy="-0.6" r="0.7" fill="#dcfce7" />
        </g>
      );
    case 4: // Shrimp nigiri: pink and orange stripes, a red tail.
      return (
        <g>
          <Rice />
          <path d="M-14 2c0-7 6-10.5 12.5-10.5h8l-2 10.5c-6.5 2.5-13.5 2.5-18.5 0z" fill="#f59a83" />
          <path d="M-14 0.5c0-7 6-10 12.5-10h8l-2 9.5c-6.5 2.5-13.5 2.5-18.5.5z" fill="#ffe1d6" />
          <path d="M-9 -7.5v8.5M-3.5 -9v9.5M2 -9v9.5" stroke="#f4683f" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M5.5 -9.5l9.5 -3.5-2 6.5 3.3 5.5-10.5-1z" fill="#d93a22" />
          <path d="M8 -9l5 -2" stroke="#ff8a6e" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      );
    case 5: // Ikura: a nori cup heaped with glossy orange pearls.
      return (
        <g>
          <rect x="-13" y="-5" width="26" height="15" rx="5.5" fill="#0f1713" />
          <rect x="-13" y="-5" width="26" height="13.5" rx="5.5" fill={NORI} />
          <path d="M-10 6h8" stroke={NORI_SHEEN} strokeWidth="1.4" strokeLinecap="round" />
          {(
            [
              [-8, -4.5],
              [-2.7, -4.5],
              [2.7, -4.5],
              [8, -4.5],
              [-5.4, -9],
              [0, -9],
              [5.4, -9],
              [-2.7, -13],
              [2.7, -13],
            ] as const
          ).map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="3.4" fill="#ea580c" />
              <circle cx={x} cy={y - 0.3} r="2.7" fill="#fb923c" />
              <circle cx={x - 1} cy={y - 1.2} r="1" fill="#fff7ed" />
            </g>
          ))}
        </g>
      );
    case 6: // Onigiri: a rice triangle on a strip of nori.
      return (
        <g>
          <path d="M0 -13.5c2.4 0 14 17 14 20.5s-6.5 5.5-14 5.5-14-2-14-5.5 11.6-20.5 14-20.5z" fill={RICE_SHADE} transform="translate(0 1.2)" />
          <path d="M0 -13.5c2.4 0 14 17 14 20.5s-6.5 5.5-14 5.5-14-2-14-5.5 11.6-20.5 14-20.5z" fill={RICE} />
          <path d="M-3 -9c-2 3-4 6-5.5 9" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
          {[
            [3, -5],
            [-4, 2],
            [6, 3],
          ].map(([x, y], i) => (
            <ellipse key={i} cx={x} cy={y} rx="1.4" ry="0.8" fill={RICE_SHADE} transform={`rotate(${i * 50} ${x} ${y})`} />
          ))}
          <rect x="-6.5" y="1" width="13" height="11.5" rx="1.6" fill={NORI} />
          <path d="M-4 3v8" stroke={NORI_SHEEN} strokeWidth="1.2" strokeLinecap="round" />
        </g>
      );
    default: // Inari: a golden-brown tofu pouch, rice peeking out of the top.
      return (
        <g>
          <path d="M-13.5 -2c0-4.5 6-7 13.5-7s13.5 2.5 13.5 7v6.5c0 5.5-6 8-13.5 8s-13.5-2.5-13.5-8z" fill="#8f4d14" transform="translate(0 1.2)" />
          <path d="M-13.5 -2c0-4.5 6-7 13.5-7s13.5 2.5 13.5 7v6.5c0 5.5-6 8-13.5 8s-13.5-2.5-13.5-8z" fill="#c9822f" />
          <path d="M-10 1c2 5 5 7 10 7.5M3 8c4-1 7-3 8-6" stroke="#a5611f" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          <path d="M-9 4c1 2 2 3 3 3.5" stroke="#e6a95b" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          <ellipse cx="0" cy="-4.5" rx="10.5" ry="4" fill={RICE_SHADE} />
          <ellipse cx="0" cy="-5" rx="10" ry="3.5" fill={RICE} />
          <ellipse cx="-3" cy="-5.5" rx="1.4" ry="0.7" fill={RICE_SHADE} />
          <ellipse cx="4" cy="-4.5" rx="1.4" ry="0.7" fill={RICE_SHADE} />
        </g>
      );
  }
}

/**
 * One piece of sushi on its plate, centred on (0, 0), 40 across. `shadow` draws the
 * plate's shadow under it (off for a piece inside a box, which sits flat).
 */
export function SushiPiece({ kind, shadow = true }: { kind: number; shadow?: boolean }) {
  const plate = SUSHI[kind]?.plate ?? '#94a3b8';
  return (
    <g>
      {shadow && <ellipse cy="2.6" rx="19" ry="18" fill="#000000" opacity="0.28" />}
      {/* The rim: the plate's color, a little darker toward the bottom right. */}
      <circle r="19" fill="#000000" opacity="0.25" />
      <circle cx="-0.6" cy="-0.9" r="18.4" fill={plate} />
      <path d="M-14 -11a17 17 0 0 1 17 -6.6" stroke="#ffffff" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.5" />
      {/* The well: off-white, ringed. */}
      <circle r="15" fill="#f6f3ec" />
      <circle r="15" fill="none" stroke="#000000" strokeWidth="1" opacity="0.14" />
      <circle r="11.5" fill="none" stroke="#000000" strokeWidth="0.8" opacity="0.06" />
      <g transform="scale(1.08)">
        <Topping kind={kind} />
      </g>
    </g>
  );
}

/** A piece on its own, as a picture (the levels list, the how-to). */
export function Sushi({ kind, className, style }: { kind: number; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="-21 -21 42 42" className={cn('inline-block', className)} style={style} aria-hidden>
      <SushiPiece kind={kind} />
    </svg>
  );
}

/** Maki Loop on the games list: a loop of belt on an indigo noren, sushi riding it. */
export function MakiIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <rect width="120" height="120" rx="26" fill="#1d3557" />
      <path d="M0 26h120" stroke="#16294a" strokeWidth="52" />
      <path d="M40 0v52M80 0v52" stroke="#11213c" strokeWidth="2.5" />
      <rect x="10" y="64" width="100" height="44" rx="10" fill="#d9b88a" />
      <rect x="18" y="42" width="84" height="48" rx="24" fill="none" stroke="#c7ccd3" strokeWidth="18" />
      <rect x="18" y="42" width="84" height="48" rx="24" fill="none" stroke="#3a3f47" strokeWidth="13" />
      <rect x="18" y="42" width="84" height="48" rx="24" fill="none" stroke="#4b515b" strokeWidth="13" strokeDasharray="1.5 6" />
      <g transform="translate(40 42) scale(0.58)">
        <SushiPiece kind={0} />
      </g>
      <g transform="translate(80 42) scale(0.58)">
        <SushiPiece kind={5} />
      </g>
      <g transform="translate(60 90) scale(0.58)">
        <SushiPiece kind={3} />
      </g>
      <g transform="translate(102 66) scale(0.58)">
        <SushiPiece kind={2} />
      </g>
    </svg>
  );
}
