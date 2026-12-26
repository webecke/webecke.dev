import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { countAt, countStarted } from '../src/count';
import { DROP_MS, FALL, LAND_AT, MAX_DROPS, dropsFor, landed, payoutPlan, payoutTotals, purseAt, standingsOf } from '../src/games/quest/moments/payoutPlan';
import { PAYOUT_MS } from '../shared/quest/rules';

const times = (from: number, to: number, step = 0.01) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);

describe('a count-up on the TV', () => {
  it('shows where it starts until its turn, never a 0 it never was', () => {
    expect(countAt({ from: 31, to: 41, delay: 2, ms: 1000 }, 0)).toBe(31);
    expect(countAt({ from: 31, to: 41, delay: 2, ms: 1000 }, 1.99)).toBe(31);
    expect(countStarted({ from: 0, to: 9, delay: 2 }, 1.5)).toBe(false);
    expect(countStarted({ from: 0, to: 9, delay: 2 }, 2.01)).toBe(true);
  });

  it('moves as soon as it starts, only ever up, never past the end, and lands on it', () => {
    for (const [from, to] of [
      [0, 1],
      [0, 7],
      [12, 40],
      [3, 3],
    ]) {
      const c = { from: from!, to: to!, delay: 0.5, ms: 900 };
      const seen = times(0, 2).map((t) => countAt(c, t));
      expect(seen.every((n, i) => i === 0 || n >= seen[i - 1]!)).toBe(true);
      expect(Math.max(...seen)).toBe(to);
      expect(seen.at(-1)).toBe(to);
      if (to! > from!) expect(countAt(c, 0.51)).toBeGreaterThan(from!);
    }
  });

  it('counts down too, without going under', () => {
    const seen = times(0, 2).map((t) => countAt({ from: 10, to: 4, ms: 800 }, t));
    expect(seen.every((n, i) => i === 0 || n <= seen[i - 1]!)).toBe(true);
    expect(Math.min(...seen)).toBe(4);
  });

  it('is at the end for people who reduce motion (no time passes for them)', () => {
    expect(countAt({ from: 0, to: 25, delay: 3, ms: 900 }, Infinity)).toBe(25);
  });
});

describe('the payout’s marbles', () => {
  it('draws a marble for each marble won, up to a few, worth all of it between them', () => {
    for (const m of [0, 1, 3, 5, 7, 10, 14, 20]) {
      const d = dropsFor(m);
      expect(d.length).toBe(Math.min(MAX_DROPS, m));
      expect(d.reduce((a, b) => a + b, 0)).toBe(m);
      expect(d.every((w) => w >= 1 && w <= Math.ceil(m / MAX_DROPS))).toBe(true);
    }
  });

  const rows = [
    { key: '0', place: 1, marbles: 10 },
    { key: '1', place: 2, marbles: 7 },
    { key: '2', place: 3, marbles: 5 },
    { key: '3', place: 3, marbles: 5 },
    { key: '4', place: 5, marbles: 1 },
    { key: '5', place: 6, marbles: 0 },
  ];

  it('pays the last places first and the winner last', () => {
    const plan = payoutPlan(rows);
    const last = (k: string) => plan.rows[k]!.drops.at(-1)?.at ?? plan.rows[k]!.start;
    expect(plan.rows['4']!.start).toBeLessThan(plan.rows['2']!.start);
    expect(plan.rows['2']!.start).toBeLessThan(plan.rows['3']!.start);
    expect(plan.rows['3']!.start).toBeLessThan(plan.rows['1']!.start);
    expect(plan.rows['1']!.start).toBeLessThan(plan.rows['0']!.start);
    expect(last('0')).toBe(plan.done);
    expect(plan.settle).toBeGreaterThan(plan.done);
  });

  it('lands each marble when its fall reaches the purse (the CSS fall)', () => {
    expect(FALL).toBeCloseTo((DROP_MS / 1000) * LAND_AT);
    const css = readFileSync(join(__dirname, '..', 'src', 'styles.css'), 'utf8');
    const drop = css.slice(css.indexOf('@keyframes quest-drop'));
    expect(drop).toContain(`${Math.round(LAND_AT * 100)}% { transform: translate(0, 0.6rem)`);
  });

  it('ticks the purse and the standings up one landing at a time, together, to what was won', () => {
    const plan = payoutPlan(rows);
    const before = [20, 31, 12, 12, 9, 4];
    const earned = rows.map((r) => r.marbles);
    const after = before.map((b, i) => b + earned[i]!);
    let prev = before;
    for (const t of times(0, plan.settle + 1, 0.02)) {
      const totals = payoutTotals(plan, after, earned, t);
      totals.forEach((n, i) => {
        // Never back, never more than one marble's worth at once, and the purse says the same.
        expect(n).toBeGreaterThanOrEqual(prev[i]!);
        expect(n - prev[i]!).toBeLessThanOrEqual(Math.ceil(earned[i]! / MAX_DROPS));
        expect(n - before[i]!).toBe(purseAt(plan.rows[String(i)], t) ?? 0);
      });
      prev = totals;
    }
    expect(prev).toEqual(after);
  });

  it('shows no "+0" in a purse until a marble lands in it', () => {
    const plan = payoutPlan(rows);
    const win = plan.rows['0']!;
    expect(purseAt(win, win.drops[0]!.at - 0.01)).toBeNull();
    expect(purseAt(win, win.drops[0]!.at)).toBe(1);
    expect(landed(win, Infinity)).toBe(10);
    // Nothing won: its 0 shows from its turn.
    expect(purseAt(plan.rows['5'], plan.rows['5']!.start)).toBeNull();
    expect(purseAt(plan.rows['5'], plan.rows['5']!.start + FALL)).toBe(0);
  });

  it('is over, slide and all, well within the time the rules give the payout, however many tie', () => {
    const everyone = Array.from({ length: 8 }, (_, i) => ({ key: String(i), place: 1, marbles: 20 }));
    const spread = Array.from({ length: 8 }, (_, i) => ({ key: String(i), place: i + 1, marbles: [20, 14, 10, 6, 2, 2, 2, 2][i]! }));
    for (const r of [rows, everyone, spread]) expect(payoutPlan(r).settle + 0.65).toBeLessThan(PAYOUT_MS / 1000 - 1.5);
  });
});

describe('the TV’s standings', () => {
  it('orders by Boxes, then marbles, ties sharing a place in piece order', () => {
    const s = standingsOf([
      { boxes: 0, marbles: 30 },
      { boxes: 1, marbles: 2 },
      { boxes: 0, marbles: 30 },
      { boxes: 0, marbles: 41 },
    ]);
    expect(s.order).toEqual([1, 3, 0, 2]);
    expect(s.place).toEqual([3, 1, 3, 2]);
  });
});
