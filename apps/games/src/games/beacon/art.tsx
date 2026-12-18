/** Beacon on the games list: a lighthouse on its rock at night, its beam reaching out, with shades coming in. */
import { cn } from '@webecke/ui';

export function BeaconIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <radialGradient id="beacon-sea" cx="50%" cy="55%" r="70%">
          <stop offset="0" stopColor="#1d4460" />
          <stop offset="0.6" stopColor="#0c1d2e" />
          <stop offset="1" stopColor="#05090f" />
        </radialGradient>
        <radialGradient id="beacon-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd166" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="512" height="512" fill="url(#beacon-sea)" />
      <path d="M256 256L512 150V270Z" fill="#ffd166" opacity="0.22" />
      <path d="M256 256L0 360V250Z" fill="#ffd166" opacity="0.16" />
      <circle cx="256" cy="256" r="170" fill="none" stroke="#ffd166" strokeOpacity="0.35" strokeWidth="5" strokeDasharray="10 22" />
      <path d="M200 260l18-30 40-12 42 14 16 34-20 30-42 10-40-12z" fill="#3a3440" />
      <circle cx="256" cy="256" r="44" fill="#f2ece2" />
      <circle cx="256" cy="256" r="35" fill="none" stroke="#c4393a" strokeWidth="9" />
      <circle cx="256" cy="256" r="24" fill="#2a2530" />
      <circle cx="256" cy="256" r="80" fill="url(#beacon-glow)" />
      <circle cx="256" cy="256" r="16" fill="#ffe3a0" />
      <line x1="300" y1="230" x2="372" y2="190" stroke="#ffd166" strokeWidth="10" strokeLinecap="round" />
      <g>
        <circle cx="400" cy="176" r="26" fill="#9b7bff" />
        <circle cx="390" cy="182" r="4.5" fill="#fff8e6" />
        <circle cx="398" cy="190" r="4.5" fill="#fff8e6" />
      </g>
      <polygon points="96,120 128,150 88,160" fill="#ff6fb5" />
      <polygon points="420,400 386,380 420,348 454,380" fill="#e0533d" transform="rotate(10 420 380)" />
      <g>
        <circle cx="110" cy="390" r="18" fill="#9b7bff" />
        <circle cx="118" cy="384" r="3.5" fill="#fff8e6" />
        <circle cx="114" cy="394" r="3.5" fill="#fff8e6" />
      </g>
    </svg>
  );
}
