/**
 * Quest's countdown alerts (src/games/quest/countdown.ts): the TV's double beep at 10
 * seconds, a beep for each of the last 5 and a buzz at 0, and the phone's buzz at 10 and 5.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertStep, followCountdown, kindOf, nextMarkIn, PHONE_MARKS, type Mark, type Seen } from '../src/games/quest/countdown';
import { holdScreens, screenNow } from '../src/party/clock';

/** The marks a countdown sounds, looked at every `every` ms from `from` down to `to` ms left. */
function run(from: number, to: number, every = 250, low: number | null = null, marks?: readonly Mark[]) {
  const heard: Mark[] = [];
  // Every `every` ms, and one last look at `to`.
  for (let left = from; ; left = Math.max(to, left - every)) {
    const step = alertStep(left, low, marks);
    low = step.low;
    if (step.mark !== null) heard.push(step.mark);
    if (left === to) break;
  }
  return { heard, low };
}

describe('alertStep', () => {
  it('sounds 10 once, then 5 to 1 and 0, over a whole countdown', () => {
    expect(run(30_000, -500).heard).toEqual([10, 5, 4, 3, 2, 1, 0]);
    // Looked at often or seldom, each mark once.
    expect(run(30_000, -500, 16).heard).toEqual([10, 5, 4, 3, 2, 1, 0]);
    expect(run(30_000, -500, 900).heard).toEqual([10, 5, 4, 3, 2, 1, 0]);
  });

  it('names them: the warning, the ticks, time’s up', () => {
    expect([10, 5, 1, 0].map((m) => kindOf(m as Mark))).toEqual(['ten', 'tick', 'tick', 'end']);
  });

  it('skips the 10 on a countdown that starts under 10 seconds', () => {
    expect(run(8_000, -100).heard).toEqual([5, 4, 3, 2, 1, 0]);
    expect(run(3_000, -100).heard).toEqual([2, 1, 0]);
  });

  it('plays nothing it missed when the page opens mid-countdown', () => {
    // Opened with 7.3 seconds left: no 10, and nothing on that first look.
    expect(alertStep(7_300, null)).toEqual({ low: 7_300, mark: null });
    expect(run(7_300, -100).heard).toEqual([5, 4, 3, 2, 1, 0]);
    // Opened at 4.5: from 4 on.
    expect(run(4_500, -100).heard).toEqual([4, 3, 2, 1, 0]);
  });

  it('plays only the latest mark after sleeping through several', () => {
    expect(alertStep(4_200, 12_000).mark).toBe(5);
    expect(alertStep(-50, 3_500).mark).toBe(0);
  });

  it('doesn’t sound a mark again for a re-render or a fresh view', () => {
    let low: number | null = null;
    const heard: (Mark | null)[] = [];
    for (const left of [5_400, 5_000, 5_000, 4_980, 5_100 /* a new view, a little later */, 4_990, 4_200]) {
      const s = alertStep(left, low);
      low = s.low;
      heard.push(s.mark);
    }
    expect(heard.filter((m) => m !== null)).toEqual([5]);
  });

  it('takes a lot more time left as a new countdown, starting afresh', () => {
    const first = run(6_000, 2_500);
    expect(first.heard).toEqual([5, 4, 3]);
    // The next goat's 30 seconds: nothing on the first look, then all of it.
    expect(alertStep(30_000, first.low)).toEqual({ low: 30_000, mark: null });
    expect(run(30_000, -100, 250, first.low).heard).toEqual([10, 5, 4, 3, 2, 1, 0]);
  });

  it('stands still while the time left does (a pause)', () => {
    const { low } = run(12_000, 6_000);
    expect(run(6_000, 6_000, 1, low).heard).toEqual([]);
    for (let i = 0; i < 20; i++) expect(alertStep(6_000, low).mark).toBeNull();
  });

  it('a phone’s marks are 10 and 5 only', () => {
    expect(run(30_000, -500, 250, null, PHONE_MARKS).heard).toEqual([10, 5]);
  });
});

