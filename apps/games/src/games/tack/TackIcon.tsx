/** Tack on the games list: a tic-tac-toe board with two X's and an O. */
import { cn } from '@webecke/ui';

export function TackIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#0f5c4c" />
      <g fill="#ffffff" opacity="0.85">
        <rect x="196" y="116" width="24" height="280" rx="12" />
        <rect x="292" y="116" width="24" height="280" rx="12" />
        <rect x="116" y="196" width="280" height="24" rx="12" />
        <rect x="116" y="292" width="280" height="24" rx="12" />
      </g>
      <g stroke="#ffb703" strokeWidth="26" strokeLinecap="round">
        <path d="M134 134l42 42M176 134l-42 42" />
        <path d="M336 336l42 42M378 336l-42 42" />
      </g>
      <circle cx="256" cy="256" r="26" fill="none" stroke="#ffffff" strokeWidth="24" />
    </svg>
  );
}
