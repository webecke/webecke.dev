import { cn } from '@webecke/ui';

/** 36 Questions on the games list: two speech bubbles leaning in, one asking, one answering. */
export function QuestionsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#8e2c48" />
      <circle cx="256" cy="256" r="210" fill="#a43a57" />
      {/* The asking bubble, with a question mark made of shapes. */}
      <path d="M92 150a54 54 0 0154-54h170a54 54 0 0154 54v84a54 54 0 01-54 54H190l-62 50 12-50h6a54 54 0 01-54-54z" fill="#f5b971" />
      <path d="M200 160a31 31 0 1162 0c0 22-31 26-31 48" fill="none" stroke="#5a1a2c" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="231" cy="246" r="14" fill="#5a1a2c" />
      {/* The answering bubble, with a small heart. */}
      <path d="M420 300a50 50 0 00-50-50H240a50 50 0 00-50 50v62a50 50 0 0050 50h118l54 40-10-40a50 50 0 0018-38z" fill="#fff6ea" />
      <path d="M305 384c-30-22-46-36-46-54a22 22 0 0146-6 22 22 0 0146 6c0 18-16 32-46 54z" fill="#e05a6d" />
    </svg>
  );
}
