/**
 * The host's sound controls: a speaker button beside Pause (only on the host's phone),
 * opening three sliders for the room's sound (`audio` in shared/party/online.ts): Volume
 * (everything), Music and Sound effects. Every TV in the room plays at them, live as a
 * slider moves; each TV can still mute itself (src/sound.ts).
 */
import { Dialog } from '@webecke/ui';
import { Volume1, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AUDIO_KEYS, type AudioLevels, type ClientMessage } from '../../shared/party/online';
import { caughtUp, moved, shown, type Draft, type Level } from './soundDraft';

type Send = (m: ClientMessage) => void;

/** A slider sends at most this often while it moves, then its last value once it stops. */
export const SEND_EVERY_MS = 250;

const LABELS: Record<keyof AudioLevels, string> = { master: 'Volume', music: 'Music', effects: 'Sound effects' };

/** The speaker for the room's sound: quiet, low or loud. */
export function LevelIcon({ level, className }: { level: number; className?: string }) {
  const Icon = level <= 0 ? VolumeX : level < 50 ? Volume1 : Volume2;
  return <Icon className={className} aria-hidden />;
}

/**
 * Sends a level as a slider moves: the first change at once, then at most every
 * `SEND_EVERY_MS`, and whatever it ends on. `flush` sends what's waiting now (on release).
 */
function useThrottledSend(send: Send) {
  const last = useRef(0);
  const waiting = useRef<Partial<AudioLevels>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    if (!Object.keys(waiting.current).length) return;
    send({ t: 'audio', ...waiting.current });
    waiting.current = {};
    last.current = Date.now();
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const put = (k: keyof AudioLevels, v: number) => {
    waiting.current = { ...waiting.current, [k]: v };
    const wait = last.current + SEND_EVERY_MS - Date.now();
    if (wait <= 0) flush();
    else timer.current ??= setTimeout(flush, wait);
  };
  return { put, flush };
}

/**
 * The room's sound as the host sets it. Each slider shows the host's own value at once while
 * they move it (./soundDraft.ts), and the room's level once the room has caught up.
 * HostButtons renders this outside its `pointer-events-none` row: a <dialog> inherits
 * pointer-events, so inside it a mouse or finger couldn't drag the sliders (only the keys could).
 */
export function SoundLevelsDialog({ open, onClose, audio, send, disabled }: { open: boolean; onClose: () => void; audio: AudioLevels; send: Send; disabled?: boolean }) {
  const [draft, setDraft] = useState<Draft>({});
  // The sliders under a mouse button or finger now: they keep their draft whatever the room echoes.
  const [held, setHeld] = useState<ReadonlySet<Level>>(new Set());
  const { put, flush } = useThrottledSend(send);
  useEffect(() => setDraft((d) => caughtUp(d, audio, held)), [audio, held]);
  const hold = (k: Level) => {
    setHeld((h) => new Set(h).add(k));
    // The press can end anywhere on the page, off the slider too.
    const end = () => {
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      flush();
      setHeld((h) => {
        const left = new Set(h);
        left.delete(k);
        return left;
      });
    };
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
  const close = () => {
    flush();
    onClose();
  };
  return (
    <Dialog open={open} onClose={close} title="Sound" description="For every TV in the room. A TV can still mute itself with its own Sound button.">
      <div className="flex flex-col gap-5 pt-1">
        {AUDIO_KEYS.map((k) => {
          const value = shown(draft, audio, k);
          const id = `party-sound-${k}`;
          return (
            <div key={k} className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor={id} className="flex items-center gap-2 font-semibold">
                  {k === 'master' && <LevelIcon level={value} className="text-primary size-5" />}
                  {LABELS[k]}
                </label>
                <output htmlFor={id} className="text-muted-foreground min-w-[3ch] text-right font-mono tabular-nums">
                  {value}
                </output>
              </div>
              <input
                id={id}
                type="range"
                min={0}
                max={100}
                step={1}
                value={value}
                disabled={disabled}
                onChange={(e) => {
                  const v = Number(e.currentTarget.value);
                  setDraft((d) => moved(d, k, v));
                  put(k, v);
                }}
                onPointerDown={() => hold(k)}
                onKeyUp={flush}
                onBlur={flush}
                className="accent-primary focus-visible:ring-ring/60 h-11 w-full cursor-pointer touch-pan-y rounded-md outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
