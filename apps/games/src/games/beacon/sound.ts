/**
 * Beacon's sounds, made on the fly with Web Audio (no sound files): a soft pop when a
 * shade goes out (no more than a few a second), a deep whoomp for Flare, a thud when the
 * beacon is hit, a bell for each new wave, and a falling tone when the light goes out.
 * Sound starts on the first tap, as browsers ask.
 */
export function beaconSounds() {
  let ctx: AudioContext | null = null;
  let lastPop = 0;
  let lastThud = 0;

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
    /** Wakes the audio up; call it from a tap. */
    wake() {
      audio();
    },
    pop() {
      const now = performance.now();
      if (now - lastPop < 70) return;
      lastPop = now;
      tone('sine', 520 + Math.random() * 200, 900, 0.08, 0.05);
    },
    flare() {
      tone('sine', 140, 40, 0.6, 0.25);
      tone('triangle', 900, 300, 0.4, 0.06);
    },
    thud() {
      const now = performance.now();
      if (now - lastThud < 250) return;
      lastThud = now;
      tone('triangle', 160, 60, 0.18, 0.12);
    },
    wave() {
      tone('sine', 660, 660, 0.5, 0.08);
      tone('sine', 990, 990, 0.6, 0.05, 0.12);
    },
    over() {
      tone('sawtooth', 300, 50, 1.4, 0.08);
    },
  };
}
