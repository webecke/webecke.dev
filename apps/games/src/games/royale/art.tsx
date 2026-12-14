import { cn } from '@webecke/ui';

/** Goat Royale on the games list: two goats butting heads on a floating island in the sky. */
export function RoyaleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <linearGradient id="royale-icon-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5aa9e6" />
          <stop offset="100%" stopColor="#bfe3ff" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#royale-icon-sky)" />
      <g fill="#fff" opacity="0.85">
        <circle cx="80" cy="420" r="40" />
        <circle cx="130" cy="410" r="34" />
        <circle cx="420" cy="430" r="44" />
        <circle cx="370" cy="440" r="30" />
      </g>
      <path d="M86 300q170 210 340 0z" fill="#7a5c3e" />
      <ellipse cx="256" cy="290" rx="180" ry="60" fill="#6cc24a" stroke="#4a8f34" strokeWidth="8" />
      {/* Red's goat, from the side, charging right. */}
      <g transform="translate(150 230)">
        <ellipse cx="0" cy="0" rx="62" ry="40" fill="#fbf6ec" stroke="#b9ab92" strokeWidth="6" />
        <rect x="-12" y="-40" width="18" height="80" fill="#e03131" />
        <ellipse cx="62" cy="-22" rx="28" ry="24" fill="#fbf6ec" stroke="#b9ab92" strokeWidth="6" />
        <path d="M52 -42q-6 -30 -34 -30" fill="none" stroke="#8a7356" strokeWidth="10" strokeLinecap="round" />
        <circle cx="70" cy="-26" r="5" fill="#222" />
        <path d="M-40 38v30M30 38v30" stroke="#b9ab92" strokeWidth="10" strokeLinecap="round" />
      </g>
      {/* Blue's goat, charging left. */}
      <g transform="translate(362 230) scale(-1 1)">
        <ellipse cx="0" cy="0" rx="62" ry="40" fill="#5a4132" stroke="#3c2a1f" strokeWidth="6" />
        <rect x="-12" y="-40" width="18" height="80" fill="#1c7ed6" />
        <ellipse cx="62" cy="-22" rx="28" ry="24" fill="#5a4132" stroke="#3c2a1f" strokeWidth="6" />
        <path d="M52 -42q-6 -30 -34 -30" fill="none" stroke="#c9b28a" strokeWidth="10" strokeLinecap="round" />
        <circle cx="70" cy="-26" r="5" fill="#fff" />
        <path d="M-40 38v30M30 38v30" stroke="#3c2a1f" strokeWidth="10" strokeLinecap="round" />
      </g>
      {/* The bonk. */}
      <path d="M256 120l14 36 38 -8 -26 30 26 30 -38 -8 -14 36 -14 -36 -38 8 26 -30 -26 -30 38 8z" fill="#ffe066" stroke="#f59f00" strokeWidth="6" strokeLinejoin="round" />
    </svg>
  );
}
