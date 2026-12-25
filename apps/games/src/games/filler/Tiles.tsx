/**
 * Filler's tiles (Board.tsx puts them together with the color buttons and panels): glossy
 * candies while they're free, each player's land as one pool of paint with an outline and a
 * numbered home corner. Each move spreads out from its player's corner in a wave.
 */
import { cn } from '@webecke/ui';
import { memo, useId, useMemo } from 'react';
import { corner, neighbors, type Board, type LogEntry } from '../../../shared/filler';
import { CANDY, Symbol } from './candy';

/** How long the wave takes to reach the farthest tile, and how long one tile takes to fill. */
const WAVE_MS = 550;
const FILL_MS = 320;

/** One tile's side, and the tray's edge round the board. */
export const T = 100;
export const EDGE = 16;

/** How many steps each tile of a seat's land is from its corner. */
export function steps(b: Board, seat: number): number[] {
  const near = neighbors(b);
  const d = b.owner.map(() => -1);
  const queue = [corner(b, seat)];
  d[queue[0]!] = 0;
  for (const from of queue)
    for (const n of near[from]!)
      if (b.owner[n] === seat && d[n] === -1) {
        d[n] = d[from]! + 1;
        queue.push(n);
      }
  return d;
}

/** A seat's land, as one square per tile. */
export const land = (b: Board, seat: number) => b.owner.map((o, i) => (o === seat ? `M${(i % b.cols) * T} ${Math.floor(i / b.cols) * T}h${T}v${T}h${-T}Z` : '')).join('');

/** The line round a seat's land, as separate straight edges run together. */
export function outline(b: Board, seat: number): string {
  let d = '';
  b.owner.forEach((o, i) => {
    if (o !== seat) return;
    const x = i % b.cols;
    const y = Math.floor(i / b.cols);
    const mine = (dx: number, dy: number) => x + dx >= 0 && x + dx < b.cols && y + dy >= 0 && y + dy < b.rows && b.owner[(y + dy) * b.cols + x + dx] === seat;
    const [l, t, r, u] = [x * T, y * T, (x + 1) * T, (y + 1) * T];
    if (!mine(0, -1)) d += `M${l} ${t}H${r}`;
    if (!mine(0, 1)) d += `M${l} ${u}H${r}`;
    if (!mine(-1, 0)) d += `M${l} ${t}V${u}`;
    if (!mine(1, 0)) d += `M${r} ${t}V${u}`;
  });
  return d;
}

