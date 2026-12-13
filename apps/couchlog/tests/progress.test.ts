// The Watch Plan rules from the first Couch Log (shared/progress.ts).
import { describe, expect, it } from 'vitest';
import { pd, planDates, planInfo, stats, sunday } from '../shared/progress';
import type { Plan, Season } from '../shared/types';

const show = (counts: number[], label?: string) => ({
  seasons: counts.map((n, i): Season => ({ episodes: Array(n).fill(''), ...(label && i === counts.length - 1 ? { label } : {}) })),
});
const plan = (p: Partial<Plan>): Plan => ({ start: '2026-09-23', from: 0, mode: 'rate', n: 4, per: 'week', end: null, view: 'week', ...p });
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

describe('progress', () => {
  it('counts watched episodes and finds the next one', () => {
    const st = stats(show([3, 2]), { s1: [1, 2, 3], s2: [2] });
    expect(st).toMatchObject({ watched: 4, total: 5, done: 1, pct: 80, next: { si: 1, e: 1 } });
    expect(stats(show([1]), { s1: [1] }).next).toBeNull();
  });

  it('ignores watched marks past the end of a season', () => {
    expect(stats(show([2]), { s1: [1, 2, 3] }).watched).toBe(2);
  });
});

describe('Watch Plan', () => {
  it('runs weeks Sunday to Saturday, whatever the start date', () => {
    expect(iso(sunday(pd('2026-09-23')))).toBe('2026-09-20'); // a Wednesday → that Sunday
    const info = planInfo(show([10]), {}, plan({}), pd('2026-09-23'))!;
    expect(iso(info.buckets[0]!.a)).toBe('2026-09-20');
    expect(iso(info.buckets[0]!.b)).toBe('2026-09-26');
    // The first week starts midweek, so its days are squeezed, never before the start.
    expect(planDates(plan({}), 4).every((t) => t >= pd('2026-09-23'))).toBe(true);
  });

  it('spreads n episodes across each period in pace mode', () => {
    const info = planInfo(show([10]), {}, plan({ n: 4 }), pd('2026-09-23'))!;
    expect(info.buckets.map((b) => b.eps.length)).toEqual([4, 4, 2]);
    expect(info.pace).toBe('4 episodes a week');
  });

  it('spreads the episodes evenly through the end date in finish-by mode', () => {
    const p = plan({ mode: 'end', start: '2026-09-20', end: '2026-10-03' }); // two full weeks
    const info = planInfo(show([10]), {}, p, pd('2026-09-20'))!;
    expect(info.buckets.map((b) => b.eps.length)).toEqual([5, 5]);
    expect(iso(info.finish) <= '2026-10-03').toBe(true);
  });

  it('counts as behind only weeks that have ended, never the current one', () => {
    const p = plan({ start: '2026-09-20', n: 2 });
    // Today is in week 2: week 1's two episodes are overdue; week 2's aren't yet.
    const info = planInfo(show([6]), { s1: [1] }, p, pd('2026-09-29'))!;
    expect(info.behind).toEqual([{ si: 0, e: 2 }]);
    expect(info.inNow).toBe(true);
    expect(info.ci).toBe(1);
  });

  it('counts episodes watched early as ahead', () => {
    const info = planInfo(show([6]), { s1: [1, 2, 3, 4, 5] }, plan({ start: '2026-09-20', n: 2 }), pd('2026-09-21'))!;
    expect(info.ahead).toBe(3);
    expect(info.behind).toEqual([]);
  });

  it('starts from the chosen episode and covers through the end of the show', () => {
    const info = planInfo(show([3, 4], 'Special'), {}, plan({ from: 2 }), pd('2026-09-23'))!;
    expect(info.T).toBe(5);
    expect(info.eps[0]).toEqual({ si: 0, e: 3 });
    expect(info.eps[4]).toEqual({ si: 1, e: 4 });
    expect(planInfo(show([3]), {}, plan({ from: 3 }))).toBeNull();
  });
});
