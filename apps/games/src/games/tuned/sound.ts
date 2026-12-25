/**
 * Tuned In's sounds, for its TV, all made on the page (nothing downloaded): a blip as each
 * clue climbs and each needle locks, a sweep across the stations into the reveal, ticks as
 * the clock runs down. On until someone turns them off (kept under games:tuned:v1:sound).
 *
 * Browsers keep a page silent until someone has clicked or pressed a key on it, so
 * `useSound` says when it's `blocked`; the first click or key anywhere starts it.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Cue } from './cues';

const KEY = 'games:tuned:v1:sound';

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

export function useSound(): { on: boolean; blocked: boolean; toggle: () => void; play: (cue: Cue) => void } {
  const [on, setOn] = useState(wanted);
  const [blocked, setBlocked] = useState(false);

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
    // Tapping it while the browser holds the sound back means "yes, sound".
    const next = blocked ? true : !on;
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off');
    } catch {
      // Private mode: it just won't be remembered.
    }
    setOn(next);
    const a = next ? context() : null;
    if (a) void a.resume().then(() => sound(a, { name: 'join' }), () => {});
  }, [on, blocked]);

  const play = useCallback(
    (cue: Cue) => {
      // Never into a stopped context: they'd all go off together when it starts.
      if (on && audio?.state === 'running') sound(audio, cue);
    },
    [on],
  );
  return { on, blocked, toggle, play };
}

/** One note: a frequency, held for `dur` seconds, starting `at` seconds from now. */
function tone(a: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'triangle', slide?: number) {
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** Radio static, swept up through the stations. */
function hiss(a: AudioContext, dur: number, gain: number) {
  const buffer = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buffer;
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 4;
  band.frequency.setValueAtTime(400, a.currentTime);
  band.frequency.exponentialRampToValueAtTime(3200, a.currentTime + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.linearRampToValueAtTime(0.0001, a.currentTime + dur);
  src.connect(band).connect(g).connect(a.destination);
  src.start();
}

/** How long the needles are up before the signal shows (styles.css, `.tuned-reveal`), in seconds. */
const REVEAL_WAIT = 1.2;

function sound(a: AudioContext, cue: Cue): void {
  const run = (notes: number[], at: number, step: number, dur: number, gain: number) => notes.forEach((f, i) => tone(a, f, at + i * step, dur, gain));
  switch (cue.name) {
    case 'join':
      return run([523.3, 784], 0, 0.09, 0.25, 0.14);
    case 'start':
      hiss(a, 0.7, 0.2);
      return run([392, 523.3, 659.3], 0.35, 0.12, 0.4, 0.15);
    case 'climb':
      tone(a, 300, 0, 0.35, 0.16, 'triangle', 420 + 500 * cue.share);
      if (cue.share >= 1) run([784, 1046.5, 1318.5], 0.3, 0.08, 0.35, 0.14);
      return;
    case 'clue':
      hiss(a, 0.4, 0.15);
      return run([659.3, 880], 0.25, 0.14, 0.5, 0.16);
    case 'lock':
      return run([330 + 330 * cue.share, 440 + 440 * cue.share], 0, 0.06, 0.16, 0.16);
    case 'reveal':
    case 'bullseye':
      hiss(a, REVEAL_WAIT, 0.3);
      tone(a, 160, 0, REVEAL_WAIT, 0.14, 'sawtooth', 640);
      if (cue.name === 'reveal') return run([392, 523.3, 659.3], REVEAL_WAIT, 0.04, 0.9, 0.15);
      return run([523.3, 659.3, 784, 1046.5, 1318.5, 1568], REVEAL_WAIT, 0.08, 0.8, 0.15);
    case 'place':
      return run([392, 523.3], 0, 0.05, 0.14, 0.1);
    case 'step':
      tone(a, 110, 0, 0.5, 0.22, 'triangle', 55);
      return run([392, 493.9, 587.3], 0.15, 0.09, 0.4, 0.15);
    case 'drum':
      // A roll that swells until the winner comes up.
      for (let i = 0; i < 28; i++) tone(a, i % 2 ? 105 : 95, i * 0.055, 0.09, 0.06 + i * 0.007, 'triangle', 60);
      return;
    case 'win':
      return run([392, 523.3, 659.3, 784, 659.3, 784, 1046.5], 0, 0.14, 0.6, 0.17);
    case 'tick':
      return tone(a, 1000, 0, 0.06, 0.1, 'square');
    case 'tock':
      return tone(a, 1500, 0, 0.14, 0.14, 'square');
  }
}
