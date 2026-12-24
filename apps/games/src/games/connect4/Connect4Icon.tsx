import { cn } from '@webecke/ui';
import { Disc } from './Disc';

/** Connect 4 on the games list: a corner of the blue board, four red stars on the slant. */
export function Connect4Icon({ className }: { className?: string }) {
  const at = (i: number) => 82 + i * 116;
  // 0 red, 1 yellow, null an empty hole; top row first.
  const board: (0 | 1 | null)[][] = [
    [null, null, null, 0],
    [null, null, 0, 1],
    [null, 0, 1, 1],
    [0, 1, 1, 0],
  ];
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2450d3" />
      <rect y="440" width="512" height="72" fill="#1b3da8" />
      {board.map((row, r) =>
        row.map((seat, c) => (
          <g key={`${r}${c}`} transform={`translate(${at(c)} ${at(r)})`}>
            <circle r={54} fill="#16308a" />
            <circle r={47} cy={3} fill="#dfe8ff" />
            {seat !== null && <Disc seat={seat} />}
          </g>
        )),
      )}
    </svg>
  );
}
