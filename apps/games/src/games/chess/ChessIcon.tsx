/** Chess on the games list: a gold pawn on brown. */
import { cn } from '@webecke/ui';

export function ChessIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#5c3a21" />
      <circle cx="256" cy="168" r="58" fill="#e9b949" />
      <rect x="190" y="222" width="132" height="28" rx="14" fill="#e9b949" />
      <path d="M218 250h76l30 100H188z" fill="#e9b949" />
      <rect x="160" y="342" width="192" height="52" rx="18" fill="#e9b949" />
    </svg>
  );
}
