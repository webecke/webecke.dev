/**
 * Mafia's sound, all made on the phone (nothing downloaded): a low gong at nightfall, a
 * bell at dawn, a thud when someone dies, ticks as a clock runs out, a fanfare at the end.
 * And the narrator: the phone's own voice reads the news aloud, so a laptop or TV in the
 * room can run the game. Both are off until someone turns them on (kept on this phone,
 * under games:mafia:v1:). On a party room's TV the sound is the TV's own switch instead
 * (src/sound.ts: on unless the TV's muted). Both play at the room's levels: the sounds
 * through the page's effects bus, the voice at the same level.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { effectsLevel, effectsOut, playing, soundOn, useSoundOn } from '../../sound';

const PREFIX = 'games:mafia:v1:';
type Pref = 'sound' | 'voice';
const CHANGE = 'games:mafia:prefs';

function read(pref: Pref): boolean {
  try {
    return localStorage.getItem(PREFIX + pref) === 'on';
  } catch {
    return false;
  }
}

const SOUND_KEY = PREFIX + 'sound';

/** Whether sound (or the voice) is on, and a way to switch it. */
export function usePref(pref: Pref): [boolean, (on: boolean) => void] {
  const sound = useSoundOn(SOUND_KEY, false);
  const voice = useVoice(pref);
  return pref === 'sound' ? sound : voice;
}

function useVoice(pref: Pref): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    (notify) => {
      window.addEventListener(CHANGE, notify);
      window.addEventListener('storage', notify);
      return () => {
        window.removeEventListener(CHANGE, notify);
        window.removeEventListener('storage', notify);
      };
    },
    () => read(pref),
  );
  const set = useCallback(
    (v: boolean) => {
      try {
        localStorage.setItem(PREFIX + pref, v ? 'on' : 'off');
      } catch {
        // Private mode: it just won't be remembered.
      }
      if (!v && pref === 'voice') window.speechSynthesis?.cancel();
      window.dispatchEvent(new Event(CHANGE));
    },
    [pref],
  );
  return [on, set];
}

/** One note: a frequency, held for `dur` seconds, starting `at` seconds from now. */
function tone(a: AudioContext, freq: number, at: number, dur: number, opts: { type?: OscillatorType; gain?: number; slide?: number } = {}) {
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (opts.slide) osc.frequency.exponentialRampToValueAtTime(opts.slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.25, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(effectsOut(a));
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export type Cue = 'night' | 'dawn' | 'death' | 'tick' | 'reveal' | 'win' | 'vote';

/** Plays a sound, if sound is on and the browser allows it yet (src/sound.ts; the sound button wakes it). */
export function cue(name: Cue): void {
  if (!soundOn(SOUND_KEY, false)) return;
  const a = playing();
  if (!a) return;
  switch (name) {
    case 'night':
      tone(a, 98, 0, 2.6, { gain: 0.35 });
      tone(a, 146.8, 0, 2.2, { gain: 0.12 });
      tone(a, 73.4, 0.3, 2.8, { gain: 0.2, type: 'triangle' });
      break;
    case 'dawn':
      [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone(a, f, i * 0.16, 1.4, { gain: 0.12, type: 'triangle' }));
      break;
    case 'death':
      tone(a, 110, 0, 0.9, { gain: 0.5, slide: 40 });
      tone(a, 55, 0.05, 1.2, { gain: 0.35, type: 'triangle', slide: 30 });
      break;
    case 'tick':
      tone(a, 1400, 0, 0.05, { gain: 0.08, type: 'square' });
      break;
    case 'vote':
      tone(a, 660, 0, 0.12, { gain: 0.1, type: 'triangle' });
      break;
    case 'reveal':
      tone(a, 392, 0, 0.5, { gain: 0.15, type: 'triangle' });
      tone(a, 587.3, 0.12, 0.6, { gain: 0.12, type: 'triangle' });
      break;
    case 'win':
      [392, 523.3, 659.3, 784, 659.3, 784, 1046.5].forEach((f, i) => tone(a, f, i * 0.13, 0.5, { gain: 0.14, type: 'triangle' }));
      break;
  }
}

/** Reads lines aloud in a slow, low voice, if the narrator is on. Cuts off whatever it was saying. */
export function speak(lines: string[]): void {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  const volume = effectsLevel();
  if (!synth || !read('voice') || volume <= 0) return;
  synth.cancel();
  const voices = synth.getVoices().filter((v) => v.lang.startsWith('en'));
  const voice = voices.find((v) => /daniel|male|george|arthur|fred/i.test(v.name)) ?? voices[0];
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line);
    if (voice) u.voice = voice;
    u.rate = 0.92;
    u.pitch = 0.8;
    u.volume = volume;
    synth.speak(u);
  }
}

/** A buzz on phones that can (Android); nothing elsewhere. */
export function buzz(pattern: number | number[]): void {
  try {
    if (window.matchMedia('(pointer: coarse)').matches) navigator.vibrate?.(pattern);
  } catch {
    // No vibration here.
  }
}
