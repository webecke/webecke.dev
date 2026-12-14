import { cn } from '@webecke/ui';

/** Tidepool on the games list: two shells nose to nose in a hex of sea water, one about to go over the edge. */
export function TidepoolIcon({ className }: { className?: string }) {
  const hex = (cx: number, cy: number, s: number) =>
    Array.from({ length: 6 }, (_, k) => {
      const a = ((60 * k + 30) * Math.PI) / 180;
      return `${(cx + s * Math.cos(a)).toFixed(1)},${(cy + s * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
  const shell = (x: number, y: number, light: string, dark: string, edge: string) => (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={6} cy={10} rx={62} ry={56} fill="#0b4f4d" opacity={0.35} />
      <circle r={62} fill={dark} stroke={edge} strokeWidth={8} />
      <circle r={44} cx={-12} cy={-14} fill={light} opacity={0.55} />
      <g stroke={edge} strokeWidth={7} strokeLinecap="round" opacity={0.55}>
        <path d="M0 38L-34 -22M0 38L-12 -40M0 38L12 -40M0 38L34 -22" />
      </g>
      <rect x={-20} y={30} width={40} height={18} rx={5} fill={dark} stroke={edge} strokeWidth={6} />
    </g>
  );
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#1b7f7c" />
      <polygon points={hex(256, 256, 236)} fill="#e9d6ae" />
      <polygon points={hex(256, 256, 206)} fill="#2a9d99" />
      <polygon points={hex(256, 256, 120)} fill="#7fd6cf" opacity={0.55} />
      {shell(176, 300, '#ffb59c', '#e2543a', '#9c2f1c')}
      {shell(320, 222, '#ffffff', '#cfc5b0', '#7c7262')}
      <path d="M380 150c22-6 40 4 52 18M396 120c26-4 46 8 58 26" fill="none" stroke="#ffffff" strokeWidth={10} strokeLinecap="round" opacity={0.85} />
    </svg>
  );
}
