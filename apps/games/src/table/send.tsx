/**
 * Send, and the Auto-send switch beside it, for the table games where one tap could be a
 * whole move (Connect 4, Filler, Dots and Boxes): a tap picks a move and Send plays it;
 * with Auto-send on, the tap does both. Each game remembers its own switch on this phone.
 */
import { Button, cn } from '@webecke/ui';
import { Send, Zap } from 'lucide-react';
import { useState } from 'react';
import type { TableGameId } from '../../shared/table/games';

const keyFor = (game: TableGameId) => `games:${game}:v1:auto-send`;

function load(game: TableGameId): boolean {
  try {
    return localStorage.getItem(keyFor(game)) === '1';
  } catch {
    return false;
  }
}

/** Whether a tap sends the move at once. Off until they turn it on. */
export function useAutoSend(game: TableGameId): [boolean, (on: boolean) => void] {
  const [auto, setAuto] = useState(() => load(game));
  return [
    auto,
    (on) => {
      setAuto(on);
      try {
        localStorage.setItem(keyFor(game), on ? '1' : '0');
      } catch {
        // No storage (a private window): it lasts until they leave the page.
      }
    },
  ];
}

/**
 * The switch, and Send while it's off. `ready`: a move is picked. `label` is what Send
 * says to screen readers, and `does` finishes "Auto-send is on: a tap …".
 */
export function SendControls({ auto, setAuto, ready, label, does, onSend }: { auto: boolean; setAuto: (on: boolean) => void; ready: boolean; label: string; does: string; onSend: () => void }) {
  return (
    <div className="flex shrink-0 items-center gap-2 sm:gap-4">
      <AutoSend on={auto} onChange={setAuto} does={does} />
      {!auto && (
        <Button className="min-w-24 sm:min-w-32" disabled={!ready} aria-label={`Send: ${label}`} onClick={onSend}>
          <Send /> Send
        </Button>
      )}
    </div>
  );
}

/** Just a lightning bolt on a phone, lit while it's on. */
function AutoSend({ on, onChange, does }: { on: boolean; onChange: (on: boolean) => void; does: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Auto-send"
      title={on ? `Auto-send is on: a tap ${does}` : 'Auto-send is off: tap to pick, then Send'}
      onClick={() => onChange(!on)}
      className={cn(
        'focus-visible:ring-ring flex h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors focus-visible:ring-4 focus-visible:outline-none motion-reduce:transition-none sm:px-3',
        on ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-muted-foreground',
      )}
    >
      <Zap className={cn('size-5', on && 'fill-current')} aria-hidden />
      <span className="hidden sm:inline">Auto-send {on ? 'on' : 'off'}</span>
    </button>
  );
}
