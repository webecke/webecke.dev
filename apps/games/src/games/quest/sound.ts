/**
 * Webecke Quest's sounds, for its TV, all made on the page (nothing downloaded): the die
 * rattling, a hop for every space a goat climbs, marbles clinking in, thorns, a power-up's
 * sparkle, a fanfare for a Box, a drum roll into a duel, a chime for each round, ticks as
 * a clock runs out, and a cheer at the end. On until someone turns them off (kept under
 * games:quest:v1:sound).
 *
 * Browsers keep a page silent until someone has clicked or pressed a key on it, so
 * `useSound` says when it's `blocked`; the first click or key anywhere starts it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'games:quest:v1:sound';

export type Cue = 'roll' | 'land' | 'hop' | 'marbles' | 'thorns' | 'item' | 'box' | 'nobox' | 'surprise' | 'duel' | 'round' | 'tick' | 'go' | 'payout' | 'win' | 'turn';

function wanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

let audio: AudioContext | null = null;
function context(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  audio ??= new AudioContext();
  return audio;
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
    case 'tick':
      tone(a, out, 1500, 0, 0.04, { type: 'square', gain: 0.04 });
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
  const a = wanted() ? audio : null;
  if (!a || a.state !== 'running') return;
  const out = a.createGain();
  out.gain.value = 0.8;
  out.connect(a.destination);
  tone(a, out, f, 0, dur, { type: 'triangle', gain });
  tone(a, out, f * 2, 0, dur * 0.7, { type: 'sine', gain: gain * 0.35 });
}

/** A low thud: someone's out. */
export function playMiss() {
  const a = wanted() ? audio : null;
  if (!a || a.state !== 'running') return;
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

export function useSound(): Sound {
  const [on, setOn] = useState(wanted);
  const [blocked, setBlocked] = useState(false);
  const live = useRef(on);
  live.current = on;

  useEffect(() => {
    const a = on ? context() : null;
    if (!a) return setBlocked(false);
    const look = () => setBlocked(a.state !== 'running');
    const wake = () => {
      if (a.state !== 'running') void a.resume().catch(() => {});
    };
    look();
    wake();
    a.addEventListener('statechange', look);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => {
      a.removeEventListener('statechange', look);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [on]);

  const toggle = useCallback(() => {
    const next = blocked ? true : !on;
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off');
    } catch {
      // Private mode: it just won't be remembered.
    }
    setOn(next);
    if (next) void context()?.resume().catch(() => {});
  }, [on, blocked]);

  const cue = useCallback((c: Cue) => {
    const a = live.current ? context() : null;
    if (a && a.state === 'running') play(a, c);
  }, []);

  return { on, blocked, toggle, play: cue };
}
