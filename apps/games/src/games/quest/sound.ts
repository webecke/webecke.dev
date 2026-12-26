/**
 * Webecke Quest's sounds, for its TV, all made on the page (nothing downloaded): the die
 * rattling, a hop for every space a goat climbs, marbles clinking in, thorns, a power-up's
 * sparkle, a fanfare for a Box, a drum roll into a duel, a chime for each round, a clock's
 * alerts as it runs out (a double beep at 10 seconds, a beep a second for the last 5 and a
 * buzz at 0: `playCountdown`, timed by countdown.ts), the minigame wheel's ticks and its
 * ding, and a cheer at the end. On until someone turns them off (kept under
 * games:quest:v1:sound).
 *
 * Browsers keep a page silent until someone has clicked or pressed a key on it, so
 * `useSound` says when it's `blocked`; the first click or key anywhere starts it
 * (src/sound.ts).
 */
import { useCallback, useRef, useState } from 'react';
import { playing, useSoundSwitch } from '../../sound';
import { kindOf, type Mark } from './countdown';

const KEY = 'games:quest:v1:sound';

export type Cue = 'roll' | 'land' | 'hop' | 'marbles' | 'thorns' | 'item' | 'box' | 'nobox' | 'surprise' | 'duel' | 'round' | 'go' | 'payout' | 'win' | 'turn';

function wanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

function save(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Private mode: it just won't be remembered.
  }
}

