/** The penguin, drawn with plain shapes so it stays sharp at any size. */
import { cn } from '@webecke/ui';

export function Penguin({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn('block', className)} role={title ? 'img' : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <ellipse cx="36" cy="91" rx="12" ry="6" fill="#f59e0b" />
      <ellipse cx="64" cy="91" rx="12" ry="6" fill="#f59e0b" />
      <ellipse cx="21" cy="60" rx="8" ry="20" fill="#1e2a44" transform="rotate(18 21 60)" />
      <ellipse cx="79" cy="60" rx="8" ry="20" fill="#1e2a44" transform="rotate(-18 79 60)" />
      <ellipse cx="50" cy="54" rx="30" ry="37" fill="#1e2a44" />
      <path d="M50 30c-11 0-18 7-18 15 0 3 1 5 2 7-2 4-3 9-3 14 0 14 9 22 19 22s19-8 19-22c0-5-1-10-3-14 1-2 2-4 2-7 0-8-7-15-18-15z" fill="#f8fafc" />
      <circle cx="41" cy="42" r="4.5" fill="#1e2a44" />
      <circle cx="59" cy="42" r="4.5" fill="#1e2a44" />
      <circle cx="42.5" cy="40.5" r="1.5" fill="#fff" />
      <circle cx="60.5" cy="40.5" r="1.5" fill="#fff" />
      <circle cx="35" cy="52" r="3.5" fill="#fda4af" opacity="0.8" />
      <circle cx="65" cy="52" r="3.5" fill="#fda4af" opacity="0.8" />
      <path d="M44 48h12l-6 7z" fill="#f59e0b" />
    </svg>
  );
}

/** The "no penguin here" mark. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 10" className={cn('block', className)} aria-hidden>
      <path d="M3 3l4 4M7 3l-4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
