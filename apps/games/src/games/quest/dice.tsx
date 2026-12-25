/**
 * Webecke Quest's dice, one for each `DieKind`: the plain die (ivory, 1 to 6), the double
 * (two violet dice), the steady die (teal, 1 to 3) and the gamble die (crimson, 0 or 10:
 * a blank face with a gold ring, or a ten-pointed gold star). Shapes only.
 *
 * A die is drawn in a 3/4 view: its front face square on, the top and right faces slanted
 * back. Each face is drawn flat in a 56 by 56 grid and slanted into place.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@webecke/ui';
import type { DieKind } from '../../../shared/quest/items';
import { DIE_FACES } from './props';

interface DieLook {
  face: string;
  faceEdge: string;
  top: string;
  side: string;
  edge: string;
  pip: string;
  pipLight: string;
}

/** Each kind's colors. The power-up badges use the same ones. */
export const DIE_LOOKS: Record<DieKind, DieLook> = {
  plain: { face: '#fffdf7', faceEdge: '#ece4d4', top: '#ffffff', side: '#d9cfbd', edge: '#8a7c66', pip: '#1e2433', pipLight: '#4a5368' },
  double: { face: '#9a7bff', faceEdge: '#7650f0', top: '#b9a2ff', side: '#5e3bd6', edge: '#3b1f9e', pip: '#ffffff', pipLight: '#e4dcff' },
  steady: { face: '#2cc2a0', faceEdge: '#1ea084', top: '#62dcc0', side: '#178a71', edge: '#0d5e4d', pip: '#ffffff', pipLight: '#d6fff4' },
  gamble: { face: '#d42b58', faceEdge: '#a8173f', top: '#ec5a80', side: '#8e1236', edge: '#5c0820', pip: '#ffd24a', pipLight: '#fff1b8' },
};

export { DIE_FACES };

const PIP_AT: Record<string, readonly [number, number]> = {
  tl: [15, 15],
  tr: [41, 15],
  ml: [15, 28],
  mr: [41, 28],
  c: [28, 28],
  bl: [15, 41],
  br: [41, 41],
};
const PIPS: Record<number, string[]> = {
  1: ['c'],
  2: ['tr', 'bl'],
  3: ['tr', 'c', 'bl'],
  4: ['tl', 'tr', 'bl', 'br'],
  5: ['tl', 'tr', 'c', 'bl', 'br'],
  6: ['tl', 'tr', 'ml', 'mr', 'bl', 'br'],
};

/** The two faces you also see, on top and to the right, for the face in front. */
function neighbors(kind: DieKind, face: number): [number, number] {
  if (kind === 'gamble') return face === 0 ? [10, 0] : [0, 10];
  if (kind === 'steady') return [(face % 3) + 1, ((face + 1) % 3) + 1];
  const table: Record<number, [number, number]> = { 1: [2, 3], 2: [1, 3], 3: [1, 2], 4: [1, 5], 5: [1, 4], 6: [2, 4] };
  return table[face] ?? [2, 3];
}

/** A ten-pointed star, for the gamble die's 10. */
function starPath(cx: number, cy: number, outer: number, inner: number, points = 10) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (Math.PI * i) / points - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  }
  return `${d}Z`;
}

/** One face, flat in its 56 grid: the rounded square and what's on it. */
function Face({ id, kind, value, fill }: { id: string; kind: DieKind; value: number; fill: string }) {
  const look = DIE_LOOKS[kind];
  return (
    <g>
      <rect x={1.5} y={1.5} width={53} height={53} rx={11} fill={fill} />
      {kind === 'gamble' && value === 0 ? (
        <g>
          <circle cx={28} cy={28} r={12.5} fill="none" stroke={look.edge} strokeOpacity={0.45} strokeWidth={5} transform="translate(0.8 1)" />
          <circle cx={28} cy={28} r={12.5} fill="none" stroke={`url(#${id}-gold)`} strokeWidth={4.6} />
        </g>
      ) : kind === 'gamble' ? (
        <g>
          <path d={starPath(28.8, 29, 21, 10)} fill={look.edge} opacity={0.45} />
          <path d={starPath(28, 28, 21, 10)} fill={`url(#${id}-gold)`} />
          <circle cx={28} cy={28} r={4} fill="#fff8d8" />
        </g>
      ) : (
        (PIPS[value] ?? []).map((k) => {
          const [x, y] = PIP_AT[k]!;
          return <circle key={k} cx={x} cy={y} r={k === 'c' && value === 1 ? 7 : 5.4} fill={`url(#${id}-pip)`} />;
        })
      )}
    </g>
  );
}

const TOP_M = 'matrix(1 0 -0.39286 0.39286 32 12)';
const SIDE_M = 'matrix(0.39286 -0.39286 0 1 66 34)';

