/**
 * Whistle Stop's sounds, made on the fly with Web Audio (no sound files): a toot as a train
 * sets off, a rising chuff when it speeds up, a two-note whistle when one is about to go by
 * itself, a ding for each one across, a fanfare for a new track, and a crash.
 */
export function stopSounds() {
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
    g.gain.exponentialRampToValueAtTime(loud, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + length);
    osc.connect(g).connect(a.destination);
    osc.start(now);
    osc.stop(now + length + 0.05);
  }

  return {
    go() {
      tone('triangle', 466, 460, 0.16, 0.06);
      tone('triangle', 587, 580, 0.16, 0.05);
    },
    boost() {
      tone('sawtooth', 180, 520, 0.18, 0.035);
      tone('triangle', 587, 780, 0.2, 0.06);
    },
    urgent() {
      for (const d of [0, 0.16]) {
        tone('square', 880, 870, 0.11, 0.025, d);
        tone('square', 1108, 1100, 0.11, 0.02, d);
      }
    },
    across() {
      tone('sine', 1047, 1047, 0.14, 0.06);
    },
    opened() {
      [523, 659, 784].forEach((f, i) => tone('sine', f, f, 0.18, 0.08, i * 0.09));
    },
    crash() {
      tone('sawtooth', 220, 40, 0.5, 0.12);
      tone('square', 130, 30, 0.6, 0.08, 0.04);
      for (let i = 0; i < 5; i++) tone('square', 900 - i * 130, 300, 0.06, 0.03, 0.05 + i * 0.06);
    },
  };
}
