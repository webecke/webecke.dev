/** Star Slice's icon: a gold star cut through by a slice, in the night sky. Shapes only. */
import { cn } from '@webecke/ui';

export function StarsliceIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn('rounded-2xl', className)} aria-hidden>
      <rect width="512" height="512" fill="#1a1458" />
      <circle cx="256" cy="250" r="168" fill="#120e42" />
      <polygon fill="#f5c518" points="256.0,92.0 294.8,196.6 406.3,201.2 318.8,270.4 348.9,377.8 256.0,316.0 163.1,377.8 193.2,270.4 105.7,201.2 217.2,196.6" />
      <polygon fill="#fff6d0" points="121.6,338.9 158.4,381.1 388.4,181.1 351.6,138.9" />
      <polygon fill="#fffef8" points="133.4,352.4 146.6,367.6 376.6,167.6 363.4,152.4" />
      <circle cx="392" cy="148" r="11" fill="#fff6d0" />
      <circle cx="124" cy="388" r="8" fill="#fff6d0" />
      <circle cx="408" cy="176" r="5" fill="#ffffff" />
    </svg>
  );
}
