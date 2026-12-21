/**
 * Rang Riot's sounds, made on the fly with Web Audio (no sound files): a whoosh for a
 * throw, a click for a catch, a pop for a knock-out, a shimmer through a portal, a chime
 * for a power-up, a thud for a crate, and a little fanfare for a round. Sound starts on
 * the first tap or key, as browsers ask, and can be turned off (kept on this device).
 */
import type { RiotEvent } from '../../../shared/rangriot/rules';

const KEY = 'games:rangriot:v1:sound';

export function soundOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // No storage: it just won't be remembered.
  }
}

export function riotSounds() {
  let ctx: AudioContext | null = null;
  let last = new Map<string, number>();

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

  function noise(length: number, loud: number, from: number, to: number) {
    const a = audio();
    if (!a) return;
    const buf = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(from, a.currentTime);
    f.frequency.exponentialRampToValueAtTime(to, a.currentTime + length);
    const g = a.createGain();
    g.gain.value = loud;
    src.connect(f).connect(g).connect(a.destination);
    src.start();
  }

  /** Not the same sound more than once in a moment (six critters throwing at once is a lot). */
  const ok = (k: string, gap = 0.05) => {
    const t = performance.now() / 1000;
    if (t - (last.get(k) ?? 0) < gap) return false;
    last.set(k, t);
    return true;
  };

  return {
    /** Wakes the sound up from a tap or key (browsers need one first). */
    wake() {
      audio();
    },
    play(events: RiotEvent[]) {
      if (!soundOn()) return;
      for (const e of events) {
        if (e.k === 'throw' && ok('throw')) noise(0.22, 0.25, 600 + e.power * 900, 2400);
        else if (e.k === 'catch' && ok('catch')) tone('square', 1200, 1500, 0.05, 0.05);
        else if (e.k === 'swipe' && ok('swipe')) noise(0.1, 0.18, 2000, 900);
        else if (e.k === 'ko') {
          tone('triangle', 520, 90, 0.35, 0.22);
          noise(0.25, 0.3, 900, 200);
        } else if (e.k === 'portal' && ok('portal', 0.1)) tone('sine', 400, 1400, 0.18, 0.08);
        else if (e.k === 'power') {
          tone('sine', 784, 784, 0.1, 0.1);
          tone('sine', 1175, 1175, 0.16, 0.09, 0.07);
        } else if (e.k === 'crate' && ok('crate')) noise(0.18, 0.35, 300, 120);
        else if ((e.k === 'deflect' || e.k === 'clash') && ok('clink')) tone('square', 1800, 900, 0.08, 0.06);
        else if (e.k === 'fire' && ok('fire')) e.kind === 'bolt' ? tone('sawtooth', 900, 200, 0.16, 0.07) : tone('square', 300, 160, 0.06, 0.06);
        else if (e.k === 'dash' && ok('dash')) noise(0.12, 0.12, 400, 1200);
        else if (e.k === 'shield') tone('sine', 1500, 500, 0.25, 0.1);
        else if (e.k === 'go') tone('square', 880, 880, 0.18, 0.08);
        else if (e.k === 'crumble' && ok('crumble', 0.5)) noise(0.4, 0.2, 200, 60);
        else if (e.k === 'round' || e.k === 'over') {
          [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.18, 0.12, i * 0.1));
          if (e.k === 'over') tone('triangle', 1047, 1047, 0.4, 0.12, 0.3);
        }
      }
    },
    stop() {
      void ctx?.close();
      ctx = null;
      last = new Map();
    },
  };
}
