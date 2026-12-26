/**
 * The page's AudioContext and its mix (src/soundEngine.ts), driven with a fake context that
 * behaves the ways Safari does: stuck suspended, `interrupted`, a resume() that never
 * settles, a clock that stands still while it says `running`.
 */
import { describe, expect, it } from 'vitest';
import { SoundEngine, decodeAudio, type ContextLike } from '../src/soundEngine';
import { clockStalled, pressPlan, wakes, PRESS_EVENTS } from '../src/soundPress';

class FakeParam {
  value = 1;
  set: number[] = [];
  cancelScheduledValues() {}
  setValueAtTime(v: number) {
    this.value = v;
    this.set.push(v);
  }
  setTargetAtTime(v: number) {
    this.value = v;
    this.set.push(v);
  }
}

class FakeContext implements ContextLike {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 48000;
  destination = { name: 'speakers' };
  closed = false;
  resumes = 0;
  silent = 0;
  gains: { gain: FakeParam; to: unknown[] }[] = [];
  /** How resume() answers: 'run' starts it, 'hang' never settles, 'stay' resolves but stays suspended, 'reject' refuses. */
  answer: 'run' | 'hang' | 'stay' | 'reject' = 'run';
  private fns = new Set<() => void>();
  resume() {
    this.resumes++;
    if (this.answer === 'hang') return new Promise<void>(() => {});
    if (this.answer === 'reject') return Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
    if (this.answer === 'run') this.to('running');
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    this.to('closed');
    return Promise.resolve();
  }
  createGain() {
    const g = { gain: new FakeParam(), to: [] as unknown[], connect: (n: never) => (g.to.push(n), n) };
    this.gains.push(g);
    return g;
  }
  createBuffer() {
    return {};
  }
  createBufferSource() {
    return { buffer: null as unknown, connect: () => undefined, start: () => void this.silent++ };
  }
  addEventListener(_: 'statechange', fn: () => void) {
    this.fns.add(fn);
  }
  removeEventListener(_: 'statechange', fn: () => void) {
    this.fns.delete(fn);
  }
  to(state: string) {
    this.state = state;
    for (const fn of [...this.fns]) fn();
  }
}

function setup(opts: { answer?: FakeContext['answer']; session?: { type: string } } = {}) {
  const made: FakeContext[] = [];
  let now = 0;
  const engine = new SoundEngine<FakeContext>({
    make: () => {
      const c = new FakeContext();
      if (opts.answer) c.answer = opts.answer;
      made.push(c);
      return c;
    },
    session: opts.session ? () => opts.session : undefined,
    now: () => now,
  });
  return { engine, made, later: (ms: number) => (now += ms) };
}

describe('a press while sound is blocked', () => {
  it('waits for a button’s own click, but takes a mouse button, key or lifted finger elsewhere', () => {
    expect(PRESS_EVENTS).toEqual(['mousedown', 'click', 'keydown', 'touchend']);
    // Safari doesn't count a mouse's pointerup as the person's own, so it isn't listened for.
    expect(PRESS_EVENTS).not.toContain('pointerup' as never);
    expect(wakes('mousedown', undefined, true)).toBe(false);
    expect(wakes('touchend', undefined, true)).toBe(false);
    expect(wakes('click', undefined, true)).toBe(true);
    expect(wakes('mousedown', undefined, false)).toBe(true);
    expect(wakes('touchend', undefined, false)).toBe(true);
    expect(wakes('keydown', 'Escape', false)).toBe(false);
  });

  it('makes a fresh context in the press for one made before any press that never played', () => {
    expect(pressPlan({ state: 'suspended', stalled: false, failed: false, everRan: false, pressed: false })).toBe('fresh');
    expect(pressPlan({ state: 'suspended', stalled: false, failed: false, everRan: false, pressed: true })).toBe('resume');
    expect(pressPlan({ state: 'interrupted', stalled: false, failed: false, everRan: true, pressed: false })).toBe('resume');
    expect(pressPlan({ state: 'suspended', stalled: false, failed: false, everRan: true, pressed: false })).toBe('resume');
    expect(pressPlan({ state: 'running', stalled: false, failed: false, everRan: true, pressed: true })).toBe('none');
    expect(pressPlan({ state: 'running', stalled: true, failed: false, everRan: true, pressed: true })).toBe('fresh');
    expect(pressPlan({ state: 'suspended', stalled: false, failed: true, everRan: true, pressed: true })).toBe('fresh');
    expect(pressPlan({ state: 'closed', stalled: false, failed: false, everRan: true, pressed: true })).toBe('fresh');
    expect(pressPlan({ state: null, stalled: false, failed: false, everRan: false, pressed: false })).toBe('fresh');
  });
});

