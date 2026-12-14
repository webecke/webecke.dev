/** Tiles on the games list: four lanes of ivory keys with dark tiles stepping down. */
import { cn } from '@webecke/ui';

export function TilesIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#fbf8f1" />
      <g stroke="#1d1a2b" strokeOpacity="0.18" strokeWidth="4">
        <path d="M128 0v512M256 0v512M384 0v512" />
      </g>
      <g fill="#1d1a2b">
        <rect x="262" y="-20" width="116" height="150" rx="14" />
        <rect x="6" y="136" width="116" height="150" rx="14" />
        <rect x="390" y="292" width="116" height="150" rx="14" />
      </g>
      <rect x="134" y="448" width="116" height="150" rx="14" fill="#1d1a2b" opacity="0.18" />
      <circle cx="192" cy="470" r="34" fill="none" stroke="#ffb703" strokeWidth="10" />
      <g fill="#ffffff" opacity="0.1">
        <rect x="274" y="-8" width="92" height="12" rx="6" />
        <rect x="18" y="148" width="92" height="12" rx="6" />
        <rect x="402" y="304" width="92" height="12" rx="6" />
      </g>
    </svg>
  );
}
