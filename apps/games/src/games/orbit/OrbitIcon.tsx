import { cn } from '@webecke/ui';

/** Orbit Artillery on the games list: a shot curving round a ringed planet between two moons. */
export function OrbitIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <radialGradient id="orbit-icon-planet" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffb070" />
          <stop offset="100%" stopColor="#b4492b" />
        </radialGradient>
      </defs>
      <rect width="512" height="512" fill="#070a16" />
      {[
        [70, 80, 3],
        [420, 60, 2.5],
        [460, 200, 2],
        [60, 300, 2],
        [380, 450, 3],
        [150, 460, 2],
        [250, 40, 2],
      ].map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.8} />
      ))}
      <path d="M110 410C150 250 360 330 330 190 310 110 230 110 200 150" fill="none" stroke="#ff6b6b" strokeWidth="12" strokeLinecap="round" strokeDasharray="4 22" />
      <circle cx="256" cy="256" r="88" fill="url(#orbit-icon-planet)" />
      <ellipse cx="256" cy="256" rx="140" ry="30" fill="none" stroke="#ffd1a3" strokeWidth="12" opacity="0.8" transform="rotate(-18 256 256)" />
      <circle cx="110" cy="410" r="38" fill="#c9d1de" stroke="#ff6b6b" strokeWidth="10" />
      <circle cx="400" cy="110" r="38" fill="#c9d1de" stroke="#4dabf7" strokeWidth="10" />
      <circle cx="200" cy="150" r="16" fill="#fff6c8" />
    </svg>
  );
}
