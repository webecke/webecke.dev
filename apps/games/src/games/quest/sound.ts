/**
 * Webecke Quest's sounds, for its TV, all made on the page (nothing downloaded): the die
 * rattling, a hop for every space a goat climbs, marbles clinking in, thorns, a power-up's
 * sparkle, a fanfare for a Box, a drum roll into a duel, a chime for each round, a clock's
 * alerts as it runs out (a double beep at 10 seconds, a beep a second for the last 5 and a
 * buzz at 0: `playCountdown`, timed by countdown.ts), the minigame wheel's ticks and its
 * ding, and a cheer at the end. On until someone turns them off: Quest is only ever on a
 * party room's TV, so its Sound button is the TV's own mute (src/sound.ts). They play
 * through the page's effects bus, at the room's levels.
 *
 * A sound known ahead is asked for with `inMs`, how long until it should be heard: it's put
 * on the audio clock early, so it's heard as the picture shows it (ahead.ts). A note starts
 * at full in 3 ms (`ATTACK`): no wait at its front, and no click.
 *
 * Browsers keep a page silent until someone has clicked or pressed a key on it, so
 * `useSound` says when it's `blocked`; the first click or key anywhere starts it
 * (src/sound.ts).
 */
import { effectsOut, playing, soundOn, useSoundButton, type SoundButtonState } from '../../sound';
import { LATE_MS, soundIn, type Cancel } from './ahead';
import { kindOf, type Mark } from './countdown';

const KEY = 'games:quest:v1:sound';

export type Cue = 'roll' | 'land' | 'hop' | 'marbles' | 'thorns' | 'item' | 'box' | 'nobox' | 'surprise' | 'duel' | 'round' | 'go' | 'payout' | 'win' | 'turn';

const wanted = () => soundOn(KEY);

/** Where a sound plays: the context, the gain it goes out through, and when it starts on the context's clock. */
interface Voice {
  a: BaseAudioContext;
  out: AudioNode;
  t0: number;
}

/** How long a note takes to come up to full, seconds. A slower one is heard late; none at all clicks. */
const ATTACK = 0.003;

