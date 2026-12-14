import { cn } from '@webecke/ui';

/** Skyfleet on the games list: an amber airship firing into a cloud bank at dusk. */
export function SkyfleetIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <defs>
        <linearGradient id="skyfleet-icon-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b5ea8" />
          <stop offset="100%" stopColor="#f3a96a" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" fill="url(#skyfleet-icon-sky)" />
      <g fill="#ffffff" opacity="0.95">
        <circle cx="360" cy="170" r="44" />
        <circle cx="410" cy="150" r="54" />
        <circle cx="455" cy="180" r="38" />
        <rect x="330" y="170" width="150" height="44" rx="22" />
      </g>
      <path d="M240 300L360 195" stroke="#fff6a8" strokeWidth="10" strokeDasharray="6 18" strokeLinecap="round" />
      <path d="M355 182l10 22 24 4-18 16 4 24-20-12-20 12 4-24-18-16 24-4z" fill="#ffd166" stroke="#c2410c" strokeWidth="5" />
      <g transform="translate(180 330) rotate(-28)">
        <ellipse rx="120" ry="58" fill="#f0a53a" stroke="#9a5a12" strokeWidth="10" />
        <path d="M-70 -28Q0 -70 70 -28" fill="none" stroke="#ffe0a3" strokeWidth="10" />
        <path d="M-120 0l-36 -34v68z" fill="#9a5a12" />
        <rect x="-36" y="54" width="72" height="28" rx="8" fill="#9a5a12" />
        <path d="M0 -58v-50l44 16-44 16" fill="#e8463a" stroke="#9a5a12" strokeWidth="6" />
      </g>
      <g fill="#b8c0c8" opacity="0.85">
        <circle cx="250" cy="300" r="16" />
        <circle cx="268" cy="286" r="12" />
      </g>
    </svg>
  );
}
