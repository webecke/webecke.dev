/**
 * The screens' clock (src/party/clock.ts): what a party game's countdowns, bars and wheels
 * count by on the page. It stands still while the host has the game paused, and carries on
 * from where it stopped after the Resume, with no jump.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { holdFor, holdScreens, onScreensHeld, screenNow, screenPerf, screenSleep, screenTimeout, screensHeld } from '../src/party/clock';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
  vi.setSystemTime(new Date('2026-12-26T20:00:00Z'));
});
afterEach(() => {
  holdScreens(false);
  vi.useRealTimers();
});

/** Seconds left of a countdown with `ms` to go when a view came at `at`, as the screens count it. */
const secondsLeft = (ms: number, at: number) => Math.max(0, Math.ceil((ms - (screenNow() - at)) / 1000));

describe('the screens’ clock', () => {
  it('is the page’s own clock until something holds it', () => {
    const wall = screenNow();
    const perf = screenPerf();
    vi.advanceTimersByTime(1_500);
    expect(screenNow() - wall).toBe(1_500);
    expect(screenPerf() - perf).toBe(1_500);
    expect(screensHeld()).toBe(false);
  });

  it('stands still while held', () => {
    holdScreens(true);
    const wall = screenNow();
    const perf = screenPerf();
    vi.advanceTimersByTime(10_000);
    expect(screenNow()).toBe(wall);
    expect(screenPerf()).toBe(perf);
    expect(screensHeld()).toBe(true);
  });

  it('carries on from where it stopped, with no jump', () => {
    const at = screenNow();
    vi.advanceTimersByTime(4_000);
    holdScreens(true);
    expect(secondsLeft(20_000, at)).toBe(16);
    vi.advanceTimersByTime(30_000);
    // Thirty seconds paused: the countdown still says 16.
    expect(secondsLeft(20_000, at)).toBe(16);
    holdScreens(false);
    expect(secondsLeft(20_000, at)).toBe(16);
    vi.advanceTimersByTime(1_000);
    expect(secondsLeft(20_000, at)).toBe(15);
    expect(screenNow() - at).toBe(5_000);
  });

  it('adds up more than one pause', () => {
    const at = screenNow();
    for (let i = 0; i < 3; i++) {
      vi.advanceTimersByTime(1_000);
      holdScreens(true);
      vi.advanceTimersByTime(7_000);
      holdScreens(false);
    }
    expect(screenNow() - at).toBe(3_000);
    expect(Date.now() - at).toBeGreaterThan(20_000);
  });

  it('takes holding twice, or letting go twice, as once', () => {
    const at = screenNow();
    holdScreens(true);
    vi.advanceTimersByTime(2_000);
    holdScreens(true);
    vi.advanceTimersByTime(2_000);
    holdScreens(false);
    holdScreens(false);
    vi.advanceTimersByTime(500);
    expect(screenNow() - at).toBe(500);
  });

  it('tells its listeners when it’s held and let go', () => {
    const heard: boolean[] = [];
    const off = onScreensHeld(() => heard.push(screensHeld()));
    holdScreens(true);
    holdScreens(true);
    holdScreens(false);
    off();
    holdScreens(true);
    expect(heard).toEqual([true, false]);
  });
});

describe('screenTimeout', () => {
  it('waits on the screens’ clock: later by however long they stand paused', () => {
    const fn = vi.fn();
    screenTimeout(fn, 5_000);
    vi.advanceTimersByTime(2_000);
    holdScreens(true);
    vi.advanceTimersByTime(60_000);
    expect(fn).not.toHaveBeenCalled();
    holdScreens(false);
    vi.advanceTimersByTime(2_999);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('comes on time when nothing holds it, and not at all once cancelled', () => {
    const fn = vi.fn();
    const gone = vi.fn();
    screenTimeout(fn, 1_000);
    const cancel = screenTimeout(gone, 1_000);
    cancel();
    holdScreens(true);
    holdScreens(false);
    vi.advanceTimersByTime(1_000);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(gone).not.toHaveBeenCalled();
  });

  it('started while paused, it counts from the Resume', async () => {
    holdScreens(true);
    let woke = false;
    void screenSleep(1_000).then(() => (woke = true));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(woke).toBe(false);
    holdScreens(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(woke).toBe(true);
  });
});

describe('holdFor: a pause as the room has it', () => {
  it('holds while paused, and lets go when the 3, 2, 1 is done', () => {
    const at = screenNow();
    let release = holdFor({ resumesIn: null });
    vi.advanceTimersByTime(20_000);
    expect(screensHeld()).toBe(true);
    // The host taps Resume: a new view, 3 seconds to go.
    release();
    release = holdFor({ resumesIn: 3_000 });
    vi.advanceTimersByTime(2_999);
    expect(screensHeld()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(screensHeld()).toBe(false);
    expect(screenNow()).toBe(at);
    // The room's next view says it's on again.
    release();
    holdFor(null);
    vi.advanceTimersByTime(1_000);
    expect(screenNow() - at).toBe(1_000);
  });

  it('pausing again during the 3, 2, 1 keeps it held', () => {
    let release = holdFor({ resumesIn: 3_000 });
    vi.advanceTimersByTime(1_000);
    release();
    release = holdFor({ resumesIn: null });
    vi.advanceTimersByTime(10_000);
    expect(screensHeld()).toBe(true);
    release();
    expect(screensHeld()).toBe(false);
  });

  it('lets go when the page closes', () => {
    const release = holdFor({ resumesIn: null });
    release();
    expect(screensHeld()).toBe(false);
  });
});
