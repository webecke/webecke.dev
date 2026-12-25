/**
 * What the arcade races show with their run (src/games/quest/minigames/): your hearts, and
 * how far you've got. Over the top of the run (its box is `relative`), or `inline` as a row
 * of its own. The race's own bar, above the run, has the time and the score.
 */
import { Heart } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@webecke/ui';

export function RunHud({ hearts, max, detail, inline = false }: { hearts: number; max: number; detail?: ReactNode; inline?: boolean }) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 text-sm',
        inline ? 'h-6' : 'pointer-events-none absolute inset-x-3 top-2 z-[1] text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]',
      )}
    >
      <span className="flex items-center gap-0.5" role="img" aria-label={`${hearts} of ${max} hearts`}>
        {Array.from({ length: max }, (_, i) => (
          <Heart key={i} className={cn('size-5', !inline && 'drop-shadow-[0_1px_2px_rgb(0_0_0/0.7)]', i < hearts ? 'fill-[#e5484d] text-[#e5484d]' : inline ? 'text-muted-foreground/40' : 'text-white/45')} aria-hidden />
        ))}
      </span>
      {detail && <span className={cn('font-semibold tabular-nums', inline && 'text-muted-foreground')}>{detail}</span>}
    </div>
  );
}
