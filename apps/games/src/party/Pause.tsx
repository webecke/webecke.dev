/**
 * Pausing a game in a party room: the host's Pause button (beside their Sound button), floating over any game (some
 * fill the phone), and the cover every phone and TV shows while it's paused, with the
 * host's Resume and then everyone's 3, 2, 1. The room stops the game's clock
 * (`pause` in shared/party/room.ts); a game running on a page stands still on its own, and
 * the screens' countdowns and animations hold too (`useHoldScreens` in ./clock.ts).
 */
import { Button, cn } from '@webecke/ui';
import { Pause, Play } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ActivityView, AudioLevels, ClientMessage } from '../../shared/party/online';
import { LevelIcon, SoundLevelsDialog } from './SoundLevels';

type Send = (m: ClientMessage) => void;

const ROUND = 'pointer-events-auto rounded-full border-white/30 bg-black/55 text-white shadow-lg backdrop-blur hover:bg-black/70 hover:text-white';

/**
 * The host's buttons, in the room's top row over whatever the game shows (`.party-pause`):
 * Pause while a game is on (`pause`), and Sound always: in the lobby, and paused too (./SoundLevels.tsx).
 */
export function HostButtons({ send, disabled, pause, audio }: { send: Send; disabled: boolean; pause: boolean; audio: AudioLevels }) {
  const [sound, setSound] = useState(false);
  return (
    <>
      {/* Over the Paused cover too, so the host can turn the sound down while everyone talks. */}
      <div className="party-pause pointer-events-none fixed inset-x-0 z-[75] flex justify-center gap-2">
        {pause && (
          <Button size="icon" variant="outline" className={ROUND} aria-label="Pause the game" title="Pause the game" disabled={disabled} onClick={() => send({ t: 'pause' })}>
            <Pause />
          </Button>
        )}
        <Button size="icon" variant="outline" className={ROUND} aria-label="Sound" title="Sound" onClick={() => setSound(true)}>
          <LevelIcon level={audio.master} />
        </Button>
      </div>
      {/* Outside the row: a <dialog> inside it would inherit pointer-events: none, and its sliders couldn't be dragged. */}
      <SoundLevelsDialog open={sound} onClose={() => setSound(false)} audio={audio} send={send} disabled={disabled} />
    </>
  );
}

/** Seconds left of a Resume's 3, 2, 1, counted on this page from when the room said. */
function useResumeCount(resumesIn: number | null): number | null {
  const stamp = useMemo(() => Date.now(), [resumesIn]);
  const [now, setNow] = useState(stamp);
  useEffect(() => {
    if (resumesIn === null) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [resumesIn]);
  if (resumesIn === null) return null;
  return Math.max(1, Math.ceil((resumesIn - (now - stamp)) / 1000));
}

/** Over everything while the game is paused. `host`: this phone may resume it. */
export function PausedCover({
  paused,
  host,
  send,
  disabled,
  tv = false,
}: {
  paused: NonNullable<ActivityView['paused']>;
  host: boolean;
  send?: Send;
  disabled?: boolean;
  tv?: boolean;
}) {
  const count = useResumeCount(paused.resumesIn);
  return (
    <div role="status" aria-live="polite" className="party-paused fixed inset-0 z-[70] flex flex-col items-center justify-center gap-6 bg-black/75 p-6 text-center text-white backdrop-blur-sm">
      {count !== null ? (
        <>
          <p className={cn('font-heading font-bold tabular-nums', tv ? 'text-[12rem] leading-none' : 'text-8xl')}>{count}</p>
          <p className={tv ? 'text-3xl' : 'text-lg'}>Get ready…</p>
        </>
      ) : (
        <>
          <Pause className={tv ? 'size-32' : 'size-16'} />
          <p className={cn('font-heading font-bold', tv ? 'text-7xl' : 'text-4xl')}>Paused</p>
          {host && send ? (
            <Button size="lg" onClick={() => send({ t: 'resume' })} disabled={disabled} autoFocus>
              <Play /> Resume
            </Button>
          ) : (
            <p className={cn('text-white/80', tv ? 'text-3xl' : 'text-lg')}>The game will carry on in a moment.</p>
          )}
        </>
      )}
    </div>
  );
}
