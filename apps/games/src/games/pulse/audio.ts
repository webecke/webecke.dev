/**
 * Pulse's sound: a little synthesizer that plays a song's notes (shared/pulse/songs.ts),
 * and the clock the game keeps time by.
 *
 * Each song is played once, ahead of time, into a sound buffer (an OfflineAudioContext
 * renders it in a second or two), so it plays back steady whatever the page is doing,
 * and the notes on screen can follow the very sound you hear. Drums are filtered noise
 * and falling sine waves; everything else is plain oscillators. No recordings.
 */
import type { Score } from '../../../shared/pulse/songs';
import { songSeconds } from '../../../shared/pulse/songs';

const RATE = 32000;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface Kit {
  ctx: BaseAudioContext;
  out: AudioNode;
  echo: AudioNode;
  noise: AudioBuffer;
}

function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  // A fixed seed, so a song sounds the same every time.
  let s = 12345;
  for (let i = 0; i < d.length; i++) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    d[i] = (s / 0x3fffffff - 1) * 0.9;
  }
  return b;
}

function env(g: GainNode, t: number, peak: number, attack: number, hold: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  if (hold > 0) g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

function kick(k: Kit, t: number) {
  const o = k.ctx.createOscillator();
  const g = k.ctx.createGain();
  o.frequency.setValueAtTime(160, t);
  o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
  env(g, t, 0.95, 0.003, 0, 0.3);
  o.connect(g).connect(k.out);
  o.start(t);
  o.stop(t + 0.36);
}

function noise(k: Kit, t: number, type: BiquadFilterType, freq: number, peak: number, release: number, dest: AudioNode = k.out) {
  const s = k.ctx.createBufferSource();
  s.buffer = k.noise;
  const f = k.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = k.ctx.createGain();
  env(g, t, peak, 0.002, 0, release);
  s.connect(f).connect(g).connect(dest);
  s.start(t, (t * 0.731) % 0.5);
  s.stop(t + release + 0.05);
}

function snare(k: Kit, t: number) {
  noise(k, t, 'highpass', 1300, 0.42, 0.17);
  const o = k.ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(220, t);
  o.frequency.exponentialRampToValueAtTime(160, t + 0.08);
  const g = k.ctx.createGain();
  env(g, t, 0.32, 0.002, 0, 0.09);
  o.connect(g).connect(k.out);
  o.start(t);
  o.stop(t + 0.12);
}

function tone(k: Kit, t: number, midi: number, dur: number, type: OscillatorType, peak: number, cutoff: number, opts: { detune?: number; attack?: number; release?: number; send?: boolean; vibrato?: boolean } = {}) {
  const attack = opts.attack ?? 0.006;
  const release = opts.release ?? 0.08;
  const f = k.ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(cutoff * 1.6, t);
  f.frequency.exponentialRampToValueAtTime(cutoff, t + Math.min(0.25, dur));
  f.Q.value = 2;
  const g = k.ctx.createGain();
  env(g, t, peak, attack, Math.max(0, dur - attack), release);
  f.connect(g).connect(k.out);
  if (opts.send) g.connect(k.echo);
  const end = t + attack + Math.max(0, dur - attack) + release + 0.02;
  const cents = opts.detune ? [-opts.detune, opts.detune] : [0];
  for (const c of cents) {
    const o = k.ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz(midi);
    o.detune.value = c;
    if (opts.vibrato && dur > 0.35) {
      const lfo = k.ctx.createOscillator();
      lfo.frequency.value = 5.5;
      const depth = k.ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(0, t + 0.2);
      depth.gain.linearRampToValueAtTime(9, t + 0.45);
      lfo.connect(depth).connect(o.detune);
      lfo.start(t);
      lfo.stop(end);
    }
    o.connect(f);
    o.start(t);
    o.stop(end);
  }
}

/** Plays a song's notes into a sound buffer, from the song's first step (time 0). */
export async function renderSong(score: Score): Promise<AudioBuffer> {
  const seconds = songSeconds(score) + 1.5;
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.2;
  const master = ctx.createGain();
  master.gain.value = 0.8;
  const bus = ctx.createGain();
  bus.gain.value = 0.7;
  bus.connect(comp).connect(master).connect(ctx.destination);
  // The lead's echo: a delay fed back into itself, panned a little apart.
  const { song, stepSec } = score;
  const beat = stepSec * 4;
  const echoIn = ctx.createGain();
  echoIn.gain.value = song.sound.echo ? 0.3 : 0;
  const delay = ctx.createDelay(2);
  delay.delayTime.value = Math.max(0.05, song.sound.echo * beat);
  const fb = ctx.createGain();
  fb.gain.value = 0.35;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 2400;
  const pan = ctx.createStereoPanner();
  pan.pan.value = 0.35;
  echoIn.connect(delay).connect(damp).connect(fb).connect(delay);
  damp.connect(pan).connect(bus);
  const k: Kit = { ctx, out: bus, echo: echoIn, noise: noiseBuffer(ctx) };
  const at = (step: number) => step * stepSec;

  for (const s of score.kicks) kick(k, at(s.step));
  for (const s of score.snares) snare(k, at(s.step));
  for (const h of score.hats) noise(k, at(h.step), 'highpass', 7800, h.open ? 0.09 : 0.08, h.open ? 0.22 : 0.035);
  for (const c of score.crashes) noise(k, at(c), 'highpass', 4200, 0.16, 1.5);
  for (const b of score.bass) tone(k, at(b.step), b.midi, b.length * stepSec * 0.92, song.sound.bass, 0.3, 520);
  for (const m of score.melody) tone(k, at(m.step), m.midi, m.length * stepSec * 0.9, song.sound.lead, 0.13, song.sound.bright, { detune: 7, send: true, vibrato: true });
  for (const p of score.pads) for (const n of p.notes) tone(k, at(p.step), n, p.length * stepSec, 'sawtooth', 0.035, 1200, { detune: 10, attack: 0.25, release: 0.5 });
  for (const a of score.arps) tone(k, at(a.step), a.midi, stepSec * 0.5, 'triangle', 0.05, 3000, { release: 0.1 });

  return ctx.startRendering();
}

const rendered = new Map<string, Promise<AudioBuffer>>();

/** A song's sound, played once and kept for the rest of the visit. */
export function songBuffer(score: Score): Promise<AudioBuffer> {
  let p = rendered.get(score.song.id);
  if (!p) {
    p = renderSong(score);
    p.catch(() => rendered.delete(score.song.id));
    rendered.set(score.song.id, p);
  }
  return p;
}

let shared: AudioContext | null = null;

/**
 * The page's one AudioContext, made (or woken) on a tap or a key, as browsers ask. On an
 * iPhone it asks to play even with the silent switch on, where Safari lets it.
 */
export async function audioContext(): Promise<AudioContext> {
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = 'playback';
    } catch {
      // Older Safari: the silent switch mutes it.
    }
  }
  if (!shared || shared.state === 'closed') shared = new AudioContext({ latencyHint: 'interactive' });
  if (shared.state !== 'running') await shared.resume();
  return shared;
}

