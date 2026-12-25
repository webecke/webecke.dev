/**
 * Count the Flock's critters, drawn in code: a goat in six coats, a sheep and a sheepdog,
 * each facing right with its feet at (0, 0) in a 160 × 130 box (`RUNNER_W`, `RUNNER_H`).
 * Their legs are separate groups, so the TV can swing them as they run (`LegRefs`). Also the
 * minigame's icon. Shapes only, thick dark outlines so they read from across a room.
 */
import { cn } from '@webecke/ui';
import type { Ref } from 'react';
import type { RunnerKind } from '../../../../shared/quest/minigames/flock';

const INK = '#2a2230';
const HOOF = '#3b2f2a';

export interface Coat {
  body: string;
  shade: string;
  ear: string;
  patch?: string;
  /** A stripe down the face. */
  blaze?: string;
}

/** Six goat coats (a runner's `coat` picks one). */
export const GOAT_COATS: Coat[] = [
  { body: '#fbf7ef', shade: '#ddd0bc', ear: '#f2c6b4' },
  { body: '#ebc994', shade: '#c99a5e', ear: '#d9a974' },
  { body: '#a66c44', shade: '#7a4b2d', ear: '#8c5735', blaze: '#f4ead8' },
  { body: '#a9adb6', shade: '#7d828e', ear: '#8f949f' },
  { body: '#fbf7ef', shade: '#ddd0bc', ear: '#f2c6b4', patch: '#8a5634' },
  { body: '#4a4146', shade: '#2f282c', ear: '#3a3236', blaze: '#f4ead8' },
];

/** The four legs' groups, for the TV to turn: [back far, front far, back near, front near]. */
export type LegRefs = (Ref<SVGGElement> | undefined)[];

function Leg({ x, y, len, fill, hoof, g, w = 12 }: { x: number; y: number; len: number; fill: string; hoof: string; g?: Ref<SVGGElement>; w?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g ref={g}>
        <rect x={-w / 2} y={-4} width={w} height={len + 4} rx={w / 2} fill={fill} stroke={INK} strokeWidth={3.5} />
        <rect x={-w / 2} y={len - 8} width={w} height={10} rx={3} fill={hoof} stroke={INK} strokeWidth={3} />
      </g>
    </g>
  );
}

function Goat({ coat, legs }: { coat: Coat; legs?: LegRefs }) {
  return (
    <>
      <Leg x={-34} y={-52} len={48} fill={coat.shade} hoof={HOOF} g={legs?.[0]} />
      <Leg x={30} y={-52} len={48} fill={coat.shade} hoof={HOOF} g={legs?.[1]} />
      {/* tail */}
      <path d="M-54 -78q-16 -6 -12 -24q10 8 16 18z" fill={coat.body} stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      {/* neck: an outline stroke, then the coat over it */}
      <path d="M24 -70L50 -94" stroke={INK} strokeWidth={30} strokeLinecap="round" />
      <ellipse cx={-6} cy={-68} rx={56} ry={28} fill={coat.body} stroke={INK} strokeWidth={4} />
      <path d="M24 -70L50 -94" stroke={coat.body} strokeWidth={22} strokeLinecap="round" />
      {coat.patch && (
        <g fill={coat.patch}>
          <ellipse cx={-22} cy={-72} rx={16} ry={11} />
          <ellipse cx={12} cy={-60} rx={11} ry={8} />
        </g>
      )}
      <ellipse cx={-8} cy={-52} rx={40} ry={8} fill={coat.shade} opacity={0.55} />
      {/* horns */}
      <path d="M50 -110q-6 -16 -24 -18" fill="none" stroke={INK} strokeWidth={11} strokeLinecap="round" />
      <path d="M50 -110q-6 -16 -24 -18" fill="none" stroke="#e3d3b1" strokeWidth={6} strokeLinecap="round" />
      {/* head and snout */}
      <ellipse cx={58} cy={-98} rx={19} ry={15} transform="rotate(24 58 -98)" fill={coat.body} stroke={INK} strokeWidth={4} />
      <ellipse cx={72} cy={-89} rx={11} ry={9} fill={coat.body} stroke={INK} strokeWidth={4} />
      <ellipse cx={58} cy={-97} rx={17} ry={13} transform="rotate(24 58 -97)" fill={coat.body} />
      {coat.blaze && <path d="M58 -112q10 8 16 24" fill="none" stroke={coat.blaze} strokeWidth={6} strokeLinecap="round" />}
      {/* ear */}
      <path d="M46 -102q-20 0 -26 12q16 4 28 -6z" fill={coat.ear} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      {/* beard, eye, cheek, nostril */}
      <path d="M68 -82l-3 16l9 -13z" fill={coat.shade} stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <circle cx={63} cy={-103} r={5} fill={INK} />
      <circle cx={64.6} cy={-104.6} r={1.8} fill="#fff" />
      <circle cx={68} cy={-94} r={4.5} fill="#f08a9a" opacity={0.45} />
      <circle cx={79} cy={-90} r={1.8} fill={INK} />
      <Leg x={-40} y={-50} len={46} fill={coat.body} hoof={HOOF} g={legs?.[2]} />
      <Leg x={24} y={-50} len={46} fill={coat.body} hoof={HOOF} g={legs?.[3]} />
    </>
  );
}

const FLEECE: [number, number, number][] = [
  [-42, -66, 18],
  [-26, -84, 20],
  [-2, -88, 21],
  [22, -82, 20],
  [34, -64, 17],
  [-30, -54, 18],
  [-4, -52, 20],
  [20, -54, 18],
];

