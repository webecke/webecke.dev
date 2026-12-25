/**
 * Turkey Trot's little sounds, made on the fly with Web Audio (no sound files): a springy
 * hop, a soft thud on landing, a bright two notes every 100 metres, and a wobbly gobble
 * when Fred is hit. The sound starts on the first tap, as browsers ask.
 */
export function trotSounds() {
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
    jump() {
      tone('square', 330, 620, 0.1, 0.04);
    },
    land() {
      tone('triangle', 140, 70, 0.08, 0.08);
    },
    milestone() {
      tone('sine', 784, 784, 0.1, 0.1);
      tone('sine', 1175, 1175, 0.16, 0.09, 0.09);
    },
    hit() {
      // Gobble: a quick wobble down.
      for (let i = 0; i < 4; i++) tone('sawtooth', 420 - i * 40, 300 - i * 40, 0.07, 0.06, i * 0.07);
    },
  };
}