describe('nextMarkIn', () => {
  it('is how long until the next mark below what’s been seen', () => {
    expect(nextMarkIn(30_000, 30_000)).toBe(20_000);
    expect(nextMarkIn(10_000, 10_000)).toBe(5_000);
    expect(nextMarkIn(4_300, 4_300)).toBe(300);
    expect(nextMarkIn(500, 500)).toBe(500);
    expect(nextMarkIn(0, 0)).toBeNull();
    expect(nextMarkIn(4_300, 4_300, PHONE_MARKS)).toBeNull();
  });
});

describe('followCountdown', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
    vi.setSystemTime(new Date('2026-12-26T20:00:00Z'));
  });
  afterEach(() => {
    holdScreens(false);
    vi.useRealTimers();
  });

  /** Follows a countdown, noting each mark with the ms left when it sounded. */
  function follow(ms: number, key = 'a', seen: Seen = { key: null, low: null }) {
    const heard: [Mark, number][] = [];
    const endAt = screenNow() + ms;
    const stop = followCountdown(endAt, key, seen, (m) => heard.push([m, endAt - screenNow()]));
    return { heard, stop, seen, endAt };
  }

  it('sounds each mark on time', () => {
    const { heard } = follow(30_000);
    vi.advanceTimersByTime(31_000);
    expect(heard).toEqual([
      [10, 10_000],
      [5, 5_000],
      [4, 4_000],
      [3, 3_000],
      [2, 2_000],
      [1, 1_000],
      [0, 0],
    ]);
  });

  it('stops when the choice is made', () => {
    const { heard, stop } = follow(30_000);
    vi.advanceTimersByTime(26_500); // 3.5 seconds left
    stop();
    vi.advanceTimersByTime(10_000);
    expect(heard.map(([m]) => m)).toEqual([10, 5, 4]);
  });

  it('stops before the first mark too: nothing sounds once it’s gone', () => {
    const { heard, stop } = follow(30_000);
    stop();
    vi.advanceTimersByTime(40_000);
    expect(heard).toEqual([]);
  });

  it('carries on from a fresh view of the same countdown without repeating', () => {
    const a = follow(12_000);
    vi.advanceTimersByTime(7_200); // 4.8 left: 10 and 5 heard
    a.stop();
    // A new view says 5.1 seconds left (its clock a little behind): 5 isn't heard again.
    const b = follow(5_100, 'a', a.seen);
    vi.advanceTimersByTime(6_000);
    expect([...a.heard, ...b.heard].map(([m]) => m)).toEqual([10, 5, 4, 3, 2, 1, 0]);
  });

  it('starts afresh for a new countdown', () => {
    const a = follow(6_000);
    vi.advanceTimersByTime(3_500);
    a.stop();
    const b = follow(4_000, 'b', a.seen);
    vi.advanceTimersByTime(5_000);
    expect(a.heard.map(([m]) => m)).toEqual([5, 4, 3]);
    expect(b.heard.map(([m]) => m)).toEqual([3, 2, 1, 0]);
  });

  it('holds, silent, while the party is paused, and carries on after', () => {
    const { heard } = follow(12_000);
    vi.advanceTimersByTime(6_500); // 5.5 left
    holdScreens(true);
    vi.advanceTimersByTime(60_000);
    expect(heard.map(([m]) => m)).toEqual([10]);
    holdScreens(false);
    vi.advanceTimersByTime(500);
    expect(heard.map(([m]) => m)).toEqual([10, 5]);
    vi.advanceTimersByTime(6_000);
    expect(heard.map(([m]) => m)).toEqual([10, 5, 4, 3, 2, 1, 0]);
  });

  it('a view that comes while paused waits for the Resume', () => {
    holdScreens(true);
    const { heard } = follow(5_200);
    vi.advanceTimersByTime(30_000);
    expect(heard).toEqual([]);
    holdScreens(false);
    vi.advanceTimersByTime(6_000);
    expect(heard.map(([m]) => m)).toEqual([5, 4, 3, 2, 1, 0]);
  });

  it('a page opened mid-countdown plays only what’s still to come', () => {
    const { heard } = follow(7_300);
    vi.advanceTimersByTime(8_000);
    expect(heard.map(([m]) => m)).toEqual([5, 4, 3, 2, 1, 0]);
  });
});