function Sheep({ legs }: { legs?: LegRefs }) {
  return (
    <>
      <Leg x={-28} y={-52} len={48} fill={INK} hoof={INK} w={9} g={legs?.[0]} />
      <Leg x={24} y={-52} len={48} fill={INK} hoof={INK} w={9} g={legs?.[1]} />
      {/* one outline round the whole fleece: every puff outlined, then every puff filled */}
      {FLEECE.map(([x, y, r], i) => (
        <circle key={`o${i}`} cx={x} cy={y} r={r + 4} fill={INK} />
      ))}
      {FLEECE.map(([x, y, r], i) => (
        <circle key={`f${i}`} cx={x} cy={y} r={r} fill="#f7f4ee" />
      ))}
      <circle cx={-10} cy={-78} r={9} fill="#ffffff" />
      <circle cx={14} cy={-66} r={7} fill="#e7e1d6" />
      {/* the black face */}
      <ellipse cx={34} cy={-96} rx={13} ry={6} transform="rotate(-25 34 -96)" fill={INK} />
      <ellipse cx={54} cy={-88} rx={15} ry={19} transform="rotate(-30 54 -88)" fill={INK} />
      <circle cx={46} cy={-108} r={11} fill={INK} />
      <circle cx={46} cy={-108} r={8} fill="#f7f4ee" />
      <circle cx={57} cy={-94} r={5} fill="#fff" />
      <circle cx={58.5} cy={-94} r={2.6} fill={INK} />
      <Leg x={-36} y={-48} len={44} fill={INK} hoof={INK} w={9} g={legs?.[2]} />
      <Leg x={16} y={-48} len={44} fill={INK} hoof={INK} w={9} g={legs?.[3]} />
    </>
  );
}

function Dog({ legs }: { legs?: LegRefs }) {
  const fur = '#26222a';
  return (
    <>
      <Leg x={-36} y={-50} len={46} fill={fur} hoof="#f4f1ea" g={legs?.[0]} />
      <Leg x={32} y={-50} len={46} fill={fur} hoof="#f4f1ea" g={legs?.[1]} />
      {/* the plume of a tail, white at the tip */}
      <path d="M-58 -70q-24 -4 -18 -34" fill="none" stroke={INK} strokeWidth={17} strokeLinecap="round" />
      <path d="M-58 -70q-24 -4 -18 -34" fill="none" stroke={fur} strokeWidth={11} strokeLinecap="round" />
      <circle cx={-76} cy={-104} r={6} fill="#f4f1ea" stroke={INK} strokeWidth={3} />
      <ellipse cx={-4} cy={-66} rx={60} ry={23} fill={fur} stroke={INK} strokeWidth={4} />
      <ellipse cx={-2} cy={-48} rx={34} ry={7} fill="#f4f1ea" />
      <path d="M30 -66L52 -84" stroke={INK} strokeWidth={30} strokeLinecap="round" />
      <path d="M30 -66L52 -84" stroke={fur} strokeWidth={22} strokeLinecap="round" />
      <ellipse cx={38} cy={-62} rx={13} ry={16} fill="#f4f1ea" />
      {/* head: ears up, a white stripe and muzzle, tongue out */}
      <path d="M42 -100l-4 -22l16 12z" fill={fur} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
      <circle cx={56} cy={-90} r={18} fill={fur} stroke={INK} strokeWidth={4} />
      <path d="M60 -106q2 10 8 18" fill="none" stroke="#f4f1ea" strokeWidth={6} strokeLinecap="round" />
      <ellipse cx={70} cy={-82} rx={13} ry={9} fill="#f4f1ea" stroke={INK} strokeWidth={3.5} />
      <circle cx={81} cy={-85} r={4.5} fill={INK} />
      <path d="M68 -74q2 10 8 6q0 -5 -2 -8z" fill="#f2758a" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />
      <circle cx={57} cy={-96} r={4.5} fill="#fff" />
      <circle cx={58.3} cy={-96.2} r={2.4} fill={INK} />
      <Leg x={-42} y={-48} len={44} fill={fur} hoof="#f4f1ea" g={legs?.[2]} />
      <Leg x={26} y={-48} len={44} fill={fur} hoof="#f4f1ea" g={legs?.[3]} />
    </>
  );
}

/** One critter, facing `dir` (1 right, -1 left), drawn `w` wide (its box is 160 × 130). */
export function Critter({ kind, coat = 0, dir = 1, w, legs, className }: { kind: RunnerKind; coat?: number; dir?: 1 | -1; w: number; legs?: LegRefs; className?: string }) {
  return (
    <svg viewBox="-80 -130 160 136" width={w} height={(w * 136) / 160} className={cn('block overflow-visible', className)} aria-hidden>
      <g transform={dir === 1 ? undefined : 'scale(-1 1)'}>
        {kind === 'goat' ? <Goat coat={GOAT_COATS[coat % GOAT_COATS.length]!} legs={legs} /> : kind === 'sheep' ? <Sheep legs={legs} /> : <Dog legs={legs} />}
      </g>
    </svg>
  );
}

/** Count the Flock on its intro card: two goats bounding over a meadow. */
export function FlockIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#c48dad" />
      <circle cx="400" cy="150" r="70" fill="#ffd29a" />
      <path d="M0 200q128 -50 256 -6t256 -14V512H0z" fill="#93bb50" />
      <path d="M0 330q140 -40 280 -6t232 -14V512H0z" fill="#5f9f43" />
      <ellipse cx="392" cy="262" rx="60" ry="9" fill="#2a2230" opacity="0.18" />
      <ellipse cx="222" cy="462" rx="140" ry="16" fill="#2a2230" opacity="0.2" />
      <g transform="translate(392 252) scale(1.3) rotate(-8)">
        <Goat coat={GOAT_COATS[2]!} />
      </g>
      <g transform="translate(222 452) scale(2.3) rotate(-10)">
        <Goat coat={GOAT_COATS[0]!} />
      </g>
    </svg>
  );
}
