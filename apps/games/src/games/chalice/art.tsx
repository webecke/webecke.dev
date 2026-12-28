/**
 * Chalice's art, all shapes (no pictures, no text): the icon and the six chess pieces. A
 * piece is drawn around (0, 0) in a box 100 across, so the board scales it to its squares.
 */
import { cn } from '@webecke/ui';
import type { Kind, Side } from '../../../shared/chalice/rules';

/** Each side's colors: the body, its outline, and the details drawn on it. */
export const SIDE_COLORS: Record<Side, { body: string; line: string; mark: string }> = {
  1: { body: '#f4c84f', line: '#6b4708', mark: '#8a5d0c' },
  [-1]: { body: '#a3213f', line: '#2e0612', mark: '#f6d3dc' },
};

/** One piece, in a 100-wide box around (0, 0): the six chess pieces, in our own simple shapes. */
export function PieceShape({ kind, side }: { kind: Kind; side: Side }) {
  const { body, line, mark } = SIDE_COLORS[side];
  const stroke = { stroke: line, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  const base = <path d="M-28 38v-8c0-5 4-8 9-8h38c5 0 9 3 9 8v8z" fill={body} {...stroke} />;
  switch (kind) {
    case 'king':
      return (
        <g>
          <path d="M0 -46v18M-9 -38h18" stroke={line} strokeWidth="8" strokeLinecap="round" />
          <path d="M0 -46v18M-9 -38h18" stroke={body} strokeWidth="3" strokeLinecap="round" />
          <path d="M-24 22c-8-14-6-34 10-38 6-2 10 0 14 4 4-4 8-6 14-4 16 4 18 24 10 38z" fill={body} {...stroke} />
          <path d="M-18 10h36" stroke={mark} strokeWidth="5" strokeLinecap="round" />
          {base}
        </g>
      );
    case 'queen':
      return (
        <g>
          <path d="M-24 22l-10-38 18 16 16-28 16 28 18-16-10 38z" fill={body} {...stroke} />
          {[
            [-34, -18],
            [-16, -26],
            [0, -38],
            [16, -26],
            [34, -18],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="6" fill={body} {...stroke} strokeWidth={4} />
          ))}
          <path d="M-20 10h40" stroke={mark} strokeWidth="5" strokeLinecap="round" />
          {base}
        </g>
      );
    case 'rook':
      return (
        <g>
          <path d="M-20 22l3-30h-7v-24h11v8h8v-8h10v8h8v-8h11v24h-7l3 30z" fill={body} {...stroke} />
          <path d="M-16 -8h32" stroke={mark} strokeWidth="5" strokeLinecap="round" />
          {base}
        </g>
      );
    case 'bishop':
      return (
        <g>
          <circle cx="0" cy="-40" r="6" fill={body} {...stroke} strokeWidth={4} />
          <path d="M0 -32c13 10 19 22 19 33 0 10-8 15-19 15s-19-5-19-15c0-11 6-23 19-33z" fill={body} {...stroke} />
          <path d="M5 -18l-10 12" stroke={mark} strokeWidth="5" strokeLinecap="round" />
          <path d="M-14 22l4-6h20l4 6" fill={body} {...stroke} />
          {base}
        </g>
      );
    case 'knight':
      return (
        <g>
          <path d="M-18 22c0-12 8-18 12-26-6 2-14 6-20 4l-6-10c6-14 18-28 32-34l2-8 8 8c12 10 16 30 14 66z" fill={body} {...stroke} />
          <circle cx="-2" cy="-24" r="4" fill={mark} />
          <path d="M14 -18c4 10 4 22 2 34" stroke={mark} strokeWidth="4" strokeLinecap="round" fill="none" />
          {base}
        </g>
      );
    case 'pawn':
      return (
        <g>
          <circle cx="0" cy="-22" r="13" fill={body} {...stroke} />
          <path d="M-10 -6h20l6 28h-32z" fill={body} {...stroke} />
          {base}
        </g>
      );
  }
}

/** A piece on its own, for the pages around the board. */
export function PieceIcon({ kind, side, className }: { kind: Kind; side: Side; className?: string }) {
  return (
    <svg viewBox="-50 -50 100 100" className={cn('inline-block size-6 shrink-0', className)} aria-hidden>
      <PieceShape kind={kind} side={side} />
    </svg>
  );
}

/** Chalice on the games list: a golden goblet over three small boards, one behind another. */
export function ChaliceIcon({ className }: { className?: string }) {
  const board = (x: number, y: number, s: number, o: number) => (
    <g transform={`translate(${x} ${y})`} opacity={o}>
      {[0, 1, 2, 3].flatMap((r) =>
        [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={c * s} y={r * s} width={s} height={s} fill={(r + c) % 2 ? '#5b3270' : '#e9d9f2'} />),
      )}
    </g>
  );
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2b1636" />
      {board(196, 64, 56, 0.35)}
      {board(126, 134, 56, 0.6)}
      {board(56, 204, 56, 1)}
      <g transform="translate(300 300) scale(2.6)">
        <Goblet />
      </g>
    </svg>
  );
}

/** The golden goblet the game is named for, on its icon. */
function Goblet() {
  const { body, line, mark } = SIDE_COLORS[1];
  const stroke = { stroke: line, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  return (
    <g>
      <path d="M-30 -36h60c0 26-12 40-30 42-18-2-30-16-30-42z" fill={body} {...stroke} />
      <path d="M-5 6h10v18H-5z" fill={body} {...stroke} />
      <path d="M-24 34c0-8 10-12 24-12s24 4 24 12z" fill={body} {...stroke} />
      <path d="M-22 -26h44" stroke={mark} strokeWidth="5" strokeLinecap="round" />
      <circle cx="0" cy="-12" r="6" fill={mark} />
    </g>
  );
}
