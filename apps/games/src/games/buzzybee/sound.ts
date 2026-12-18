/**
 * Buzzy Bee's little sounds, made on the fly with Web Audio (no sound files): a soft
 * buzzy flap, a happy chime for each trunk, and a gentle bonk. The sound starts on the
 * first tap, as browsers ask.
 */
export function beeSounds() {
  let ctx: AudioContext | null = null;

  function audio(): AudioContext | null {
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

  function tone(type: OscillatorType, from: number, to: number, length: number, loud: number, delay = 0) {
    const a = audio();
    if (!a) return;
    const now = a.currentTime + delay;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + length);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(loud, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(g).connect(a.destination);
    osc.start(now);
    osc.stop(now + length + 0.05);
  }

  return {
    flap() {
      tone('sawtooth', 180, 320, 0.09, 0.05);
    },
    score() {
      tone('sine', 880, 880, 0.12, 0.12);
      tone('sine', 1318, 1318, 0.18, 0.1, 0.08);
    },
    bonk() {
      tone('triangle', 300, 90, 0.3, 0.18);
    },
  };
}
