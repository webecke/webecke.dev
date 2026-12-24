/** A round's stars, out of 3. */
import { cn } from '@webecke/ui';
import { Star } from 'lucide-react';

export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={`${n} of 3 stars`} role="img">
      {[1, 2, 3].map((i) => (
        <Star key={i} className={cn('size-[1em]', i <= n ? 'fill-[var(--ww-gold)] text-[var(--ww-gold-ink)]' : 'text-current opacity-30')} aria-hidden />
      ))}
    </span>
  );
}
