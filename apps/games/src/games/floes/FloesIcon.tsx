/** Floes on the games list: a little board with a penguin on it. */
import { cn } from '@webecke/ui';
import { Penguin } from './Penguin';

const TILES = ['floe-0', 'floe-0', 'floe-3', 'floe-5', 'floe-2', 'floe-3', 'floe-5', 'floe-5', 'floe-3'];

export function FloesIcon({ className }: { className?: string }) {
  return (
    <div className={cn('relative grid grid-cols-3 overflow-hidden rounded-xl border-[3px] border-slate-900', className)} aria-hidden>
      {TILES.map((t, i) => (
        <span key={i} className={cn(t, 'border-slate-900/20', i % 3 < 2 && 'border-r', i < 6 && 'border-b')} />
      ))}
      <Penguin className="absolute inset-[16%]" />
    </div>
  );
}
