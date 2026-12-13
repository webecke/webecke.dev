/** Lives, shown as fish: a full one for each life left, an empty outline for each lost. */
import { cn } from '@webecke/ui';
import { LIVES } from '../../../shared/waddle';

/** `decorative`: just the picture, when words next to it already say it. */
export function Lives({ left, decorative }: { left: number; decorative?: boolean }) {
  return (
    <div className="flex gap-0.5" {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': `${left} of ${LIVES} lives left` })}>
      {Array.from({ length: LIVES }, (_, i) => (
        <Fish key={i} full={i < left} />
      ))}
    </div>
  );
}

function Fish({ full }: { full: boolean }) {
  return (
    <svg viewBox="0 0 24 16" className={cn('h-4 w-6', full ? 'text-[#f59e0b]' : 'text-muted-foreground/40', !full && 'lost')} aria-hidden>
      <path d="M2 8c3-5 9-6 14-3l5-3v12l-5-3C11 14 5 13 2 8z" fill={full ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      {full && <circle cx="7" cy="7" r="1.3" fill="#1b2742" />}
    </svg>
  );
}