describe('the page’s sound', () => {
  it('builds one mix: music and effects into the volume, into the speakers', () => {
    const { engine, made } = setup();
    const c = engine.context()!;
    expect(engine.context()).toBe(c);
    expect(made).toHaveLength(1);
    const [master, music, effects] = c.gains;
    expect(music!.to).toEqual([master]);
    expect(effects!.to).toEqual([master]);
    expect(master!.to).toEqual([c.destination]);
  });

  it('is blocked until a press, which resumes it there, plays a silent sample, and sets the audio session', async () => {
    const session = { type: 'auto' };
    const { engine, made } = setup({ session });
    engine.context();
    expect(engine.blocked()).toBe(true);
    const ok = engine.unlock('click');
    // All of it synchronously, in the press.
    const c = engine.ctx!;
    expect(c.resumes).toBe(1);
    expect(c.silent).toBe(1);
    expect(session.type).toBe('playback');
    // The context made before the press was let go for one made in it.
    expect(made).toHaveLength(2);
    expect(made[0]!.closed).toBe(true);
    expect(await ok).toBe(true);
    expect(engine.blocked()).toBe(false);
    expect(engine.debug()).toMatchObject({ state: 'running', lastPress: 'click', lastResume: 'resolved (running)', session: 'playback', made: 2 });
  });

  it('plays the chime once resume() resolves, even before the state says running', async () => {
    const { engine } = setup({ answer: 'stay' });
    engine.context();
    expect(await engine.unlock('click')).toBe(true);
    expect(engine.ctx!.state).toBe('suspended');
    expect(engine.live()).toBe(engine.ctx);
  });

  it('counts a resolve that never got going as failed, and the next press makes a fresh one', async () => {
    const { engine, made, later } = setup({ answer: 'stay' });
    engine.context();
    await engine.unlock('click');
    later(2000);
    engine.tick();
    expect(engine.blocked()).toBe(true);
    made[made.length - 1]!.answer = 'run';
    const before = made.length;
    engine.unlock('keydown');
    expect(made.length).toBe(before + 1);
  });

  it('doesn’t wait on a resume() that never settles: the next press tries again', async () => {
    const { engine, made } = setup({ answer: 'hang' });
    engine.context();
    engine.wake(); // On mount, outside any press: Safari may leave this hanging.
    void engine.unlock('mousedown');
    const c = engine.ctx!;
    expect(c.resumes).toBe(1);
    void engine.unlock('click');
    expect(c.resumes).toBe(2);
    expect(made).toHaveLength(2);
    c.answer = 'run';
    expect(await engine.unlock('click')).toBe(true);
  });

  it('a rejected resume() is said in the readout, and the next press starts fresh', async () => {
    const { engine, made } = setup({ answer: 'reject' });
    engine.context();
    expect(await engine.unlock('click')).toBe(false);
    expect(engine.debug().lastResume).toBe('rejected: NotAllowedError: Not allowed');
    engine.unlock('click');
    expect(made).toHaveLength(3);
  });

  it('treats interrupted as blocked, comes back by itself when it can, and remembers every state', async () => {
    const { engine, made } = setup();
    engine.context();
    await engine.unlock('click');
    const c = made[1]!;
    c.to('interrupted');
    expect(engine.blocked()).toBe(true);
    // Focus or the page shown again: resume without a press (Safari lets a page that's been pressed on).
    engine.wake();
    expect(c.resumes).toBe(2);
    expect(engine.blocked()).toBe(false);
    expect(engine.debug().history.map((h) => h.state)).toEqual(['suspended', 'suspended', 'running', 'interrupted', 'running']);
    // A press on an interrupted context that has played resumes it, rather than starting over.
    c.to('interrupted');
    engine.unlock('click');
    expect(made).toHaveLength(2);
  });

  it('notices a running context whose clock stands still, and replaces it at the next press', async () => {
    const { engine, made, later } = setup();
    engine.context();
    await engine.unlock('click');
    const c = made[1]!;
    engine.tick();
    later(1000);
    c.currentTime += 1;
    engine.tick();
    expect(engine.blocked()).toBe(false);
    later(2000);
    engine.tick();
    expect(engine.blocked()).toBe(true);
    let heard: FakeContext | null = null;
    engine.onFresh((n) => (heard = n));
    engine.unlock('click');
    expect(made).toHaveLength(3);
    expect(c.closed).toBe(true);
    expect(heard).toBe(made[2]);
    // A hidden page's clock may stop: that's not a stall.
    const d = made[2]!;
    d.to('running');
    engine.tick();
    engine.hidden();
    later(10_000);
    engine.tick();
    expect(engine.blocked()).toBe(false);
  });

  it('keeps the levels across a fresh context', async () => {
    const { engine, made } = setup();
    engine.context();
    engine.setGains({ master: 0.5, music: 0.25, effects: 1 });
    await engine.unlock('click');
    const [master, music, effects] = made[1]!.gains;
    expect([master!.gain.value, music!.gain.value, effects!.gain.value]).toEqual([0.5, 0.25, 1]);
  });

  it('has no sound and says so where there’s no Web Audio', async () => {
    const engine = new SoundEngine({ make: () => null, now: () => 0 });
    expect(engine.context()).toBeNull();
    expect(await engine.unlock('click')).toBe(false);
    expect(engine.debug().state).toBe('none');
  });

  it('tells a stalled clock from a running one', () => {
    expect(clockStalled({ wall: 0, audio: 0 }, { wall: 2000, audio: 2 })).toBe(false);
    expect(clockStalled({ wall: 0, audio: 5 }, { wall: 2000, audio: 5 })).toBe(true);
    expect(clockStalled({ wall: 0, audio: 5 }, { wall: 500, audio: 5 })).toBe(false);
  });
});

describe('decoding a song', () => {
  const buffer = { duration: 3 };
  it('takes the promise', async () => {
    expect(await decodeAudio({ decodeAudioData: () => Promise.resolve(buffer) }, new ArrayBuffer(1))).toBe(buffer);
  });
  it('takes old Safari’s callback, with nothing returned', async () => {
    expect(await decodeAudio({ decodeAudioData: (_b, ok) => void setTimeout(() => ok!(buffer), 0) }, new ArrayBuffer(1))).toBe(buffer);
  });
  it('fails on either kind of error', async () => {
    await expect(decodeAudio({ decodeAudioData: (_b, _ok, bad) => void bad!(null) }, new ArrayBuffer(1))).rejects.toThrow();
    await expect(decodeAudio({ decodeAudioData: () => Promise.reject(new Error('bad')) }, new ArrayBuffer(1))).rejects.toThrow('bad');
  });
});