/** One note: a frequency (sliding to `to`), from `at` seconds from now, for `dur`. */
function tone({ a, out, t0 }: Voice, f: number, at: number, dur: number, { type = 'triangle', gain = 0.18, to }: { type?: OscillatorType; gain?: number; to?: number } = {}) {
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

/** A burst of noise through a band filter: rattles, thuds and drums. */
function noise({ a, out, t0 }: Voice, at: number, dur: number, { freq = 2000, q = 1, gain = 0.25 }: { freq?: number; q?: number; gain?: number } = {}) {
  const t = t0 + at;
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

function play(s: Voice, cue: Cue) {
  switch (cue) {
    case 'roll':
      // The die rattling in a cup: the first knock at once, the rest a little uneven.
      for (let i = 0; i < 9; i++) noise(s, i * 0.07 + (i && Math.random() * 0.03), 0.05, { freq: 2500 + Math.random() * 1500, q: 4, gain: 0.35 });
      break;
    case 'land':
      noise(s, 0, 0.12, { freq: 900, q: 2, gain: 0.5 });
      tone(s, 180, 0, 0.12, { type: 'sine', gain: 0.3, to: 90 });
      break;
    case 'hop':
      tone(s, 420 + Math.random() * 60, 0, 0.12, { type: 'square', gain: 0.05, to: 760 });
      break;
    case 'marbles':
      // Marbles clinking into a purse.
      [0, 0.07, 0.15, 0.2].forEach((t, i) => tone(s, 2400 + i * 260, t, 0.18, { type: 'sine', gain: 0.12 }));
      break;
    case 'thorns':
      tone(s, 330, 0, 0.25, { type: 'sawtooth', gain: 0.08, to: 140 });
      noise(s, 0, 0.15, { freq: 4000, q: 1, gain: 0.15 });
      break;
    case 'item':
      [C5, E5, G5, C6].forEach((f, i) => tone(s, f, i * 0.06, 0.25, { gain: 0.12 }));
      break;
    case 'box':
      // A fanfare: a rising arpeggio, then a held chord.
      [C5, E5, G5].forEach((f, i) => tone(s, f, i * 0.12, 0.18, { type: 'square', gain: 0.07 }));
      [C5, E5, G5, C6].forEach((f) => tone(s, f, 0.4, 1.1, { type: 'sawtooth', gain: 0.05 }));
      noise(s, 0.4, 0.5, { freq: 6000, q: 0.5, gain: 0.08 });
      break;
    case 'nobox':
      [G5, E5, C5].forEach((f, i) => tone(s, f / 2, i * 0.18, 0.3, { type: 'triangle', gain: 0.12 }));
      break;
    case 'surprise':
      for (let i = 0; i < 6; i++) tone(s, 900 + i * 180, i * 0.05, 0.12, { type: 'sine', gain: 0.1 });
      break;
    case 'duel':
      for (let i = 0; i < 14; i++) noise(s, i * 0.05, 0.06, { freq: 220, q: 1.5, gain: 0.4 + i * 0.03 });
      tone(s, 98, 0.72, 0.6, { type: 'sawtooth', gain: 0.12 });
      break;
    case 'round':
      [G5, C6].forEach((f, i) => tone(s, f, i * 0.16, 0.7, { type: 'sine', gain: 0.16 }));
      break;
    case 'turn':
      tone(s, E5, 0, 0.15, { type: 'sine', gain: 0.1 });
      tone(s, G5, 0.1, 0.2, { type: 'sine', gain: 0.1 });
      break;
    case 'go':
      tone(s, 880, 0, 0.35, { type: 'square', gain: 0.1 });
      break;
    case 'payout':
      for (let i = 0; i < 10; i++) tone(s, 2000 + Math.random() * 1400, i * 0.05, 0.12, { type: 'sine', gain: 0.07 });
      break;
    case 'win':
      [C5, E5, G5, C6, G5, C6].forEach((f, i) => tone(s, f, i * 0.14, i === 5 ? 1.2 : 0.2, { type: 'square', gain: 0.07 }));
      for (let i = 0; i < 20; i++) noise(s, 0.8 + i * 0.04, 0.06, { freq: 3000 + Math.random() * 3000, q: 2, gain: 0.1 });
      break;
  }
}

/**
 * A minigame's own note on the TV (Copycat's marbles): `f` hertz for `dur` seconds, a
 * glassy tone with a softer one an octave up. Only when sound is on and the page may play
 * (the TV's sound button, `useSound`, owns both); otherwise nothing.
 */
export function playNote(f: number, dur: number, { gain = 0.16, inMs = 0 }: { gain?: number; inMs?: number } = {}): Cancel {
  return sounding(inMs, (s) => {
    tone(s, f, 0, dur, { type: 'triangle', gain });
    tone(s, f * 2, 0, dur * 0.7, { type: 'sine', gain: gain * 0.35 });
  });
}

/**
 * Makes a sound heard `inMs` from now (at once by default), if sound is on and the page may
 * play by then. One of a row is dropped when it's `late` ms late.
 */
function sounding(inMs: number, make: (s: Voice) => void, late?: number): Cancel {
  return soundIn(
    inMs,
    (at) => {
      const a = wanted() ? playing() : null;
      if (!a) return null;
      const out = a.createGain();
      out.gain.value = 0.8;
      out.connect(effectsOut(a));
      make({ a, out, t0: a.currentTime + at });
      return () => out.disconnect();
    },
    late,
  );
}

/**
 * The minigame wheel's peg clicking past the pointer: a short woody tick. `speed` (0 to 1)
 * makes the quick ones lighter and higher, so the ticking sounds like it slows.
 */
export function playWheelTick(speed: number, inMs = 0): Cancel {
  const v = Math.max(0, Math.min(1, speed));
  return sounding(
    inMs,
    (s) => {
      noise(s, 0, 0.03, { freq: 2600 + v * 1600, q: 6, gain: 0.28 - v * 0.12 });
      tone(s, 1100 + v * 500, 0, 0.035, { type: 'square', gain: 0.035 });
    },
    LATE_MS,
  );
}

/** A payout's marble landing in a purse: one clink. */
export function playMarble(inMs = 0): Cancel {
  return sounding(inMs, (s) => tone(s, 2000 + Math.random() * 1400, 0, 0.12, { type: 'sine', gain: 0.07 }), LATE_MS);
}

/** A whole payout at once, for people who reduce motion: a handful of clinks. */
export function playPayout(): Cancel {
  return sounding(0, (s) => play(s, 'payout'));
}

/** The wheel lands: a bright bell, a chord under it and a sparkle. */
export function playWheelDing(inMs = 0): Cancel {
  return sounding(inMs, ding);
}

function ding(s: Voice) {
  tone(s, C6, 0, 1.6, { type: 'sine', gain: 0.2 });
  tone(s, C6 * 2.76, 0, 0.7, { type: 'sine', gain: 0.05 });
  tone(s, C6 * 5.4, 0, 0.3, { type: 'sine', gain: 0.025 });
  [C5, E5, G5].forEach((f) => tone(s, f, 0.05, 1.2, { type: 'triangle', gain: 0.06 }));
  for (let i = 0; i < 8; i++) tone(s, 2600 + i * 240, 0.12 + i * 0.04, 0.12, { type: 'sine', gain: 0.04 });
}

/**
 * A countdown's alert on the TV (`Mark` in countdown.ts): at 10 seconds a clear double beep;
 * each of the last 5 a beep, higher and a little louder as it gets closer; at 0 a short buzz.
 */
export function playCountdown(m: Mark, inMs = 0): Cancel {
  return sounding(inMs, (s) => countdown(s, m));
}

function countdown(s: Voice, m: Mark) {
  const kind = kindOf(m);
  if (kind === 'ten') {
    for (const at of [0, 0.2]) {
      tone(s, 880, at, 0.13, { type: 'square', gain: 0.07 });
      tone(s, 1760, at, 0.1, { type: 'sine', gain: 0.05 });
    }
  } else if (kind === 'end') {
    tone(s, 196, 0, 0.45, { type: 'sawtooth', gain: 0.09, to: 165 });
    tone(s, 98, 0, 0.45, { type: 'square', gain: 0.05 });
  } else {
    // 5 is G5; each second after it a whole tone higher, up to D6 at 1.
    const f = G5 * 2 ** ((5 - m) / 6);
    tone(s, f, 0, 0.11, { type: 'square', gain: 0.05 + (5 - m) * 0.008 });
    tone(s, f * 2, 0, 0.07, { type: 'sine', gain: 0.04 });
  }
}

/** A low thud: someone's out. */
export function playMiss(): Cancel {
  return sounding(0, (s) => tone(s, 160, 0, 0.22, { type: 'sawtooth', gain: 0.06, to: 80 }));
}

export interface Sound extends SoundButtonState {
  /** Plays a cue: at once, or to be heard `inMs` from now. */
  play: (cue: Cue, inMs?: number) => Cancel;
}

const chime = () => void sounding(0, (s) => play(s, 'turn'));

/** A walk's hops come in a row; every other cue plays however late the page is. */
const cue = (c: Cue, inMs = 0): Cancel => sounding(inMs, (s) => play(s, c), c === 'hop' && inMs > 0 ? LATE_MS : undefined);

export function useSound(): Sound {
  const { on, blocked, toggle } = useSoundButton(KEY, true, chime);
  return { on, blocked, toggle, play: cue };
}
