/**
 * Wordwood's sounds, made on the fly with Web Audio (no sound files): a soft tick as a
 * drag crosses each letter, a two-note chime for each word found (a little higher with
 * every word), a low hum for a miss, and a rising run when the grid is done. Sound
 * starts on the first touch, as browsers ask, and only while it's switched on.
 */
import { loadSound } from './storage';

/** A major scale from C5, for the chimes to climb. */
const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1396.91, 1567.98];

export function wordwoodSounds() {
  let ctx: AudioContext | null = null;
  let lastTick = 0;

  function audio(): AudioContext | null {
    if (!loadSound()) return null;
    if (!ctx) {
      try {
        ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  }

  function tone(freq: number, length: number, loud: number, delay = 0, type: OscillatorType = 'sine') {
    const a = audio();
    if (!a) return;
    const now = a.currentTime + delay;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(loud, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(g).connect(a.destination);
    osc.start(now);
    osc.stop(now + length + 0.05);
  }

  return {
    /** Wakes the audio up; call it from a touch. */
    wake() {
      audio();
    },
    /** A drag reached another letter. */
    tick(step: number) {
      const now = performance.now();
      if (now - lastTick < 35) return;
      lastTick = now;
      tone(380 + Math.min(step, 12) * 28, 0.05, 0.03, 0, 'triangle');
    },
    /** A word found: the nth of the round chimes a step higher. */
    found(nth: number) {
      const base = SCALE[nth % (SCALE.length - 4)]!;
      tone(base, 0.22, 0.09);
      tone(base * 1.5, 0.3, 0.07, 0.08);
    },
    /** A line that isn't one of the words. */
    miss() {
      tone(180, 0.16, 0.05, 0, 'triangle');
    },
    hint() {
      tone(880, 0.18, 0.05);
      tone(1174.66, 0.22, 0.04, 0.09);
    },
    /** The last word: a rising run. */
    done() {
      [0, 2, 4, 7, 9, 11].forEach((s, i) => tone(SCALE[s]!, 0.35, 0.07, i * 0.09));
    },
  };
}
