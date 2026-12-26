/**
 * Dungeon Dash's D-pad, under the board on its own page and in Quest's Dash Race: a cross
 * with Up on top, Left and Right at the sides, Down below, and Wait (the hourglass) in the
 * middle. Each button moves the moment it's touched, not when the finger lifts; Enter on a
 * focused one presses it too (the page's arrow keys and WASD move already).
 */
import { cn } from '@webecke/ui';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hourglass } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Dir } from '../../../shared/dash';

export function Pad({ onMove, disabled, className }: { onMove: (action: Dir | 'wait') => void; disabled: boolean; className?: string }) {
  const button = (action: Dir | 'wait', label: string, icon: ReactNode, place: string) => (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        // Moves on touch; no focus ring left behind on a phone.
        e.preventDefault();
        onMove(action);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onMove(action);
        }
      }}
      className={cn(
        // 64px on most phones, 56px on short screens so the board keeps its room.
        'focus-visible:ring-ring flex size-16 touch-none items-center justify-center rounded-2xl border shadow-card transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 [@media(max-height:720px)]:size-14',
        action === 'wait' ? 'bg-muted text-muted-foreground hover:bg-muted/70 active:bg-muted/50 rounded-full' : 'bg-card hover:bg-muted active:bg-muted',
        place,
      )}
    >
      {icon}
    </button>
  );
  return (
    <div className={cn('mx-auto grid w-fit touch-none grid-cols-3 grid-rows-3 gap-1.5 select-none', className)} role="group" aria-label="Move">
      {button(0, 'Up', <ArrowUp className="size-7" strokeWidth={2.5} />, 'col-start-2 row-start-1')}
      {button(3, 'Left', <ArrowLeft className="size-7" strokeWidth={2.5} />, 'col-start-1 row-start-2')}
      {button('wait', 'Wait a turn', <Hourglass className="size-5" />, 'col-start-2 row-start-2')}
      {button(1, 'Right', <ArrowRight className="size-7" strokeWidth={2.5} />, 'col-start-3 row-start-2')}
      {button(2, 'Down', <ArrowDown className="size-7" strokeWidth={2.5} />, 'col-start-2 row-start-3')}
    </div>
  );
}
