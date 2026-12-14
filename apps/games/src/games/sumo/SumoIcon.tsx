import { cn } from '@webecke/ui';

/** Goat Sumo on the games list: two goats head to head in a straw ring. */
export function SumoIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#7a3b1e" />
      <circle cx="256" cy="256" r="200" fill="#e6c88f" />
      <circle cx="256" cy="256" r="176" fill="none" stroke="#c9a14f" strokeWidth="18" />
      <circle cx="256" cy="256" r="176" fill="none" stroke="#9b7530" strokeWidth="5" strokeDasharray="14 10" />
      {/* Red goat, from the left. */}
      <g transform="translate(176 256)">
        <ellipse cx="-20" cy="0" rx="64" ry="48" fill="#fbf6ec" stroke="#d9cdb6" strokeWidth="6" />
        <rect x="-34" y="-48" width="22" height="96" fill="#c2312b" />
        <ellipse cx="44" cy="0" rx="30" ry="26" fill="#fbf6ec" stroke="#d9cdb6" strokeWidth="6" />
        <path d="M38-14q-14-32-40-26M38 14q-14 32-40 26" stroke="#8a7356" strokeWidth="11" fill="none" strokeLinecap="round" />
      </g>
      {/* Blue goat, from the right. */}
      <g transform="translate(336 256) scale(-1 1)">
        <ellipse cx="-20" cy="0" rx="64" ry="48" fill="#5a4132" stroke="#3c2a1f" strokeWidth="6" />
        <rect x="-34" y="-48" width="22" height="96" fill="#2d6fd1" />
        <ellipse cx="44" cy="0" rx="30" ry="26" fill="#5a4132" stroke="#3c2a1f" strokeWidth="6" />
        <path d="M38-14q-14-32-40-26M38 14q-14 32-40 26" stroke="#8a7356" strokeWidth="11" fill="none" strokeLinecap="round" />
      </g>
      <path d="M256 196l10 26 26-6-18 22 18 22-26-6-10 26-10-26-26 6 18-22-18-22 26 6z" fill="#ffd36b" />
    </svg>
  );
}
