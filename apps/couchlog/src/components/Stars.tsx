/**
 * Star ratings, out of 5 in half stars (stored as 1–10). `Stars` shows one; `RateStars`
 * sets yours: tap a star for that many, tap it again for a half less, and once more to
 * take your rating back. Each star is a 44px button, so it's easy to hit on a phone.
 * Shows and movies have gold stars; episodes (`tone="episode"`) have the theme's accent,
 * so the two never look like the same rating.
 */
import { cn } from '@webecke/ui';
import { Star } from 'lucide-react';

/** "3½ stars", "1 star", "½ star". */
export function starText(v: number): string {
  const whole = Math.floor(v / 2);
  const half = v % 2 === 1;
  const n = `${whole || ''}${half ? '½' : ''}` || '0';
  return `${n} ${v <= 2 ? 'star' : 'stars'}`;
}

export type StarTone = 'show' | 'episode';

function StarShape({ fill, tone, className }: { fill: 0 | 0.5 | 1; tone: StarTone; className: string }) {
  return (
    <span className={cn('relative inline-block shrink-0', className)} aria-hidden>
      <Star className="text-muted-foreground/40 absolute inset-0 size-full" strokeWidth={1.75} />
      {fill > 0 && (
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: fill === 1 ? '100%' : '50%' }}>
          <Star className={cn(tone === 'episode' ? 'cl-star-ep' : 'cl-star', 'size-full max-w-none fill-current')} strokeWidth={1.75} style={{ width: 'var(--star)' }} />
        </span>
      )}
    </span>
  );
}

const fillOf = (v: number, n: number): 0 | 0.5 | 1 => (v >= n * 2 ? 1 : v === n * 2 - 1 ? 0.5 : 0);

/** A rating to read, in small stars. */
export function Stars({ value, tone = 'show', className = '' }: { value: number; tone?: StarTone; className?: string }) {
  return (
    <span role="img" aria-label={starText(value)} className={cn('cl-stars inline-flex items-center gap-px [--star:0.875rem]', className)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarShape key={n} fill={fillOf(value, n)} tone={tone} className="size-(--star)" />
      ))}
    </span>
  );
}

/** Your rating, to set. */
export function RateStars({ value, onChange, label, tone = 'show' }: { value: number | null; onChange: (v: number | null) => void; label: string; tone?: StarTone }) {
  const v = value ?? 0;
  return (
    <div role="group" aria-label={`${label}: ${value ? starText(value) : 'not rated'}`} className="cl-stars -ml-2 flex [--star:1.75rem]">
      {[1, 2, 3, 4, 5].map((n) => {
        const next = v === n * 2 ? n * 2 - 1 : v === n * 2 - 1 ? null : n * 2;
        return (
          <button
            key={n}
            type="button"
            onClick={() => onChange(next)}
            aria-label={next === null ? `Take back your ${starText(v)}` : `Rate ${starText(next)}`}
            className="grid size-11 place-items-center rounded-md active:scale-90 motion-safe:transition-transform"
          >
            <StarShape fill={fillOf(v, n)} tone={tone} className="size-(--star)" />
          </button>
        );
      })}
    </div>
  );
}
