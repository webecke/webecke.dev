/**
 * Stop the Clock (shared/quest/minigames/stopclock.ts): the targets, the points, what a
 * phone may send, the get-ready before Go (Hold your button, Ready, Set, Go), and a game
 * where each phone's own time from Go counts, not when it arrived.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { WatchData, WatchView } from '../shared/quest/kits/watch';
import {
  CLOCK_BEAT_MS,
  CLOCK_FADE_MS,
  CLOCK_GO_MS,
  CLOCK_HOLD_MS,
  CLOCK_LATE_MS,
  CLOCK_LEAD_MS,
  CLOCK_MAX_MS,
  CLOCK_READY_MS,
  CLOCK_TARGETS,
  clockGap,
  clockLetGo,
  clockPoints,
  clockStage,
  clockTarget,
  parseClockMs,
  stopclock,
} from '../shared/quest/minigames/stopclock';

let t = Date.parse('2026-12-25T19:00:00Z');
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => 0.25 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
const view = (d: WatchData, seat: string | null = null) => stopclock.view(d, looking(seat)) as WatchView;
const step = (d: WatchData) => {
  t = Math.max(t, stopclock.deadline(d)!);
  return stopclock.timeout(d, ctx()) ?? d;
};
const send = (d: WatchData, seat: string, answer: unknown) => {
  const m = stopclock.parse({ t: 'answer', answer });
  if (!m) throw new Error('not an answer');
  const c = stopclock.apply(d, seat, m, ctx());
  if ('error' in c) throw new Error(c.error);
  return c.data;
};

describe('Stop the Clock', () => {
  it('picks each round’s target from the seed, the same every time, longer each round', () => {
    for (let seed = 0; seed < 200; seed++) {
      const targets = [0, 1, 2].map((r) => clockTarget(seed, r));
      expect(targets).toEqual([0, 1, 2].map((r) => clockTarget(seed, r)));
      targets.forEach((ms, r) => expect(CLOCK_TARGETS[r]).toContain(ms / 1000));
      expect(targets[0]!).toBeLessThan(targets[1]!);
      expect(targets[1]!).toBeLessThan(targets[2]!);
    }
    // Different seeds give different games.
    const firsts = new Set(Array.from({ length: 50 }, (_, s) => clockTarget(s * 7919, 1)));
    expect(firsts.size).toBeGreaterThan(1);
  });

  it('scores closest most, to the hundredth the screens show', () => {
    const at = 10_000;
    expect(clockPoints(at, at)).toBe(5);
    expect(clockPoints(at, at + 109)).toBe(5); // shows 10.10: +0.10
    expect(clockPoints(at, at + 110)).toBe(3); // shows 10.11
    expect(clockPoints(at, at - 100)).toBe(5); // shows 9.90
    expect(clockPoints(at, at - 101)).toBe(3); // shows 9.89: −0.11
    expect(clockPoints(at, at + 300)).toBe(3);
    expect(clockPoints(at, at - 600)).toBe(2);
    expect(clockPoints(at, at + 1_000)).toBe(1);
    expect(clockPoints(at, at + 1_010)).toBe(0);
    expect(clockPoints(at, 3_500)).toBe(0);
    expect(clockGap(at, at + 125)).toBe(120);
    expect(clockGap(at, at - 245)).toBe(-250);
  });

  it('clamps a hold to the show, and turns down what isn’t a time', () => {
    expect(parseClockMs(-40)).toBe(0);
    expect(parseClockMs(1e12)).toBe(CLOCK_MAX_MS);
    expect(parseClockMs(9_876.6)).toBe(9_877);
    for (const raw of [null, '10000', NaN, Infinity, {}, true]) expect(parseClockMs(raw)).toBeNull();
    expect(stopclock.parse({ t: 'answer', answer: 'soon' })).toBeNull();
    // A hold past the show's end counts as its end.
    expect(clockGap(8_000, 60_000)).toBe(CLOCK_LATE_MS);
  });

  it('opens each show with Hold your button, then Ready, Set and Go, a beat each', () => {
    expect(CLOCK_LEAD_MS).toBe(CLOCK_HOLD_MS + 2 * CLOCK_BEAT_MS);
    const q = { goAt: CLOCK_LEAD_MS };
    expect(clockStage(q, 0)).toBe('hold');
    expect(clockStage(q, CLOCK_HOLD_MS - 1)).toBe('hold');
    expect(clockStage(q, CLOCK_HOLD_MS)).toBe('ready');
    expect(clockStage(q, CLOCK_HOLD_MS + CLOCK_BEAT_MS - 1)).toBe('ready');
    expect(clockStage(q, CLOCK_HOLD_MS + CLOCK_BEAT_MS)).toBe('set');
    expect(clockStage(q, CLOCK_LEAD_MS - 1)).toBe('set');
    // The stopwatch starts on Go: 0.00 then.
    expect(clockStage(q, CLOCK_LEAD_MS)).toBe('go');
    expect(clockStage(q, CLOCK_LEAD_MS + CLOCK_GO_MS - 1)).toBe('go');
    expect(clockStage(q, CLOCK_LEAD_MS + CLOCK_GO_MS)).toBe('run');
    expect(clockStage(q, 60_000)).toBe('run');
    // A page that's early (a view before the show) is still getting ready.
    expect(clockStage(q, -500)).toBe('hold');
  });

  it('counts a hold from Go: letting go before it, or while the digits show, means hold again', () => {
    const q = { fadeAt: CLOCK_FADE_MS };
    expect(clockLetGo(q, -2_000)).toBe('wait');
    expect(clockLetGo(q, -1)).toBe('wait');
    expect(clockLetGo(q, 0)).toBe('soon');
    expect(clockLetGo(q, CLOCK_FADE_MS - 1)).toBe('soon');
    expect(clockLetGo(q, CLOCK_FADE_MS)).toBe(CLOCK_FADE_MS);
    expect(clockLetGo(q, 9_876.6)).toBe(9_877);
  });

  it('puts the get-ready inside the show, so nothing is cut off', () => {
    let d = stopclock.start(seats('Ann', 'Ben'), ctx());
    // "Round 1 of 3", short: the show has its own get-ready.
    expect(d.showAt - t).toBe(CLOCK_READY_MS);
    d = step(d);
    for (let r = 0; r < 3; r++) {
      expect([d.phase, d.round]).toEqual(['show', r]);
      const target = clockTarget(d.seed, r);
      // The get-ready, the target, and the time to let go late, all within the show.
      expect(d.showEnd - d.showAt).toBe(CLOCK_LEAD_MS + target + CLOCK_LATE_MS);
      expect(view(d, 'ann').showMs).toBe(CLOCK_LEAD_MS + target + CLOCK_LATE_MS);
      // The longest hold that counts fits the show after Go.
      expect(d.showAt + CLOCK_LEAD_MS + CLOCK_MAX_MS).toBeGreaterThanOrEqual(d.showEnd);
      // Answers stay open right to the end of the show (and a moment past it).
      t = d.showEnd;
      d = send(d, 'ann', target + CLOCK_LATE_MS);
      expect(d.answers.ann).toBeDefined();
      d = step(step(d));
      if (r < 2) d = step(d);
    }
  });

  it('takes answers during the show, timed by the phone from Go, and pays the closest', () => {
    let d = stopclock.start(seats('Ann', 'Ben', 'Cat'), ctx());
    expect(view(d).clue).toBeNull();
    d = step(d);
    expect(d.phase).toBe('show');
    const target = clockTarget(d.seed, 0);
    expect(view(d, 'ann').clue).toEqual({ target, fadeAt: CLOCK_FADE_MS, goAt: CLOCK_LEAD_MS });
    expect(view(d, 'ann').truth).toBeNull();
    expect(d.showEnd - d.showAt).toBe(CLOCK_LEAD_MS + target + CLOCK_LATE_MS);

    // Ann's phone says she let go right on time, from Go; it arrives half a second later.
    t = d.showAt + CLOCK_LEAD_MS + target + 500;
    d = send(d, 'ann', target);
    // Ben was 0.4 s early.
    d = send(d, 'ben', target - 400);
    expect(d.answers.ann!.points).toBe(5);
    expect(d.answers.ben!.points).toBe(2);
    // Cat never lets go: the show runs out, and she gets nothing.
    d = step(d);
    expect(d.phase).toBe('reveal');
    const v = view(d, 'cat');
    expect(v.truth).toBe(target);
    expect(v.you).toEqual({ answered: false, points: 0 });
    expect(v.totals[0]).toEqual({ seat: 'ann', points: 5 });
  });

  it('reveals as soon as everyone has let go', () => {
    let d = step(stopclock.start(seats('Ann', 'Ben'), ctx()));
    t = d.showAt + CLOCK_LEAD_MS + 9_000;
    d = send(d, 'ann', 9_000);
    expect(d.phase).toBe('show');
    d = send(d, 'ben', 9_100);
    expect(d.phase).toBe('reveal');
  });

  it('plays three rounds and crowns the most points', () => {
    let d = stopclock.start(seats('Ann', 'Ben'), ctx());
    for (let r = 0; r < 3; r++) {
      d = step(d);
      expect([d.phase, d.round]).toEqual(['show', r]);
      const target = clockTarget(d.seed, r);
      t = d.showAt + CLOCK_LEAD_MS + target;
      d = send(d, 'ann', target + 50);
      d = send(d, 'ben', target + 700);
      d = step(d);
    }
    expect(d.phase).toBe('final');
    d = step(d);
    expect(d.totals).toEqual({ ann: 15, ben: 3 });
    expect(stopclock.result(d)).toEqual({ winners: ['ann'], places: [['ann'], ['ben']] });
  });
});
