/**
 * Chalice's art, all shapes (no pictures, no text): the icon and the five pieces. A piece
 * is drawn around (0, 0) in a box 100 across, so the board scales it to its squares.
 */
import { cn } from '@webecke/ui';
import type { Kind, Side } from '../../../shared/chalice/rules';

/** Each side's colors: the body, its outline, and the details drawn on it. */
export const SIDE_COLORS: Record<Side, { body: string; line: string; mark: string }> = {
  1: { body: '#f4c84f', line: '#6b4708', mark: '#8a5d0c' },
  [-1]: { body: '#a3213f', line: '#2e0612', mark: '#f6d3dc' },
};

/** One piece, in a 100-wide box around (0, 0). */
export function PieceShape({ kind, side }: { kind: Kind; side: Side }) {
  const { body, line, mark } = SIDE_COLORS[side];
  const stroke = { stroke: line, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
  switch (kind) {
    case 'chalice':
      return (
        <g>
          <path d="M-30 -36h60c0 26-12 40-30 42-18-2-30-16-30-42z" fill={body} {...stroke} />
          <path d="M-5 6h10v18H-5z" fill={body} {...stroke} />
          <path d="M-24 34c0-8 10-12 24-12s24 4 24 12z" fill={body} {...stroke} />
          <path d="M-22 -26h44" stroke={mark} strokeWidth="5" strokeLinecap="round" />
          <circle cx="0" cy="-12" r="6" fill={mark} />
        </g>
      );
    case 'tower':
      return (
        <g>
          <path d="M-26 34v-8l6-4v-34h-8v-22h12v8h9v-8h14v8h9v-8h12v22h-8v34l6 4v8z" fill={body} {...stroke} />
          <path d="M-20 -12h40" stroke={mark} strokeWidth="5" strokeLinecap="round" />
          <path d="M-4 22v-14a4 4 0 0 1 8 0v14" fill={mark} />
        </g>
      );
    case 'seer':
      return (
        <g>
          <path d="M-38 0c14-22 62-22 76 0-14 22-62 22-76 0z" fill={body} {...stroke} />
          <circle cx="0" cy="0" r="12" fill={mark} />
          <circle cx="4" cy="-4" r="4" fill={body} />
          <path d="M-26 -30l10 10M26 -30l-10 10M-26 30l10-10M26 30l-10-10" stroke={line} strokeWidth="5" strokeLinecap="round" />
        </g>
      );
    case 'leaper':
      return (
        <g>
          <path d="M-34 30c0-34 22-58 52-58" fill="none" stroke={line} strokeWidth="18" strokeLinecap="round" />
          <path d="M-34 30c0-34 22-58 52-58" fill="none" stroke={body} strokeWidth="9" strokeLinecap="round" />
          <path d="M10 -40l22 12-20 14z" fill={body} {...stroke} />
          <circle cx="-34" cy="30" r="10" fill={mark} stroke={line} strokeWidth="4" />
          <circle cx="24" cy="26" r="9" fill={body} {...stroke} />
        </g>
      );
    case 'squire':
      return (
        <g>
          <path d="M-22 -26h44v14c0 24-10 38-22 44-12-6-22-20-22-44z" fill={body} {...stroke} />
          <path d="M0 -24v50M-20 -6h40" stroke={mark} strokeWidth="5" strokeLinecap="round" />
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
        <PieceShape kind="chalice" side={1} />
      </g>
    </svg>
  );
}
