/**
 * Puppy Patch's little sounds, made with Web Audio: bark bolts, merge chimes,
 * basket pops and a gentle leak. Sound starts on the first tap.
 */
export function pupSounds() {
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
    osc.stop(now + length + 0.04);
  }

  return {
    bark() {
      tone('square', 420, 280, 0.07, 0.04);
    },
    merge() {
      tone('sine', 660, 660, 0.1, 0.1);
      tone('sine', 880, 880, 0.12, 0.09, 0.07);
      tone('sine', 1174, 1174, 0.16, 0.08, 0.14);
    },
    rescue() {
      tone('triangle', 520, 780, 0.18, 0.1);
      tone('sine', 980, 980, 0.2, 0.08, 0.1);
    },
    leak() {
      tone('triangle', 220, 90, 0.22, 0.1);
    },
    summon() {
      tone('sine', 500, 740, 0.12, 0.08);
    },
  };
}
