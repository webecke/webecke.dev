/**
 * Dots and Boxes' drawing: ink on graph paper (Board.tsx puts it together with the taps and
 * panels). Lines sketch themselves in, closed boxes are scribbled in with their owner's mark,
 * and every line has a diamond round it that tiles the board, to take the tap. The colors
 * come from the `--dots-*` vars (styles.css, `data-theme='dots'`).
 */
import { cn } from '@webecke/ui';
import { memo } from 'react';
import type { Grid, Seat } from '../../../shared/dots';

/** Dot to dot, and the paper round the outside. */
export const U = 100;
export const M = 28;

export const INKS = ['var(--dots-ink-0)', 'var(--dots-ink-1)'] as const;
export const HAND = '"Bradley Hand", "Segoe Print", "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive';

/** A number from -1 to 1 that's always the same for the same seeds. */
export const wobble = (a: number, b: number) => {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

/** A line's two dots. */
export function ends(grid: Grid, e: number): [number, number, number, number] {
  const l = grid.lines[e]!;
  const x = l.col * U;
  const y = l.row * U;
  return l.across ? [x, y, x + U, y] : [x, y, x, y + U];
}

/** A line as a pen draws it: not quite straight, not quite dot to dot. */
export function sketch(grid: Grid, e: number): string {
  const [x1, y1, x2, y2] = ends(grid, e);
  const w = (k: number, by: number) => wobble(e + 1, k) * by;
  const p = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const across = grid.lines[e]!.across;
  const mid = (t: number, k: number) => (across ? p(x1 + U * t, y1 + w(k, 5)) : p(x1 + w(k, 5), y1 + U * t));
  return `M${p(x1 + w(1, 2.5), y1 + w(2, 2.5))}C${mid(0.33, 3)} ${mid(0.67, 4)} ${p(x2 + w(5, 2.5), y2 + w(6, 2.5))}`;
}

export function diamond(grid: Grid, e: number): string {
  const [x1, y1, x2, y2] = ends(grid, e);
  const h = U / 2;
  const [cx, cy] = [(x1 + x2) / 2, (y1 + y2) / 2];
  return `${cx - h},${cy} ${cx},${cy - h} ${cx + h},${cy} ${cx},${cy + h}`;
}

/** A line in words: the box it's a side of. */
export function lineName(grid: Grid, e: number): string {
  const l = grid.lines[e]!;
  const far = l.across ? l.row === grid.size : l.col === grid.size;
  const side = l.across ? (far ? 'Bottom' : 'Top') : far ? 'Right' : 'Left';
  return `${side} of the box in row ${l.row + (l.across && far ? 0 : 1)}, column ${l.col + (!l.across && far ? 0 : 1)}`;
}

export const Ink = memo(function Ink({ d, seat, fresh }: { d: string; seat: Seat; fresh: boolean }) {
  return <path d={d} pathLength={1} fill="none" stroke={INKS[seat]} strokeWidth={9} strokeLinecap="round" className={fresh ? 'dots-sketch' : undefined} />;
});

export const Dots = memo(function Dots({ size }: { size: number }) {
  const n = size + 1;
  return (
    <g fill="var(--dots-dot)">
      {Array.from({ length: n * n }, (_, i) => (
        <circle key={i} cx={(i % n) * U + wobble(i, 7)} cy={Math.floor(i / n) * U + wobble(i, 8)} r={9 + wobble(i, 9)} />
      ))}
    </g>
  );
});

/** A scribble back and forth across a box, corner to corner; `back` leans the other way. */
export function scribble(box: number, back: boolean, gap: number): string {
  const a = 8;
  const z = U - 8;
  const pts: string[] = [];
  for (let d = gap * 0.7, i = 0; d < 2 * (z - a); d += gap / 2, i++) {
    const [p, q] = d <= z - a ? [a + d, a] : [z, a + d - (z - a)];
    const [x, y] = i % 2 ? [q, p] : [p, q];
    pts.push(`${((back ? U - x : x) + wobble(box + 1, i) * 2).toFixed(1)} ${(y + wobble(box + 1, i + 50) * 2).toFixed(1)}`);
  }
  return `M${pts.join('L')}`;
}

/** One player's boxes are hatched one way, the other's both ways, and both have the owner's mark. */
export const Box = memo(function Box({ box, size, seat, mark, fresh, faded, won }: { box: number; size: number; seat: Seat; mark: string; fresh: boolean; faded: boolean; won: boolean }) {
  const col = box % size;
  const row = Math.floor(box / size);
  const pen = { pathLength: 1, fill: 'none', stroke: INKS[seat], strokeLinecap: 'round', strokeLinejoin: 'round', className: fresh ? 'dots-scribble' : undefined } as const;
  return (
    <g transform={`translate(${col * U} ${row * U})`} opacity={faded ? 0.3 : 1} style={{ transition: 'opacity 500ms' }}>
      <rect width={U} height={U} fill={INKS[seat]} opacity={0.1} />
      <g opacity={0.5}>
        <path d={scribble(box, false, seat ? 34 : 24)} strokeWidth={3.5} {...pen} />
        {seat === 1 && <path d={scribble(box, true, 34)} strokeWidth={3.5} {...pen} />}
      </g>
      <g className={cn(fresh && 'dots-mark', won && 'dots-won')} style={won ? { animationDelay: `${(row + col) * 70}ms` } : undefined}>
        <Mark seat={seat} mark={mark} tilt={wobble(box, 3) * 9} />
      </g>
    </g>
  );
});

/** A player's mark, written in the middle of a box: their letter, ringed or boxed. */
export function Mark({ seat, mark, tilt = 0 }: { seat: Seat; mark: string; tilt?: number }) {
  return (
    <g transform={`rotate(${tilt.toFixed(1)} 50 50)`}>
      {seat === 0 ? <circle cx={50} cy={50} r={24} fill="var(--dots-paper)" stroke={INKS[0]} strokeWidth={4} /> : <rect x={28} y={28} width={44} height={44} rx={5} fill="var(--dots-paper)" stroke={INKS[1]} strokeWidth={4} />}
      <text x={50} y={51} textAnchor="middle" dominantBaseline="central" fontSize={36} fontWeight={700} fontFamily={HAND} fill={INKS[seat]}>
        {mark}
      </text>
    </g>
  );
}