/** One die, in a 100 by 100 frame (about 10 to 88 each way, no shadow). */
export function OneDie({ kind, face }: { kind: DieKind; face: number }) {
  const id = useId();
  const look = DIE_LOOKS[kind];
  const [top, side] = neighbors(kind, face);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={look.face} />
          <stop offset="1" stopColor={look.faceEdge} />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={look.side} />
          <stop offset="1" stopColor={look.edge} stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id={`${id}-pip`} cx="0.62" cy="0.68" r="0.7">
          <stop offset="0" stopColor={look.pipLight} />
          <stop offset="0.55" stopColor={look.pip} />
        </radialGradient>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff2a8" />
          <stop offset="0.5" stopColor="#ffcf3d" />
          <stop offset="1" stopColor="#f29a12" />
        </linearGradient>
      </defs>
      {/* The body, its edges rounded. */}
      <polygon points="10,34 32,12 88,12 88,68 66,90 10,90" fill={look.side} stroke={look.edge} strokeWidth={5} strokeLinejoin="round" />
      <polygon points="10,34 32,12 88,12 88,68 66,90 10,90" fill={look.side} />
      <g transform={TOP_M}>
        <Face id={id} kind={kind} value={top} fill={look.top} />
      </g>
      <g transform={SIDE_M}>
        <Face id={id} kind={kind} value={side} fill={`url(#${id}-side)`} />
      </g>
      <g transform="translate(10 34)">
        <Face id={id} kind={kind} value={face} fill={`url(#${id}-front)`} />
        {/* A soft shine on the front face's top left. */}
        <path d="M6 22V14a8 8 0 0 1 8-8h14" stroke="#fff" strokeOpacity={kind === 'plain' ? 0.9 : 0.45} strokeWidth={3} fill="none" strokeLinecap="round" />
      </g>
    </g>
  );
}

function Shadow({ cx, rx }: { cx: number; rx: number }) {
  return <ellipse cx={cx} cy={95} rx={rx} ry={4.5} fill="#000" opacity={0.22} />;
}

/** What a die is showing: one number, or two for the double die. */
export type DieFace = number | readonly [number, number];

function label(kind: DieKind, face: DieFace) {
  if (Array.isArray(face)) return `Dice showing ${face[0]} and ${face[1]}`;
  return `${kind === 'plain' ? 'Die' : `${kind[0]!.toUpperCase()}${kind.slice(1)} die`} showing ${face as number}`;
}

/**
 * A die for each kind, showing `face`. The double die draws two dice: give it `[a, b]`
 * (one number shows on both). `rolling` tumbles it in place (people who reduce motion see
 * it still). The double die is wider than tall (176 by 100); the others are square.
 */
export function Die({ kind, face, rolling, className }: { kind: DieKind; face: DieFace; rolling?: boolean; className?: string }) {
  if (kind === 'double') {
    const [a, b] = Array.isArray(face) ? face : [face as number, face as number];
    return (
      <svg viewBox="0 0 176 100" className={cn('block overflow-visible', className)} role="img" aria-label={label(kind, [a, b])}>
        <Shadow cx={52} rx={36} />
        <Shadow cx={126} rx={36} />
        <g className={cn('quest-die', rolling && 'quest-die-rolling')}>
          <g transform="rotate(-7 50 52)">
            <OneDie kind="double" face={a} />
          </g>
        </g>
        <g className={cn('quest-die', rolling && 'quest-die-rolling quest-die-late')}>
          <g transform="translate(76 2) rotate(6 50 52)">
            <OneDie kind="double" face={b} />
          </g>
        </g>
      </svg>
    );
  }
  const n = Array.isArray(face) ? face[0] : (face as number);
  return (
    <svg viewBox="0 0 100 100" className={cn('block overflow-visible', className)} role="img" aria-label={label(kind, n)}>
      <Shadow cx={50} rx={38} />
      <g className={cn('quest-die', rolling && 'quest-die-rolling')}>
        <OneDie kind={kind} face={n} />
      </g>
    </svg>
  );
}

/** How long a roll tumbles before it settles, and how long the landing takes. */
export const ROLL_MS = 1000;
export const LAND_MS = 380;

function reduceMotion() {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function randomFace(kind: DieKind, not?: number): number {
  const faces = DIE_FACES[kind];
  let f = faces[Math.floor(Math.random() * faces.length)]!;
  if (f === not && faces.length > 1) f = faces[(faces.indexOf(f) + 1) % faces.length]!;
  return f;
}

/**
 * A roll: the die tumbles through faces for about a second, then lands on `result` (two
 * numbers for the double die) and calls `onDone`. People who reduce motion see the result
 * at once; `onDone` still comes after the same time, so the game's pace is the same.
 */
export function DieRoll({ kind, result, onDone, className }: { kind: DieKind; result: DieFace; onDone?: () => void; className?: string }) {
  const [still] = useState(reduceMotion);
  const [shown, setShown] = useState<DieFace | null>(null);
  const [phase, setPhase] = useState<'rolling' | 'landed'>(still ? 'landed' : 'rolling');
  const done = useRef(onDone);
  done.current = onDone;
  const key = Array.isArray(result) ? result.join(',') : String(result);
  useEffect(() => {
    let spin: ReturnType<typeof setInterval> | undefined;
    if (!still) {
      setPhase('rolling');
      let last: number | undefined;
      const tick = () => {
        last = randomFace(kind, last);
        setShown(kind === 'double' ? [last, randomFace(kind)] : last);
      };
      tick();
      spin = setInterval(tick, 85);
    }
    const land = setTimeout(() => {
      clearInterval(spin);
      setShown(null);
      setPhase('landed');
    }, still ? 0 : ROLL_MS);
    const end = setTimeout(() => done.current?.(), ROLL_MS + LAND_MS);
    return () => {
      clearInterval(spin);
      clearTimeout(land);
      clearTimeout(end);
    };
  }, [kind, key, still]);
  const face = phase === 'rolling' && shown !== null ? shown : result;
  return (
    <div className={cn('inline-block', phase === 'landed' && !still && 'quest-die-land', className)}>
      <Die kind={kind} face={face} rolling={phase === 'rolling'} className="h-full w-full" />
    </div>
  );
}
