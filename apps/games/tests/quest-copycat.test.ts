/**
 * Copycat (shared/quest/minigames/copycat.ts): the pattern from a seed, the points for a
 * partial and a whole pattern, what an answer may be, and that only TVs see the order
 * before the reveal.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { WatchData, WatchView } from '../shared/quest/kits/watch';
import {
  COPYCAT_ALL_BONUS,
  COPYCAT_LENGTHS,
  COPYCAT_MAX,
  COPYCAT_QUICK_BONUS,
  copycat,
  copycatBreakdown,
  copycatPattern,
  copycatPoints,
  copycatQuickMs,
  copycatRevealMs,
  copycatRun,
  copycatShowMs,
  copycatSplit,
  parseCopycat,
} from '../shared/quest/minigames/copycat';

let t = Date.parse('2026-12-25T19:00:00Z');
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => 0.37 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
const looking = (seat: string | null, tv = seat === null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv, runner: false, now: t });
const step = (d: WatchData) => {
  t = Math.max(t, copycat.deadline(d)!);
  return copycat.timeout(d, ctx()) ?? d;
};
const answer = (d: WatchData, seat: string, taps: unknown) => {
  const m = copycat.parse({ t: 'answer', answer: taps });
  if (!m) throw new Error('turned down');
  const c = copycat.apply(d, seat, m, ctx());
  if ('error' in c) throw new Error(c.error);
  return c.data;
};

describe('Copycat', () => {
  it('makes the same pattern from the same seed, and a different one from another', () => {
    expect(copycatPattern(12345)).toEqual(copycatPattern(12345));
    expect(copycatPattern(12345)).toHaveLength(COPYCAT_MAX);
    expect(copycatPattern(12345)).not.toEqual(copycatPattern(12346));
    // Every round is the same pattern, longer.
    const rounds = COPYCAT_LENGTHS.map((_, r) => copycat.view({ ...copycat.start(seats('Ann', 'Ben'), ctx()), seed: 99, round: r, phase: 'show' }, looking(null)) as WatchView);
    rounds.forEach((v, r) => expect((v.clue as { order: number[] }).order).toEqual(copycatPattern(99).slice(0, COPYCAT_LENGTHS[r])));
  });

  it('uses all four marbles and never the same one three times running', () => {
    for (let seed = 0; seed < 300; seed++) {
      const p = copycatPattern(seed);
      for (const x of p) expect([0, 1, 2, 3]).toContain(x);
      for (let i = 2; i < p.length; i++) expect(p[i] === p[i - 1] && p[i] === p[i - 2]).toBe(false);
    }
    const seen = new Set(Array.from({ length: 50 }, (_, s) => copycatPattern(s)).flat());
    expect(seen.size).toBe(4);
  });

  it('counts the run from the start up to the first slip', () => {
    const order = [0, 1, 2, 3, 0, 1];
    expect(copycatRun(order, [])).toBe(0);
    expect(copycatRun(order, [1])).toBe(0);
    expect(copycatRun(order, [0, 1, 2])).toBe(3);
    // Right again after a slip doesn't count.
    expect(copycatRun(order, [0, 1, 3, 3, 0, 1])).toBe(2);
    expect(copycatRun(order, [0, 1, 2, 3, 0, 1])).toBe(6);
  });

  it('scores a partial pattern by its run, and a whole one with a bonus, and one more if quick', () => {
    const order = [0, 1, 2, 3];
    expect(copycatPoints(order, [0, 1, 3], 1000)).toBe(2);
    expect(copycatPoints(order, [2, 1, 2, 3], 1000)).toBe(0);
    expect(copycatPoints(order, order, copycatQuickMs(4) + 1)).toBe(4 + COPYCAT_ALL_BONUS);
    expect(copycatPoints(order, order, copycatQuickMs(4))).toBe(4 + COPYCAT_ALL_BONUS + COPYCAT_QUICK_BONUS);
    // One short of the whole pattern is always worth less than all of it, quick or not.
    expect(copycatPoints(order, [0, 1, 2], 0)).toBeLessThan(copycatPoints(order, order, 60_000));
  });

  it('breaks the points down into the run, the bonus for all of it and the one for quick, as the reveal shows them', () => {
    const order = [0, 1, 2, 3, 0, 1];
    const quickly = copycatQuickMs(order.length);
    expect(copycatBreakdown(order, order, quickly)).toEqual({ run: 6, all: COPYCAT_ALL_BONUS, quick: COPYCAT_QUICK_BONUS });
    expect(copycatBreakdown(order, order, quickly + 1)).toEqual({ run: 6, all: COPYCAT_ALL_BONUS, quick: 0 });
    expect(copycatBreakdown(order, [0, 1, 2, 2, 0, 1], 0)).toEqual({ run: 3, all: 0, quick: 0 });
    expect(copycatBreakdown(order, [0, 1], 0)).toEqual({ run: 2, all: 0, quick: 0 });
    // The parts add up to the points, and the reveal gets the same parts back from the taps and the points alone.
    const answers = [order, [0, 1, 2, 2, 0, 1], [0, 1], [], [3], [...order.slice(0, 5), 2]];
    for (const taps of answers)
      for (const ms of [0, 1_000, quickly - 1, quickly, quickly + 1, 9_000, 60_000]) {
        const b = copycatBreakdown(order, taps, ms);
        const points = copycatPoints(order, taps, ms);
        expect(b.run + b.all + b.quick).toBe(points);
        expect(copycatSplit(order, taps, points)).toEqual(b);
      }
  });

  it('turns down junk and answers longer than the longest pattern', () => {
    for (const raw of [null, 3, '0123', {}, [0, 1, 4], [0, -1], [0, 1.5], ['0'], [null], Array(COPYCAT_MAX + 1).fill(0)]) expect(parseCopycat(raw)).toBeNull();
    expect(parseCopycat([])).toEqual([]);
    expect(parseCopycat(Array(COPYCAT_MAX).fill(3))).toEqual(Array(COPYCAT_MAX).fill(3));
    expect(copycat.parse({ t: 'answer', answer: [0, 9] })).toBeNull();
  });

  it('gives the order only to TVs before the reveal: phones get its length', () => {
    let d = step(copycat.start(seats('Ann', 'Ben'), ctx()));
    expect(d.phase).toBe('show');
    const order = copycatPattern(d.seed).slice(0, COPYCAT_LENGTHS[0]);
    const tv = copycat.view(d, looking(null)) as WatchView;
    expect(tv.clue).toEqual({ order });
    for (const v of [copycat.view(d, looking('ann')), copycat.view(d, looking(null, false))] as WatchView[]) {
      expect(v.clue).toEqual({ length: order.length });
      expect(v.truth).toBeNull();
    }
    d = step(d);
    expect((copycat.view(d, looking('ben')) as WatchView).clue).toEqual({ length: order.length });
    d = answer(d, 'ann', order);
    d = answer(d, 'ben', [order[0], (order[1]! + 1) % 4]);
    expect(d.phase).toBe('reveal');
    expect((copycat.view(d, looking('ben')) as WatchView).truth).toEqual(order);
  });

  it('times the show, the answers and the reveal by the pattern’s length', () => {
    let d = copycat.start(seats('Ann', 'Ben'), ctx());
    expect(d.showEnd - d.showAt).toBe(copycatShowMs(COPYCAT_LENGTHS[0]));
    d = step(step(d));
    expect(d.phase).toBe('answer');
    d = step(d);
    expect(d.phase).toBe('reveal');
    expect(d.until - t).toBe(copycatRevealMs(COPYCAT_LENGTHS[0]));
    expect((copycat.view(d, looking(null)) as WatchView).endsIn).toBe(copycatRevealMs(COPYCAT_LENGTHS[0]));
  });

  it('plays all its rounds, most points first', () => {
    let d = copycat.start(seats('Ann', 'Ben', 'Cat'), ctx());
    for (let r = 0; r < COPYCAT_LENGTHS.length; r++) {
      d = step(step(d));
      expect([d.phase, d.round]).toEqual(['answer', r]);
      const order = copycatPattern(d.seed).slice(0, COPYCAT_LENGTHS[r]);
      t += 500;
      d = answer(d, 'ann', order);
      d = answer(d, 'ben', order.slice(0, 2));
      d = step(d);
      d = step(d);
    }
    expect(d.phase).toBe('final');
    d = step(d);
    expect(copycat.result(d)!.places).toEqual([['ann'], ['ben'], ['cat']]);
  });
});
