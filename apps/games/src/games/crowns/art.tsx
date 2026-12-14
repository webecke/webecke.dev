import { cn } from '@webecke/ui';

/** Four Crowns on the games list: a gold crown over a shield quartered in the four kingdoms' colors. */
export function CrownsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <clipPath id="crowns-icon-shield">
          <path d="M136 200h240v96c0 84 -60 136 -120 168c-60 -32 -120 -84 -120 -168z" />
        </clipPath>
      </defs>
      <rect width="512" height="512" fill="#3d0f22" />
      <circle cx="256" cy="230" r="230" fill="#5a1530" />
      <g clipPath="url(#crowns-icon-shield)">
        <rect x="136" y="200" width="120" height="130" fill="#e03131" />
        <rect x="256" y="200" width="120" height="130" fill="#1c7ed6" />
        <rect x="136" y="330" width="120" height="140" fill="#2f9e44" />
        <rect x="256" y="330" width="120" height="140" fill="#f59f00" />
      </g>
      <path d="M136 200h240v96c0 84 -60 136 -120 168c-60 -32 -120 -84 -120 -168z" fill="none" stroke="#f2c94c" strokeWidth="14" strokeLinejoin="round" />
      <path d="M156 170l-12 -100 62 52 50 -82 50 82 62 -52 -12 100z" fill="#f2c94c" stroke="#7a5b00" strokeWidth="10" strokeLinejoin="round" />
      <circle cx="256" cy="134" r="14" fill="#e03131" />
      <circle cx="196" cy="146" r="10" fill="#1c7ed6" />
      <circle cx="316" cy="146" r="10" fill="#2f9e44" />
    </svg>
  );
}
