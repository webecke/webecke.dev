import { cn } from '@webecke/ui';
import { Candy, CANDY, Symbol } from './candy';

/** Filler on the games list: red paint flooding up from the corner of a board of candy tiles. */
export function FillerIcon({ className }: { className?: string }) {
  const tiles = [
    [0, 0, 1], [1, 0, 3], [2, 0, 4],
    [1, 1, 2], [2, 1, 1],
    [2, 2, 3],
  ] as const;
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#2a1b4d" />
      {tiles.map(([x, y, c]) => (
        <Candy key={`${x}${y}`} color={c} x={26 + x * 155} y={26 + y * 155} size={150} />
      ))}
      <path d="M0 196H130Q181 196 181 247V300Q181 351 232 351H285Q336 351 336 402V512H0Z" fill={CANDY[0].paint} stroke="#fff" strokeWidth={14} strokeLinejoin="round" />
      <path d="M22 238Q24 220 44 220H118Q150 220 154 252Q90 232 22 252Z" fill="#fff" opacity={0.4} />
      <Symbol color={0} x={112} y={396} size={120} opacity={0.95} />
    </svg>
  );
}
