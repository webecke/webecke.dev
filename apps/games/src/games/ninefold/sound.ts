/**
 * Ninefold's sounds, made on the fly with Web Audio (no sound files): a soft tap for each
 * number, a lighter one for a note, a low thud for a mistake, a chime when a row, column
 * or box is done (a little higher with each one), and a rising run when the puzzle is
 * solved. Sound starts on the first touch, as browsers ask, and only while it's switched on.
 */
import { loadSound } from './storage';

/** A major scale from C5, for the chimes to climb. */
const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5, 1174.66, 1318.51, 1396.91, 1567.98];

export function ninefoldSounds() {
  let ctx: AudioContext | null = null;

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
    /** A number put in. */
    place() {
      tone(520, 0.07, 0.05, 0, 'triangle');
    },
    /** A note put in or taken out. */
    note() {
      tone(760, 0.04, 0.025, 0, 'triangle');
    },
    erase() {
      tone(300, 0.06, 0.035, 0, 'triangle');
    },
    /** A wrong number. */
    mistake() {
      tone(150, 0.22, 0.07, 0, 'triangle');
      tone(118, 0.26, 0.05, 0.06, 'triangle');
    },
    /** Rows, columns or boxes finished: the nth of the puzzle chimes a step higher. */
    unit(nth: number) {
      const base = SCALE[nth % (SCALE.length - 4)]!;
      tone(base, 0.22, 0.08);
      tone(base * 1.5, 0.3, 0.06, 0.08);
    },
    hint() {
      tone(880, 0.18, 0.05);
      tone(1174.66, 0.22, 0.04, 0.09);
    },
    /** Solved: a rising run. */
    done() {
      [0, 2, 4, 7, 9, 11].forEach((s, i) => tone(SCALE[s]!, 0.35, 0.07, i * 0.09));
    },
  };
}
