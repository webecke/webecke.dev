/**
 * The host’s End (and Pause) for a game in a Webecke Party room that fills the phone (Goat Royale's and
 * Rang Riot's controllers): ending takes two taps, so a stray one in the middle of a brawl
 * doesn't. `EndGameButton` for a page, `EndGameIcon` for a controller's top bar.
 */
import { Button } from '@webecke/ui';
import { OctagonX, Pause, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type Send = (m: { t: 'end' }) => void;

function useSure() {
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const t = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(t);
  }, [sure]);
  return [sure, setSure] as const;
}

export function EndGameButton({ send, disabled, className }: { send: Send; disabled: boolean; className?: string }) {
  const [sure, setSure] = useSure();
  return (
    <Button variant={sure ? 'destructive' : 'outline'} className={className} disabled={disabled} onClick={() => (sure ? send({ t: 'end' }) : setSure(true))}>
      <OctagonX /> {sure ? 'Tap again to end it' : 'End the game'}
    </Button>
  );
}

/** The host's Pause, for a controller's top bar, where the room's own is hidden (src/party/Pause.tsx). */
export function PauseGameIcon({ send, disabled }: { send: (m: { t: 'pause' }) => void; disabled: boolean }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      className="text-white hover:bg-white/10 hover:text-white"
      aria-label="Pause the game"
      disabled={disabled}
      onClick={() => send({ t: 'pause' })}
    >
      <Pause />
    </Button>
  );
}

export function EndGameIcon({ send, disabled }: { send: Send; disabled: boolean }) {
  const [sure, setSure] = useSure();
  return sure ? (
    <Button variant="destructive" onClick={() => send({ t: 'end' })} disabled={disabled}>
      End it
    </Button>
  ) : (
    <Button variant="ghost" size="icon" className="text-white hover:bg-white/10 hover:text-white" aria-label="End the game" onClick={() => setSure(true)}>
      <X />
    </Button>
  );
}
