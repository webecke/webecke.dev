/**
 * The page's one AudioContext and its mix (src/sound.ts runs one of these), written to the
 * context's shape alone so tests can drive it with a fake one (tests/sound.test.ts).
 *
 * Safari, the TV's browser, is the hard one. What this does about it:
 * - **Resume inside the press.** `unlock()` runs synchronously in a click, a key, a mouse
 *   button or a lifted finger (src/sound.ts listens for them) and resumes the context
 *   there: Safari only lets a page start sound inside a gesture.
 * - **A context made inside the press.** One made when the page opened, outside any press,
 *   Safari may keep suspended whatever resume() is asked later. So the first press on a
 *   context that has never played closes it and makes a new one, there in the press
 *   (`pressPlan`), and so does a press after one that failed to resume, and a press on a
 *   context that's closed or stood still. The mix is built again, and whatever holds nodes
 *   on the old one (the music) hears it through `onFresh`.
 * - **`interrupted`.** WebKit has a state beyond `suspended` (another app took the sound,
 *   the Mac slept). Anything but `running` counts as blocked: the TV says so, and the next
 *   press starts it.
 * - **Coming back by itself.** When the page is shown again or gets focus back (`wake`),
 *   it tries to resume: Safari allows that once someone has pressed on the page.
 * - **Running, but silent.** WebKit can leave a context `running` with its clock stood
 *   still after focus, tab and audio route changes. `tick()` notices (`clockStalled`), that
 *   counts as blocked, and the next press makes a fresh one.
 * - **The chime** plays once the press's resume() resolves, even if `state` hasn't said
 *   `running` yet (`live()`).
 * - iPhones and iPads: in the press, `navigator.audioSession.type = 'playback'` (Safari
 *   16.4 and up) so the silent switch doesn't mute the game, and one silent sample
 *   played, the old iOS unlock. Harmless elsewhere.
 */
import { clockStalled, pressPlan, type Tick } from './soundPress';

/** As much of an AudioParam as the mix uses. */
export interface ParamLike {
  value: number;
  cancelScheduledValues(t: number): unknown;
  setValueAtTime(v: number, t: number): unknown;
  setTargetAtTime(v: number, t: number, c: number): unknown;
}
export interface GainLike {
  gain: ParamLike;
  connect(to: never): unknown;
}
/** As much of an AudioContext as this uses. */
export interface ContextLike {
  readonly state: string;
  readonly currentTime: number;
  readonly sampleRate: number;
  /** Seconds, where the browser says (Safari has `outputLatency` from 18.4). */
  readonly baseLatency?: number;
  readonly outputLatency?: number;
  readonly destination: unknown;
  resume(): Promise<void>;
  close(): Promise<void>;
  createGain(): GainLike;
  createBuffer(channels: number, length: number, rate: number): unknown;
  createBufferSource(): { buffer: unknown; connect(to: never): unknown; start(when?: number): void };
  addEventListener(type: 'statechange', fn: () => void): void;
  removeEventListener(type: 'statechange', fn: () => void): void;
}

export type Gains = { master: number; music: number; effects: number };

export interface EngineDeps<C extends ContextLike> {
  /** A new context (AudioContext, or webkitAudioContext in old Safari), or null where there's none. */
  make: () => C | null;
  /** `navigator.audioSession`, where there is one (iOS and iPadOS Safari). */
  session?: () => { type: string } | undefined;
  /** The wall clock, ms. */
  now: () => number;
}

/** A level change glides this fast (a time constant: most of the way in a tenth of a second). */
const GLIDE_S = 0.03;
/** How many state changes the debug readout keeps. */
const HISTORY = 12;

/**
 * The most of the reported delay made up for, in seconds: people hardly notice a sound this
 * much before its picture, but they do much more. The report can't be trusted past that:
 * over AirPlay a Mac may give a long one while the picture is held back too, and taking all
 * of it off would play every sound early.
 */
export const MAX_DELAY_S = 0.045;
/** A frame takes about this long to be drawn and shown after its moment, seconds: a sound needn't beat it. */
export const PICTURE_S = 0.02;

/** What the browser says it takes from the context's clock to the speakers, in seconds: what it doesn't say, or can't be, counts as 0. */
export function outputDelay(c: Pick<ContextLike, 'baseLatency' | 'outputLatency'>): number {
  const ok = (x: number | undefined) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : 0);
  return ok(c.baseLatency) + ok(c.outputLatency);
}

