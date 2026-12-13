/** Floes on the games list: a little board in the sea with a penguin on it. */
import { cn } from '@webecke/ui';
import { Penguin } from './Penguin';

const TILES = ['floe-0', 'floe-0', 'floe-3', 'floe-5', 'floe-2', 'floe-3', 'floe-5', 'floe-5', 'floe-3'];
const EDGES = ['', 'edge-r', 'line-r edge-b', 'edge-r line-b', 'edge-b', 'line-b', 'line-r', 'edge-r', ''];

export function FloesIcon({ className }: { className?: string }) {
  return (
    <div className={cn('sea-frame relative rounded-2xl p-1', className)} aria-hidden>
      <div className="grid size-full grid-cols-3 grid-rows-3 overflow-hidden rounded-xl">
        {TILES.map((t, i) => (
          <span key={i} className={cn('ice relative', t, EDGES[i])} />
        ))}
      </div>
      <Penguin className="absolute inset-[18%]" />
    </div>
  );
}
