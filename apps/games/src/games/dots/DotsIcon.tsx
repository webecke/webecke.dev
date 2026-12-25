import { cn } from '@webecke/ui';

/** Dots and Boxes on the games list: ink on graph paper, one box hatched in, one line short of the next. */
export function DotsIcon({ className }: { className?: string }) {
  const at = [112, 256, 400];
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#fbf7ea" />
      <path d={[...Array(10)].map((_, i) => `M${40 + i * 48} 0V512M0 ${40 + i * 48}H512`).join('')} stroke="#b9d5de" strokeWidth={4} fill="none" />
      <path d="M128 226L228 128M128 178L178 128M142 244L244 142M196 242L244 194" stroke="#1d4ed8" strokeWidth={13} strokeLinecap="round" opacity={0.55} />
      <path d="M272 384L372 286M272 336L322 286M286 400L388 298M340 398L388 350M272 286L386 398M272 340L328 398M330 286L388 342" stroke="#c2410c" strokeWidth={11} strokeLinecap="round" opacity={0.55} />
      <g fill="none" strokeWidth={22} strokeLinecap="round">
        <path d="M112 114Q184 104 256 112M110 112Q118 184 112 256M112 258Q180 248 256 256M256 112Q248 190 256 256" stroke="#1d4ed8" />
        <path d="M256 256Q330 264 400 254M400 256Q408 330 400 400M256 402Q330 392 400 400M254 256Q264 330 256 400" stroke="#c2410c" />
        <path d="M256 112Q330 104 400 112" stroke="#1d4ed8" />
        <path d="M400 128V236" stroke="#1f4e5f" strokeWidth={14} strokeDasharray="2 32" />
      </g>
      {at.flatMap((y) => at.map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r={24} fill="#1b2f3a" />))}
    </svg>
  );
}
