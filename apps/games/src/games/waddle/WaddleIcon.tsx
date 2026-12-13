/** Waddles on the games list: a little board in the sea with a penguin on it. */
import { cn } from '@webecke/ui';
import { Penguin } from './Penguin';
import { slab } from './slab';

// Four floes on a 3×3 board: pink, green, yellow and blue.
const REGIONS = [0, 0, 3, 5, 2, 3, 5, 5, 3];

export function WaddleIcon({ className }: { className?: string }) {
  return (
    <div className={cn('ice-board ice-small relative rounded-2xl p-1', className)} aria-hidden>
      <div className="relative grid size-full grid-cols-3 grid-rows-3">
        {REGIONS.map((_, i) => {
          const ice = slab(REGIONS, 3, i);
          return (
            <span key={i} className="relative">
              <span className={ice.className} style={ice.style} />
            </span>
          );
        })}
      </div>
      <Penguin className="absolute inset-[18%]" />
    </div>
  );
}
