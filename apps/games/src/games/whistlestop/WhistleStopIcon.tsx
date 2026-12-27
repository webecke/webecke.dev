/** Whistle Stop on the games list: two tracks crossing, a blue train on one and a red-striped express on the other. */
import { cn } from '@webecke/ui';

function Rails() {
  return (
    <>
      <rect x="-60" y="-44" width="640" height="88" fill="#cdbb9b" />
      {Array.from({ length: 16 }, (_, i) => (
        <rect key={i} x={-50 + i * 40} y="-36" width="16" height="72" fill="#8a6747" />
      ))}
      <rect x="-60" y="-24" width="640" height="8" fill="#59606b" />
      <rect x="-60" y="16" width="640" height="8" fill="#59606b" />
    </>
  );
}

export function WhistleStopIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#a9cf7d" />
      <g fill="#4f8a45">
        <circle cx="70" cy="80" r="44" />
        <circle cx="440" cy="446" r="48" />
        <circle cx="60" cy="452" r="34" />
      </g>
      <g fill="#6ba657">
        <circle cx="60" cy="70" r="26" />
        <circle cx="430" cy="434" r="28" />
        <circle cx="54" cy="444" r="20" />
      </g>
      <g transform="translate(330 0) rotate(90)">
        <Rails />
      </g>
      <g transform="translate(0 300)">
        <Rails />
      </g>
      {/* the local, held just short of the crossing */}
      <g transform="translate(0 300)">
        <rect x="-40" y="-46" width="120" height="92" rx="12" fill="#4b8be0" />
        <rect x="-40" y="-5" width="112" height="10" fill="#ffffff" />
        <path d="M94-46h100q46 0 46 46t-46 46H94z" fill="#2f6fc4" />
        <rect x="94" y="-46" width="14" height="92" fill="#ffffff" />
        <rect x="122" y="-30" width="34" height="60" rx="8" fill="#1d2a38" />
        <circle cx="194" cy="0" r="19" fill="#ffffff" />
        <circle cx="194" cy="0" r="11" fill="#1d2a38" />
      </g>
      {/* the express, coming down across it */}
      <g transform="translate(330 0)">
        <rect x="-46" y="-30" width="92" height="106" rx="12" fill="#f7f4ec" />
        <rect x="-15" y="-30" width="30" height="106" fill="#d2392f" />
        <path d="M-46 90h92v110q0 56-46 56t-46-56z" fill="#f7f4ec" />
        <path d="M-15 90h30v130h-30z" fill="#d2392f" />
        <rect x="-28" y="178" width="56" height="28" rx="10" fill="#1d2a38" />
      </g>
    </svg>
  );
}