/** How far ahead of its moment to start a sound that's known in advance: the reported delay (up to `MAX_DELAY_S`), less the picture's own. */
export const outputLead = (c: Pick<ContextLike, 'baseLatency' | 'outputLatency'>): number => Math.max(0, Math.min(MAX_DELAY_S, outputDelay(c)) - PICTURE_S);

export interface SoundDebug {
  state: string;
  sampleRate: number | null;
  currentTime: number | null;
  baseLatency: number | null;
  outputLatency: number | null;
  /** How far ahead sounds known in advance start, seconds. */
  lead: number;
  session: string | null;
  stalled: boolean;
  failed: boolean;
  /** Contexts made so far. */
  made: number;
  history: { at: number; state: string }[];
  lastPress: string | null;
  lastResume: string | null;
}

export class SoundEngine<C extends ContextLike = ContextLike> {
  ctx: C | null = null;
  mix: { master: GainLike; music: GainLike; effects: GainLike } | null = null;
  private made = 0;
  private gains: Gains = { master: 1, music: 1, effects: 1 };
  /** A press tried to resume this context, and it didn't start. */
  private failed = false;
  /** This context has been `running` at some point. */
  private everRan = false;
  /** A press has started this context (made it, or resumed it). */
  private pressed = false;
  /** The last press's resume() resolved, and nothing has said it stopped since. */
  private resumed = false;
  private resumedAt = 0;
  private stalled = false;
  private last: Tick | null = null;
  private history: { at: number; state: string }[] = [];
  private lastPress: string | null = null;
  private lastResume: string | null = null;
  private listeners = new Set<() => void>();
  private fresh = new Set<(ctx: C) => void>();

  constructor(private deps: EngineDeps<C>) {}

  /** The context, made the first time it's asked for. */
  context(): C | null {
    if (!this.ctx) this.replace();
    return this.ctx;
  }

  /** The context to play into now, or null while sound can't be heard (notes put into a stopped one would all go off together later). */
  live(): C | null {
    const c = this.ctx;
    if (!c || this.stalled) return null;
    return c.state === 'running' || (this.resumed && c.state !== 'closed') ? c : null;
  }

  /** How far ahead of its moment to start a sound that's known in advance, in seconds (`outputLead`). */
  lead(): number {
    return this.ctx ? outputLead(this.ctx) : 0;
  }

  /** Sound can't be heard yet: the browser holds it back, or the context has stood still. */
  blocked(): boolean {
    return !this.live();
  }

  /** Hears every change of state (and a fresh context). Returns the unsubscribe. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** Hears a fresh context taking the old one's place. */
  onFresh(fn: (ctx: C) => void): () => void {
    this.fresh.add(fn);
    return () => void this.fresh.delete(fn);
  }

  /** The mix's gains, gliding there (or at once). */
  setGains(g: Gains, glide = true): void {
    this.gains = g;
    const c = this.ctx;
    if (!c || !this.mix) return;
    const t = c.currentTime;
    for (const bus of ['master', 'music', 'effects'] as const) {
      const p = this.mix[bus].gain;
      p.cancelScheduledValues(t);
      if (glide) p.setTargetAtTime(g[bus], t, GLIDE_S);
      else p.setValueAtTime(g[bus], t);
    }
  }