/** One note: a frequency (sliding to `to`), from `at` seconds from now, for `dur`. */
function tone(a: AudioContext, out: AudioNode, f: number, at: number, dur: number, { type = 'triangle', gain = 0.18, to }: { type?: OscillatorType; gain?: number; to?: number } = {}) {
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A burst of noise through a band filter: rattles, thuds and drums. */
function noise(a: AudioContext, out: AudioNode, at: number, dur: number, { freq = 2000, q = 1, gain = 0.25 }: { freq?: number; q?: number; gain?: number } = {}) {
  const t = a.currentTime + at;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(out);
  src.start(t);
}

const C5 = 523.25;
const E5 = 659.25;
const G5 = 783.99;
const C6 = 1046.5;

function play(a: AudioContext, cue: Cue) {
  const out = a.createGain();
  out.gain.value = 0.8;
  out.connect(a.destination);
  switch (cue) {
    case 'roll':
      // The die rattling in a cup.
      for (let i = 0; i < 9; i++) noise(a, out, i * 0.07 + Math.random() * 0.03, 0.05, { freq: 2500 + Math.random() * 1500, q: 4, gain: 0.35 });
      break;
    case 'land':
      noise(a, out, 0, 0.12, { freq: 900, q: 2, gain: 0.5 });
      tone(a, out, 180, 0, 0.12, { type: 'sine', gain: 0.3, to: 90 });
      break;
    case 'hop':
      tone(a, out, 420 + Math.random() * 60, 0, 0.12, { type: 'square', gain: 0.05, to: 760 });
      break;
    case 'marbles':
      // Marbles clinking into a purse.
      [0, 0.07, 0.15, 0.2].forEach((t, i) => tone(a, out, 2400 + i * 260, t, 0.18, { type: 'sine', gain: 0.12 }));
      break;
    case 'thorns':
      tone(a, out, 330, 0, 0.25, { type: 'sawtooth', gain: 0.08, to: 140 });
      noise(a, out, 0, 0.15, { freq: 4000, q: 1, gain: 0.15 });
      break;
    case 'item':
      [C5, E5, G5, C6].forEach((f, i) => tone(a, out, f, i * 0.06, 0.25, { gain: 0.12 }));
      break;
    case 'box':
      // A fanfare: a rising arpeggio, then a held chord.
      [C5, E5, G5].forEach((f, i) => tone(a, out, f, i * 0.12, 0.18, { type: 'square', gain: 0.07 }));
      [C5, E5, G5, C6].forEach((f) => tone(a, out, f, 0.4, 1.1, { type: 'sawtooth', gain: 0.05 }));
      noise(a, out, 0.4, 0.5, { freq: 6000, q: 0.5, gain: 0.08 });
      break;
    case 'nobox':
      [G5, E5, C5].forEach((f, i) => tone(a, out, f / 2, i * 0.18, 0.3, { type: 'triangle', gain: 0.12 }));
      break;
    case 'surprise':
      for (let i = 0; i < 6; i++) tone(a, out, 900 + i * 180, i * 0.05, 0.12, { type: 'sine', gain: 0.1 });
      break;
    case 'duel':
      for (let i = 0; i < 14; i++) noise(a, out, i * 0.05, 0.06, { freq: 220, q: 1.5, gain: 0.4 + i * 0.03 });
      tone(a, out, 98, 0.72, 0.6, { type: 'sawtooth', gain: 0.12 });
      break;
    case 'round':
      [G5, C6].forEach((f, i) => tone(a, out, f, i * 0.16, 0.7, { type: 'sine', gain: 0.16 }));
      break;
    case 'turn':
      tone(a, out, E5, 0, 0.15, { type: 'sine', gain: 0.1 });
      tone(a, out, G5, 0.1, 0.2, { type: 'sine', gain: 0.1 });
      break;
    case 'go':
      tone(a, out, 880, 0, 0.35, { type: 'square', gain: 0.1 });
      break;
    case 'payout':
      for (let i = 0; i < 10; i++) tone(a, out, 2000 + Math.random() * 1400, i * 0.05, 0.12, { type: 'sine', gain: 0.07 });
      break;
    case 'win':
      [C5, E5, G5, C6, G5, C6].forEach((f, i) => tone(a, out, f, i * 0.14, i === 5 ? 1.2 : 0.2, { type: 'square', gain: 0.07 }));
      for (let i = 0; i < 20; i++) noise(a, out, 0.8 + i * 0.04, 0.06, { freq: 3000 + Math.random() * 3000, q: 2, gain: 0.1 });
      break;
  }
}

/**
 * A minigame's own note on the TV (Copycat's marbles): `f` hertz for `dur` seconds, a
 * glassy tone with a softer one an octave up. Only when sound is on and the page may play
 * (the TV's sound button, `useSound`, owns both); otherwise nothing.
 */
export function playNote(f: number, dur: number, { gain = 0.16 }: { gain?: number } = {}) {
  const a = wanted() ? playing() : null;
  if (!a) return;
  const out = a.createGain();
  out.gain.value = 0.8;
  out.connect(a.destination);
  tone(a, out, f, 0, dur, { type: 'triangle', gain });
  tone(a, out, f * 2, 0, dur * 0.7, { type: 'sine', gain: gain * 0.35 });
}

/** The sound out, when sound is on and the page may play; otherwise null. */
function live(): { a: AudioContext; out: GainNode } | null {
  const a = wanted() ? playing() : null;
  if (!a) return null;
  const out = a.createGain();
  out.gain.value = 0.8;
  out.connect(a.destination);
  return { a, out };
}

/**
 * The minigame wheel's peg clicking past the pointer: a short woody tick. `speed` (0 to 1)
 * makes the quick ones lighter and higher, so the ticking sounds like it slows.
 */
export function playWheelTick(speed: number) {
  const s = live();
  if (!s) return;
  const v = Math.max(0, Math.min(1, speed));
  noise(s.a, s.out, 0, 0.03, { freq: 2600 + v * 1600, q: 6, gain: 0.28 - v * 0.12 });
  tone(s.a, s.out, 1100 + v * 500, 0, 0.035, { type: 'square', gain: 0.035 });
}

/** The wheel lands: a bright bell, a chord under it and a sparkle. */
export function playWheelDing() {
  const s = live();
  if (!s) return;
  const { a, out } = s;
  tone(a, out, C6, 0, 1.6, { type: 'sine', gain: 0.2 });
  tone(a, out, C6 * 2.76, 0, 0.7, { type: 'sine', gain: 0.05 });
  tone(a, out, C6 * 5.4, 0, 0.3, { type: 'sine', gain: 0.025 });
  [C5, E5, G5].forEach((f) => tone(a, out, f, 0.05, 1.2, { type: 'triangle', gain: 0.06 }));
  for (let i = 0; i < 8; i++) tone(a, out, 2600 + i * 240, 0.12 + i * 0.04, 0.12, { type: 'sine', gain: 0.04 });
}

/**
 * A countdown's alert on the TV (`Mark` in countdown.ts): at 10 seconds a clear double beep;
 * each of the last 5 a beep, higher and a little louder as it gets closer; at 0 a short buzz.
 */
export function playCountdown(m: Mark) {
  const s = live();
  if (!s) return;
  const { a, out } = s;
  const kind = kindOf(m);
  if (kind === 'ten') {
    for (const at of [0, 0.2]) {
      tone(a, out, 880, at, 0.13, { type: 'square', gain: 0.07 });
      tone(a, out, 1760, at, 0.1, { type: 'sine', gain: 0.05 });
    }
  } else if (kind === 'end') {
    tone(a, out, 196, 0, 0.45, { type: 'sawtooth', gain: 0.09, to: 165 });
    tone(a, out, 98, 0, 0.45, { type: 'square', gain: 0.05 });
  } else {
    // 5 is G5; each second after it a whole tone higher, up to D6 at 1.
    const f = G5 * 2 ** ((5 - m) / 6);
    tone(a, out, f, 0, 0.11, { type: 'square', gain: 0.05 + (5 - m) * 0.008 });
    tone(a, out, f * 2, 0, 0.07, { type: 'sine', gain: 0.04 });
  }
}

/** A low thud: someone's out. */
export function playMiss() {
  const a = wanted() ? playing() : null;
  if (!a) return;
  const out = a.createGain();
  out.gain.value = 0.8;
  out.connect(a.destination);
  tone(a, out, 160, 0, 0.22, { type: 'sawtooth', gain: 0.06, to: 80 });
}

export interface Sound {
  on: boolean;
  blocked: boolean;
  toggle: () => void;
  play: (cue: Cue) => void;
}

const chime = () => {
  const a = playing();
  if (a) play(a, 'turn');
};

export function useSound(): Sound {
  const [on, setOn] = useState(wanted);
  const live = useRef(on);
  live.current = on;
  const set = useCallback((next: boolean) => {
    save(next);
    setOn(next);
  }, []);
  const { blocked, toggle } = useSoundSwitch(on, set, chime);

  const cue = useCallback((c: Cue) => {
    const a = live.current ? playing() : null;
    if (a) play(a, c);
  }, []);

  return { on, blocked, toggle, play: cue };
}
