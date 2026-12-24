import { cn } from '@webecke/ui';

/**
 * Captain's Ledger on the games list: an open logbook on deep sea teal, its right page
 * tallied in ink, with a gold quill across it and a compass star in the corner.
 */
export function LedgerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#14505c" />
      <circle cx="256" cy="270" r="200" fill="#1b6472" />
      {/* The book: two pages and a spine. */}
      <path d="M96 168c56-20 108-18 156 8v212c-48-26-100-28-156-8z" fill="#f6ecd3" />
      <path d="M416 168c-56-20-108-18-156 8v212c48-26 100-28 156-8z" fill="#fff7e4" />
      <path d="M252 176h8v212h-8z" fill="#c9b27c" />
      {/* The left page's ruled lines. */}
      <g stroke="#c9b27c" strokeWidth="10" strokeLinecap="round">
        <path d="M128 214c32-8 62-6 94 4" />
        <path d="M128 256c32-8 62-6 94 4" />
        <path d="M128 298c32-8 62-6 94 4" />
      </g>
      {/* Tally marks on the right page. */}
      <g stroke="#14505c" strokeWidth="13" strokeLinecap="round">
        <path d="M300 210v62" />
        <path d="M326 208v62" />
        <path d="M352 208v62" />
        <path d="M378 210v62" />
        <path d="M288 262l104-46" stroke="#c8452a" />
      </g>
      {/* The quill. */}
      <path d="M402 120c-70 30-120 96-142 188l14 6c34-80 82-140 140-172z" fill="#f0b43c" />
      <path d="M270 306l-16 34 30-22z" fill="#14505c" />
      {/* A compass star. */}
      <path d="M128 96l10 28 28 10-28 10-10 28-10-28-28-10 28-10z" fill="#f0b43c" />
    </svg>
  );
}