  /**
   * In a press (`type`: click, keydown…): whatever it takes to start sound, synchronously,
   * as Safari asks. Resolves true once it plays.
   */
  unlock(type = 'press'): Promise<boolean> {
    this.lastPress = type;
    const plan = pressPlan({ state: this.ctx?.state ?? null, stalled: this.stalled, failed: this.failed, everRan: this.everRan, pressed: this.pressed });
    if (plan === 'none') return Promise.resolve(true);
    if (plan === 'fresh') this.replace();
    const c = this.ctx;
    if (!c) return Promise.resolve(false);
    this.pressed = true;
    try {
      const s = this.deps.session?.();
      if (s && s.type !== 'playback') s.type = 'playback';
    } catch {
      // Not allowed here: the silent switch may mute it, that's all.
    }
    let resumed: Promise<void>;
    try {
      resumed = c.resume();
    } catch (e) {
      resumed = Promise.reject(e);
    }
    try {
      // One silent sample, played in the press: older iOS starts sound only this way.
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, 22050);
      src.connect(c.destination as never);
      src.start(0);
    } catch {
      // A context that won't take it: the resume above is what counts.
    }
    this.last = null;
    this.lastResume = 'waiting';
    this.emit();
    return resumed.then(
      () => this.settled(c, null),
      (e: unknown) => this.settled(c, e),
    );
  }

  private settled(c: C, error: unknown): boolean {
    if (c !== this.ctx) return false;
    this.lastResume = error === null ? `resolved (${c.state})` : `rejected: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
    this.resumed = error === null && c.state !== 'closed';
    this.resumedAt = this.deps.now();
    this.failed = !this.resumed;
    if (this.resumed) this.everRan = true;
    this.emit();
    return this.resumed;
  }

  /** Without a press (the page opened, shown again, or focus back): try to resume. Safari allows it once someone has pressed on the page. */
  wake(): void {
    const c = this.ctx;
    this.last = null;
    if (!c || c.state === 'running' || c.state === 'closed') return;
    try {
      void c.resume().then(
        () => this.emit(),
        () => this.emit(),
      );
    } catch {
      // It'll wait for a press.
    }
  }

  /** A look at the clock (every second or so while the page is shown): has a running context stood still? */
  tick(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') {
      this.last = null;
      // Its resume() said yes, but it never got going: blocked, and the next press makes a fresh one.
      if (c && this.resumed && this.deps.now() - this.resumedAt > 1500) {
        this.resumed = false;
        this.failed = true;
        this.emit();
      }
      return;
    }
    const now: Tick = { wall: this.deps.now(), audio: c.currentTime };
    if (!this.last) {
      this.last = now;
      return;
    }
    if (now.wall - this.last.wall < 1000) return;
    const was = this.stalled;
    this.stalled = clockStalled(this.last, now);
    this.last = now;
    if (was !== this.stalled) this.emit();
  }

  /** The page was hidden: its clock may stand still meanwhile, and that's fine. */
  hidden(): void {
    this.last = null;
  }

  /** What the browser reports, for the `?sounddebug` readout. */
  debug(): SoundDebug {
    let session: string | null = null;
    try {
      session = this.deps.session?.()?.type ?? null;
    } catch {
      session = null;
    }
    const c = this.ctx;
    return {
      state: c?.state ?? 'none',
      sampleRate: c?.sampleRate ?? null,
      currentTime: c?.currentTime ?? null,
      baseLatency: c?.baseLatency ?? null,
      outputLatency: c?.outputLatency ?? null,
      lead: this.lead(),
      session,
      stalled: this.stalled,
      failed: this.failed,
      made: this.made,
      history: [...this.history],
      lastPress: this.lastPress,
      lastResume: this.lastResume,
    };
  }

  /** Closes the context there is (if any) and makes a new one, with the mix built again. */
  private replace(): void {
    const old = this.ctx;
    if (old) {
      old.removeEventListener('statechange', this.changed);
      try {
        void old.close().catch(() => {});
      } catch {
        // Already gone.
      }
    }
    let c: C | null = null;
    try {
      c = this.deps.make();
    } catch {
      c = null;
    }
    this.ctx = c;
    this.mix = null;
    this.failed = false;
    this.stalled = false;
    this.everRan = false;
    this.pressed = false;
    this.resumed = false;
    this.last = null;
    if (!c) return;
    this.made++;
    const master = c.createGain();
    const music = c.createGain();
    const effects = c.createGain();
    music.connect(master as never);
    effects.connect(master as never);
    master.connect(c.destination as never);
    this.mix = { master, music, effects };
    this.setGains(this.gains, false);
    c.addEventListener('statechange', this.changed);
    this.note(c.state);
    if (old) for (const fn of [...this.fresh]) fn(c);
    this.emit();
  }

  private note(state: string) {
    this.history = [...this.history, { at: this.deps.now(), state }].slice(-HISTORY);
  }

  private changed = () => {
    const c = this.ctx;
    if (c) {
      this.note(c.state);
      if (c.state === 'running') this.everRan = true;
      // Suspended or interrupted after it played: blocked until it's back.
      else this.resumed = false;
    }
    this.emit();
  };

  private emit(): void {
    for (const fn of [...this.listeners]) fn();
  }
}

/**
 * Decodes a song, whichever way the browser does it: old Safari only calls back (and
 * returns nothing), newer browsers return a promise too. Either answer settles it.
 */
export function decodeAudio<B>(a: { decodeAudioData(bytes: ArrayBuffer, ok?: (b: B) => void, bad?: (e: unknown) => void): Promise<B> | void }, bytes: ArrayBuffer): Promise<B> {
  return new Promise((resolve, reject) => {
    try {
      const p = a.decodeAudioData(bytes, resolve, (e) => reject(e ?? new Error('That song wouldn’t decode.')));
      if (p && typeof (p as Promise<B>).then === 'function') (p as Promise<B>).then(resolve, reject);
    } catch (e) {
      reject(e);
    }
  });
}
