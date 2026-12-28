/**
 * The party TV's beeps for a clock's last 5 seconds: one a second from 5 to 1, each a
 * little higher. The same in every party game, so the room knows the sound. Only a party
 * room's TV makes them (never a phone), at the room's effects level and the TV's mute.
 *
 * - `useTimerBeeps` is for a clock in a game's view (`timeLeft`): each beep is set ahead on
 *   the audio clock and goes by the screens' clock, so a pause holds it (countdown.ts, ahead.ts).
 * - `useSecondBeeps` is for a clock a game on this page runs itself (Goat Royale's fight, a
 *   3, 2, 1): it beeps as the number on the screen changes.
 *
 * Webecke Quest also warns at 10 seconds and buzzes at 0 (`playCountdown` in its sound.ts),
 * and Tuned In ticks through its last 10 in its own sounds.
 */
import { useEffect, useMemo, useRef } from 'react';
import { effectsOut, onPartyTv, playing } from '../sound';
import { soundAhead, soundIn, type Cancel } from './ahead';
import { screenNow } from './clock';
import { useCountdownAlerts, type Mark } from './countdown';

/** Where a sound plays: the context, the gain it goes out through, and when it starts on the context's clock. */
export interface Voice {
  a: BaseAudioContext;
  out: AudioNode;
  t0: number;
}

/** How long a note takes to come up to full, seconds. A slower one is heard late; none at all clicks. */
const ATTACK = 0.003;

/** One note: a frequency (sliding to `to`), from `at` seconds from now, for `dur`. */
export function tone({ a, out, t0 }: Voice, f: number, at: number, dur: number, { type = 'triangle', gain = 0.18, to }: { type?: OscillatorType; gain?: number; to?: number } = {}) {
  const t = t0 + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + ATTACK);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** The beep with `secs` (5 to 1) to go: 5 is G5, and each second after it a whole tone higher and a little louder, up to D#6 at 1. */
export function secondBeep(s: Voice, secs: number) {
  const f = 783.99 * 2 ** ((5 - secs) / 6);
  tone(s, f, 0, 0.11, { type: 'square', gain: 0.05 + (5 - secs) * 0.008 });
  tone(s, f * 2, 0, 0.07, { type: 'sine', gain: 0.04 });
}

/** The seconds that beep. */
export const LAST_FIVE: readonly Mark[] = [5, 4, 3, 2, 1];

/** Beeps for `secs` to go, heard `inMs` from now, on a party TV whose browser lets it play. */
export function playSecond(secs: number, inMs = 0): Cancel {
  return soundIn(inMs, (at) => {
    const a = onPartyTv() ? playing() : null;
    if (!a) return null;
    const out = a.createGain();
    out.gain.value = 0.8;
    out.connect(effectsOut(a));
    secondBeep({ a, out, t0: a.currentTime + at }, secs);
    return () => out.disconnect();
  });
}

/**
 * Beeps for the last 5 seconds of the clock a TV shows. `timeLeft`: ms left when `view` came
 * (null: no clock on the screen). `key` names the clock (a phase, a round), so a new one starts afresh.
 */
export function useTimerBeeps(timeLeft: number | null, view: unknown, key: string): void {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const endAt = useMemo(() => (timeLeft === null ? null : screenNow() + timeLeft), [timeLeft, view]);
  useCountdownAlerts(endAt, key, playSecond, LAST_FIVE, soundAhead);
}

/** The second to beep as a clock's number goes from `was` to `secs`: only going down, and only in the last 5. */
export function secondToBeep(was: number | null, secs: number | null): number | null {
  return was !== null && secs !== null && secs < was && secs >= 1 && secs <= 5 ? secs : null;
}

/** Beeps as the whole seconds on the screen reach each of the last 5 (null: no clock). */
export function useSecondBeeps(secs: number | null): void {
  const was = useRef<number | null>(null);
  useEffect(() => {
    const beep = secondToBeep(was.current, secs);
    was.current = secs;
    if (beep !== null) playSecond(beep);
  }, [secs]);
}