export function Tiles({
  board,
  flip,
  before,
  move,
  last,
  lastTook,
  preview,
  winners,
  active,
  onTile,
  label,
}: {
  board: Board;
  /** Turn the board half round, so the second player's corner is bottom left. */
  flip: boolean;
  /** The board before the move now spreading, or null when nothing is. */
  before: Board | null;
  move: number;
  last: LogEntry | null;
  lastTook: Set<number> | null;
  preview: Set<number> | null;
  winners: number[] | null;
  active: boolean;
  onTile: (i: number) => void;
  label: string;
}) {
  const id = useId();
  const w = board.cols * T;
  const h = board.rows * T;
  const wave = useMemo(() => (last ? steps(board, last.seat) : null), [board, last]);
  const far = wave ? Math.max(1, ...wave) : 1;
  const pace = Math.min(70, WAVE_MS / far);
  // What's drawn on each tile turns back, to stay the right way up.
  const upright = flip ? ` rotate(180 ${T / 2} ${T / 2})` : '';
  return (
    <svg viewBox={`${-EDGE} ${-EDGE} ${w + EDGE * 2} ${h + EDGE * 2}`} className="filler-tray block w-full select-none" role="img" aria-label={label}>
      <rect x={-EDGE} y={-EDGE} width={w + EDGE * 2} height={h + EDGE * 2} rx={36} className="filler-well" />
      <g transform={flip ? `rotate(180 ${w / 2} ${h / 2})` : undefined}>
        {board.cells.map((color, i) => {
          const owner = board.owner[i]!;
          const waving = before && last && owner === last.seat;
          return (
            <g
              key={i}
              transform={`translate(${(i % board.cols) * T} ${Math.floor(i / board.cols) * T})${upright}`}
              onClick={active ? () => onTile(i) : undefined}
              className={cn('filler-cell', active && owner === -1 && 'cursor-pointer', winners && !winners.includes(owner) && 'filler-lost', preview && owner === -1 && !preview.has(i) && 'filler-dim')}
            >
              {waving && <Tile color={before.cells[i]!} owned={before.owner[i] !== -1} under />}
              <g key={waving ? `w${move}` : 'still'} className={waving ? 'filler-fill' : undefined} style={waving ? { animationDelay: `${Math.round(wave![i]! * pace)}ms`, animationDuration: `${FILL_MS}ms` } : undefined}>
                <Tile color={color} owned={owner !== -1} mark={!winners && !!lastTook?.has(i)} />
              </g>
              {preview?.has(i) && <rect className="filler-preview" x={6} y={6} width={T - 12} height={T - 12} rx={20} />}
            </g>
          );
        })}
        {[0, 1].map((seat) => {
          const waving = !!before && last?.seat === seat;
          const d = outline(board, seat);
          return (
            <g key={`${seat}-${waving ? move : 'still'}`} className={cn('pointer-events-none', waving && 'filler-line', winners && !winners.includes(seat) && 'filler-lost')} fill="none" strokeLinecap="round" strokeLinejoin="round">
              {/* Clipped to the land itself, so where two lands meet both lines show side by side. */}
              <clipPath id={`${id}-${seat}`}>
                <path d={land(board, seat)} />
              </clipPath>
              <g clipPath={`url(#${id}-${seat})`}>
                <path d={d} stroke="#150b2b" strokeWidth={31} />
                <path d={d} stroke={winners?.includes(seat) ? '#ffd84d' : '#ffffff'} strokeWidth={22} strokeDasharray={seat ? '24 26' : undefined} strokeLinecap="butt" className={winners?.includes(seat) ? 'filler-won' : undefined} />
                <path d={d} stroke="#150b2b" strokeWidth={6} />
              </g>
            </g>
          );
        })}
        {[0, 1].map((seat) => {
          const c = corner(board, seat);
          return (
            <g key={seat} transform={`translate(${((c % board.cols) + 0.5) * T} ${(Math.floor(c / board.cols) + 0.5) * T})${flip ? ' rotate(180)' : ''}`} className="pointer-events-none">
              <circle r={31} fill="#ffffff" stroke="#150b2b" strokeWidth={5} strokeDasharray={seat ? '9 7' : undefined} />
              {winners?.includes(seat) ? (
                <path d="M-19 13H19L22-12 10-2 0-17-10-2-22-12Z" fill="#e59a00" stroke="#6b4300" strokeWidth={3} strokeLinejoin="round" />
              ) : (
                <text y={13} textAnchor="middle" fontSize={38} fontWeight={800} fill="#150b2b" className="font-heading">
                  {seat + 1}
                </text>
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}

/** A tile: a rounded candy while it's free, a full square of paint once someone owns it. */
export const Tile = memo(function Tile({ color, owned, mark, under }: { color: number; owned: boolean; mark?: boolean; under?: boolean }) {
  const { paint } = CANDY[color]!;
  if (owned)
    return (
      <>
        {/* Tiles run into each other; one being painted over stays just inside, so it doesn't show through the seams. */}
        <rect x={under ? 2 : -0.7} y={under ? 2 : -0.7} width={under ? T - 4 : T + 1.4} height={under ? T - 4 : T + 1.4} fill={paint} />
        <ellipse cx={34} cy={24} rx={22} ry={9} fill="#fff" opacity={0.22} transform="rotate(-18 34 24)" />
        <Symbol color={color} x={50} y={54} size={34} opacity={mark ? 1 : 0.5} />
        {mark && <circle cx={50} cy={53} r={33} fill="none" stroke={CANDY[color]!.ink} strokeWidth={5} opacity={0.85} />}
      </>
    );
  return (
    <>
      <rect x={5} y={8} width={90} height={88} rx={22} fill="#000" opacity={0.3} />
      <rect x={5} y={4} width={90} height={88} rx={22} fill={paint} />
      <path d="M12 30A18 18 0 0 1 30 10H70A18 18 0 0 1 88 30Q50 18 12 30Z" fill="#fff" opacity={0.38} />
      <Symbol color={color} x={50} y={53} size={38} />
    </>
  );
});
