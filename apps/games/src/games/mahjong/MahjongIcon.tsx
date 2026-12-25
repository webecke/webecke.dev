import { cn } from '@webecke/ui';

/** Mahjong on the games list: three tiles fanned on green felt (five dots, two bamboo and the white dragon's frame). */
export function MahjongIcon({ className }: { className?: string }) {
  const tile = (x: number, y: number, r: number, face: React.ReactNode) => (
    <g transform={`translate(${x} ${y}) rotate(${r})`}>
      <rect x={-78} y={-104} width={156} height={208} rx={22} fill="#0d5c41" />
      <rect x={-78} y={-104} width={156} height={192} rx={22} fill="#fbf4e3" stroke="#d8cdb2" strokeWidth={4} />
      {face}
    </g>
  );
  const dot = (x: number, y: number, c: string) => (
    <g key={`${x}${y}`}>
      <circle cx={x} cy={y} r={24} fill={c} />
      <circle cx={x} cy={y} r={15} fill="#fbf4e3" />
      <circle cx={x} cy={y} r={8} fill={c} />
    </g>
  );
  const stick = (x: number, y: number) => (
    <g key={`${x}${y}`}>
      <rect x={x - 11} y={y - 36} width={22} height={72} rx={10} fill="#17804f" />
      <rect x={x - 14} y={y - 5} width={28} height={10} rx={5} fill="#17804f" />
    </g>
  );
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#12704f" />
      <circle cx="256" cy="256" r="230" fill="#178a61" />
      {tile(160, 270, -16, <g>{[stick(0, -48), stick(0, 40)]}</g>)}
      {tile(352, 270, 16, <g fill="none" stroke="#1f5fa8"><rect x={-46} y={-74} width={92} height={136} rx={10} strokeWidth={12} /><rect x={-28} y={-56} width={56} height={100} rx={6} strokeWidth={5} /></g>)}
      {tile(256, 236, 0, <g>{[dot(-38, -54, '#1f5fa8'), dot(38, -54, '#17804f'), dot(0, -8, '#c8282e'), dot(-38, 38, '#17804f'), dot(38, 38, '#1f5fa8')]}</g>)}
    </svg>
  );
}
