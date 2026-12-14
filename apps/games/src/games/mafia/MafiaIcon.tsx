import { cn } from '@webecke/ui';

/** Mafia on the games list: a fedora with a red band, under a full moon. */
export function MafiaIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#120d18" />
      <circle cx="256" cy="210" r="150" fill="#3f0a14" />
      <circle cx="256" cy="210" r="118" fill="#f1e2b8" />
      <circle cx="300" cy="180" r="22" fill="#e3cf98" />
      <circle cx="220" cy="250" r="14" fill="#e3cf98" />
      {/* The hat. */}
      <path d="M146 330c10-70 30-130 60-150 24-16 40 4 50 4s26-20 50-4c30 20 50 80 60 150z" fill="#0b090e" />
      <path d="M150 318h212l-6 30H156z" fill="#a3162b" />
      <ellipse cx="256" cy="352" rx="178" ry="34" fill="#0b090e" />
      <path d="M100 344c40 18 272 18 312 0" stroke="#2d2433" strokeWidth="6" fill="none" />
    </svg>
  );
}