/**
 * The time the speakers are playing right now, on the AudioContext's clock, at a moment
 * given on the page's clock (`performance.now()`, as events' timeStamps are). Browsers
 * that say when sound reaches the speakers (getOutputTimestamp) get it exact; the others
 * take off the latency they report.
 */
export function heardAt(ctx: AudioContext, perfMs: number = performance.now()): number {
  if (ctx.state !== 'running') return ctx.currentTime;
  const ts = ctx.getOutputTimestamp?.();
  if (ts && ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0 && ts.contextTime > 0) {
    const t = ts.contextTime + (perfMs - ts.performanceTime) / 1000;
    // Never ahead of what's been played out.
    return Math.min(t, ctx.currentTime);
  }
  return ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0) + (perfMs - performance.now()) / 1000;
}

/** A short click: a tick for each note you hit, and the beat when checking your timing. */
export function click(ctx: AudioContext, t: number, strong = false, volume = 0.35) {
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(strong ? 1760 : 1320, t);
  o.frequency.exponentialRampToValueAtTime(strong ? 880 : 660, t + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 0.08);
}

/** A song playing: when its first step sounds, on the AudioContext's clock. */
export interface Playback {
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
  /** The AudioContext's time when the song's time 0 plays. */
  zero: number;
}

/** Starts a song after `leadIn` seconds, from `from` seconds into it. */
export function playSong(ctx: AudioContext, buffer: AudioBuffer, leadIn: number, volume: number, from = 0): Playback {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(ctx.destination);
  const when = ctx.currentTime + leadIn;
  source.start(when, Math.max(0, from));
  const zero = when - Math.max(0, from);
  return { ctx, source, gain, zero };
}

export function stopSong(p: Playback | null) {
  if (!p) return;
  try {
    p.source.stop();
  } catch {
    // Already stopped.
  }
  p.source.disconnect();
  p.gain.disconnect();
}
