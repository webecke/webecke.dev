/**
 * Quest's sounds are heard as the picture shows them: set ahead on the audio clock, less the
 * browser's reported delay (src/games/quest/ahead.ts, cueLine.ts, sound.ts), and taken back
 * by a pause or a page that goes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** These use the browser's types, which the tests' typecheck doesn't have: loaded by name, so it doesn't follow them. */
interface Page {
  engine: { ctx: unknown; context(): unknown; unlock(): Promise<boolean> };
  setSoundOn(key: string, on: boolean): void;
  soundAhead(): number;
  playMarble(inMs?: number): () => boolean;
  playNote(f: number, dur: number): () => boolean;
  playCountdown(m: number, inMs?: number): () => boolean;
  CueLine: new (play: (c: string, inMs?: number) => () => unknown) => {
    start(n: number, cue: string | null): void;
    next(n: number, cue: string | null, inMs: number): void;
    later(cue: string, inMs: number): void;
    stop(): void;
  };
}
const page = (path: string) => import(/* @vite-ignore */ path) as Promise<Page>;

/** An AudioContext on the tests' clock that writes down what starts, and when. */
const started: { at: number; f: number; out: { cut: boolean } }[] = [];
const gains: { t: number; v: number; kind: string }[] = [];
let latency = 0;
class FakeCtx {
  state = 'running';
  sampleRate = 48000;
  destination = { cut: false };
  baseLatency = 0;
  get outputLatency() {
    return latency;
  }
  get currentTime() {
    return performance.now() / 1000;
  }
  resume = () => Promise.resolve();
  close = () => Promise.resolve();
  addEventListener() {}
  removeEventListener() {}
  private node(extra: object = {}) {
    const n = { cut: false, to: null as unknown, connect: (m: unknown) => ((n.to = m), m), disconnect: () => void (n.cut = true), ...extra };
    return n;
  }
  private param(kind: string) {
    const set = (v: number, t: number) => void gains.push({ v, t, kind });
    return { value: 1, setValueAtTime: set, linearRampToValueAtTime: set, exponentialRampToValueAtTime: set, setTargetAtTime() {}, cancelScheduledValues() {} };
  }
  createGain() {
    return this.node({ gain: this.param('gain') });
  }
  createBiquadFilter() {
    return this.node({ frequency: this.param('filter'), Q: this.param('q') });
  }
  createBuffer(_: number, n: number) {
    return { getChannelData: () => new Float32Array(n) };
  }
  private source(f: () => number) {
    const n = this.node({
      start: (at = 0) => {
        // Oscillator or noise → its gain (→ or filter → gain) → the sound's own out.
        let o = n as { to?: unknown };
        const path: { to?: unknown; cut?: boolean }[] = [];
        while (o.to) path.push((o = o.to as { to?: unknown }));
        started.push({ at: at * 1000, f: f(), out: path.at(-4) as { cut: boolean } });
      },
      stop() {},
    });
    return n;
  }
  createOscillator() {
    let first = 0;
    const p = this.param('f');
    const n = this.source(() => first);
    return Object.assign(n, { frequency: { ...p, setValueAtTime: (v: number) => void (first ||= v) } });
  }
  createBufferSource() {
    return this.source(() => 0);
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  started.length = 0;
  gains.length = 0;
  latency = 0;
  vi.stubGlobal('window', { AudioContext: FakeCtx });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function load() {
  const { engine } = await page('../src/sound');
  engine.context();
  const { soundAhead } = await page('../src/games/quest/ahead');
  const { CueLine } = await page('../src/games/quest/cueLine');
  const sound = await page('../src/games/quest/sound');
  return { engine, soundAhead, CueLine, sound, ...(await import('../src/party/clock')), ...(await import('../src/games/quest/countdown')) };
}
/** Notes heard (their first frequency) with when, less the start of the test; what was cut before its time isn't. */
const heard = (t0: number) => started.filter((s) => s.out && !s.out.cut).map((s) => Math.round(s.at - t0));

describe('the reported delay', () => {
  it('is what the browser says, capped, and 0 where it says nothing or nonsense', async () => {
    const { outputDelay, outputLead, MAX_DELAY_S, PICTURE_S } = await import('../src/soundEngine');
    expect(outputDelay({ baseLatency: 0.01, outputLatency: 0.02 })).toBeCloseTo(0.03);
    // A frame takes a moment to show too, so only the rest is made up for.
    expect(outputLead({ baseLatency: 0.01, outputLatency: 0.02 })).toBeCloseTo(0.03 - PICTURE_S);
    expect(outputLead({ baseLatency: 0.003 })).toBe(0);
    expect(outputLead({})).toBe(0);
    for (const bad of [NaN, -1, Infinity, undefined]) expect(outputLead({ baseLatency: bad, outputLatency: bad })).toBe(0);
    // AirPlay may say 2 seconds while its picture is held back too: never more than people won't notice.
    expect(outputLead({ baseLatency: 0.003, outputLatency: 2 })).toBeCloseTo(MAX_DELAY_S - PICTURE_S);
    expect(MAX_DELAY_S).toBeLessThanOrEqual(0.045);
  });
});

describe('a sound known ahead', () => {
  it('starts on the audio clock before its moment, for the reported delay', async () => {
    const { sound } = await load();
    latency = 0.03;
    const t0 = performance.now();
    sound.playMarble(1000);
    vi.advanceTimersByTime(800);
    expect(started).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    expect(heard(t0)).toEqual([990]);
  });

  it('is on time even when its timer is late', async () => {
    const { sound } = await load();
    const t0 = performance.now();
    sound.playMarble(1000);
    vi.advanceTimersByTime(900);
    vi.setSystemTime(Date.now() + 50);
    vi.advanceTimersByTime(500);
    expect(heard(t0)).toHaveLength(1);
    expect(heard(t0)[0]).toBeLessThanOrEqual(1000);
  });

  it('waits out a pause, and is taken back by one that comes once it’s set', async () => {
    const { sound, holdScreens } = await load();
    const t0 = performance.now();
    sound.playMarble(1000);
    // Set at 940; paused at 970, before it starts.
    vi.advanceTimersByTime(970);
    expect(started).toHaveLength(1);
    holdScreens(true);
    expect(heard(t0)).toEqual([]);
    vi.advanceTimersByTime(5000);
    expect(heard(t0)).toEqual([]);
    holdScreens(false);
    vi.advanceTimersByTime(100);
    expect(heard(t0)).toEqual([6000]);
  });

  it('doesn’t play once cancelled, or with the sound off', async () => {
    const { sound } = await load();
    const t0 = performance.now();
    const early = sound.playMarble(1000);
    const set = sound.playMarble(200);
    vi.advanceTimersByTime(160);
    expect(early()).toBe(true);
    expect(set()).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(heard(t0)).toEqual([]);
    const { setSoundOn } = await page('../src/sound');
    vi.stubGlobal('localStorage', { getItem: () => 'off', setItem() {} });
    setSoundOn('games:quest:v1:sound', false);
    sound.playMarble(500);
    vi.advanceTimersByTime(1000);
    expect(heard(t0)).toEqual([]);
  });

  it('goes to a fresh context that has taken the old one’s place', async () => {
    const { sound, engine } = await load();
    const t0 = performance.now();
    sound.playMarble(1000);
    const old = engine.ctx;
    (old as unknown as { state: string }).state = 'closed';
    void engine.unlock();
    expect(engine.ctx).not.toBe(old);
    vi.advanceTimersByTime(1100);
    expect(heard(t0)).toEqual([1000]);
  });
});

describe('a note', () => {
  it('is at full within 3 ms', async () => {
    const { sound } = await load();
    const t0 = performance.now() / 1000;
    sound.playNote(660, 0.5);
    const steps = gains.filter((g) => g.kind === 'gain');
    const from = steps.findIndex((g) => g.v === 0);
    expect(from).toBeGreaterThanOrEqual(0);
    const full = steps[from + 1];
    expect(full!.v).toBe(0.16);
    expect(full!.t - t0).toBeLessThanOrEqual(0.0031);
  });
});

describe('a countdown’s beeps', () => {
  it('are heard on their marks', async () => {
    const { followCountdown, MARKS, soundAhead, screenNow, sound } = await load();
    latency = 0.04;
    const t0 = performance.now();
    followCountdown(screenNow() + 3500, 'k', { key: null, low: null }, sound.playCountdown, MARKS, soundAhead);
    vi.advanceTimersByTime(4000);
    // Two notes each: 3, 2, 1 and the buzz, each 20 ms ahead on the audio clock.
    expect([...new Set(heard(t0))]).toEqual([480, 1480, 2480, 3480]);
  });

  it('stop when it’s chosen just before one, and play once across a fresh view', async () => {
    const { followCountdown, MARKS, soundAhead, screenNow, sound } = await load();
    const t0 = performance.now();
    const seen = { key: null, low: null };
    const end = screenNow() + 2500;
    const stop = followCountdown(end, 'k', seen, sound.playCountdown, MARKS, soundAhead);
    vi.advanceTimersByTime(470); // the 2 is set, 30 ms ahead
    stop();
    const again = followCountdown(end, 'k', seen, sound.playCountdown, MARKS, soundAhead);
    vi.advanceTimersByTime(500);
    expect(heard(t0)).toEqual([500, 500]);
    vi.advanceTimersByTime(500); // the 1 is set
    again();
    vi.advanceTimersByTime(3000);
    expect(heard(t0)).toEqual([500, 500]);
  });
});

describe('the playback’s sounds', () => {
  it('sets the next event’s ahead and doesn’t play it again as it starts', async () => {
    const { CueLine } = await load();
    const asked: [string, number | undefined][] = [];
    let cancelled = 0;
    const line = new CueLine((c, ms) => (asked.push([c, ms]), () => cancelled++));
    line.start(1, 'roll');
    line.later('land', 900);
    line.next(2, 'hop', 1300);
    line.next(2, 'hop', 1200);
    line.start(2, 'hop');
    line.start(3, 'marbles');
    expect(asked).toEqual([['roll', undefined], ['land', 900], ['hop', 1300], ['marbles', undefined]]);
    line.next(4, 'item', 500);
    line.stop();
    expect(cancelled).toBe(1);
  });
});

describe('what’s known ahead', () => {
  it('has a click for each peg, just as the slice under the pointer changes', async () => {
    const { pegTimes, underPointer, wheelAngle, landsAt } = await import('../shared/quest/wheel');
    const w = { slices: Array.from({ length: 9 }, (_, i) => i), land: 3, ms: 5000, turns: 5, nudge: 0.1 };
    const pegs = pegTimes(w);
    expect(pegs.length).toBeGreaterThan(20);
    for (const { at } of pegs) {
      expect(at).toBeLessThan(landsAt(w));
      expect(underPointer(w, wheelAngle(w, at + 1))).not.toBe(underPointer(w, wheelAngle(w, at - 1)));
    }
  });

  it('has a clink for each marble of a payout as it lands', async () => {
    const { clinksOf, payoutPlan } = await import('../src/games/quest/moments/payoutPlan');
    const plan = payoutPlan([{ key: 'a', place: 1, marbles: 3 }, { key: 'b', place: 1, marbles: 3 }]);
    const lands = Object.values(plan.rows).flatMap((r) => r.drops.map((d) => d.at));
    for (const at of lands) expect(clinksOf(plan).some((c) => Math.abs(c - at) <= 0.031)).toBe(true);
    expect(clinksOf(plan).at(-1)).toBeCloseTo(plan.done, 1);
  });
});
