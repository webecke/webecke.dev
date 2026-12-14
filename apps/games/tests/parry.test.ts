// Parry's rules.
import { describe, expect, it } from 'vitest';
import { plausible } from '../shared/arcade';
import { BOONS, BOON_EVERY, GOOD_MS, PERFECT_MS, STAGGER_MS, choose, distance, multiplier, newRun, parry, step, type ParryState, type Strike } from '../shared/parry';

const FRAME = 16;

/** Runs the game a frame at a time, parrying each attacker `offset` ms after it arrives. Picks the first boon offered. */
function play(s: ParryState, ms: number, offset: number | null = 0) {
  const end = s.t + ms;
  while (s.t < end && s.phase !== 'dead') {
    if (s.phase === 'boon') choose(s, s.offer[0]!);
    step(s, 1);
    if (offset === null) continue;
    for (const x of [...s.strikes]) if (s.t === x.hitAt + offset || (s.t > x.hitAt + offset && s.t - 1 < x.hitAt + offset)) parry(s, x.dir);
  }
}

const strike = (s: ParryState, extra: Partial<Strike>): Strike => {
  const x: Strike = { id: s.nextId++, dir: 0, kind: 'grunt', startAt: s.t, from: 1, hitAt: s.t + 1000, hp: 1, ...extra };
  s.strikes.push(x);
  return x;
};

describe('a run', () => {
  it('comes from the seed', () => {
    const a = newRun(7);
    const b = newRun(7);
    play(a, 20_000);
    play(b, 20_000);
    expect(a).toEqual(b);
  });

  it('ends after three attackers get through', () => {
    const s = newRun(1);
    play(s, 60_000, null);
    expect(s.phase).toBe('dead');
    expect(s.hearts).toBe(0);
    expect(s.parries).toBe(0);
    expect(s.t).toBeLessThan(6000);
  });

  it('goes on as long as every parry lands, faster and faster, with a boon every 20', () => {
    const s = newRun(3);
    play(s, 4 * 60_000);
    expect(s.phase).not.toBe('dead');
    expect(s.hearts).toBe(s.maxHearts);
    expect(s.parries).toBeGreaterThan(300);
    expect(s.perfects).toBe(s.parries);
    expect(s.combo).toBe(s.parries);
    // Every boon picked made the run a little different.
    expect(s.goodBonus + s.perfectBonus + s.slow + s.riposte + s.guard + Number(s.steady) + s.maxHearts - 3).toBeGreaterThan(0);
    expect(plausible('parry', s.score, s.parries, Math.round(s.t / 1000))).toBe(true);
  });

  it('never sends two attackers down one lane too close together to parry both', () => {
    const s = newRun(11);
    const seen = new Map<number, Strike>();
    while (s.t < 5 * 60_000 && s.phase !== 'dead') {
      if (s.phase === 'boon') choose(s, s.offer[0]!);
      step(s, FRAME);
      for (const x of s.strikes) if (!seen.has(x.id)) seen.set(x.id, { ...x });
      for (const x of [...s.strikes]) if (Math.abs(s.t - x.hitAt) <= FRAME / 2) parry(s, x.dir);
    }
    expect(seen.size).toBeGreaterThan(300);
    for (const dir of [0, 1, 2, 3]) {
      const times = [...seen.values()].filter((x) => x.dir === dir).map((x) => x.hitAt).sort((a, b) => a - b);
      for (let i = 1; i < times.length; i++) expect(times[i]! - times[i - 1]!).toBeGreaterThan(2 * GOOD_MS);
    }
  });
});

describe('parrying', () => {
  it('spot on is perfect; a little off is good; too far off is a miss that staggers you', () => {
    const s = newRun(1);
    s.nextHitAt = 1e9;
    strike(s, { dir: 2, hitAt: 500 });
    strike(s, { dir: 1, hitAt: 1000 });
    step(s, 500 - PERFECT_MS);
    parry(s, 2);
    expect(s.events).toEqual([{ type: 'parry', dir: 2, perfect: true, points: 25, combo: 1, knockedBack: false }]);
    step(s, 1000 - 500 + GOOD_MS - 1 + PERFECT_MS);
    parry(s, 1);
    expect(s.events[0]).toMatchObject({ type: 'parry', perfect: false, points: 10, combo: 2 });

    strike(s, { dir: 0, hitAt: s.t + GOOD_MS + 50 });
    parry(s, 0);
    expect(s.events).toEqual([{ type: 'whiff', dir: 0 }]);
    // Staggered: even a perfect parry doesn't land.
    step(s, GOOD_MS + 50);
    parry(s, 0);
    expect(s.events).toEqual([]);
    expect(STAGGER_MS).toBeGreaterThan(GOOD_MS + 50);
  });

  it('a miss costs a heart and the combo; a shield blocks one', () => {
    const s = newRun(1);
    s.nextHitAt = 1e9;
    s.combo = 15;
    s.guard = 1;
    strike(s, { dir: 3, hitAt: 100 });
    strike(s, { dir: 1, hitAt: 400 });
    step(s, 100 + GOOD_MS + 1);
    expect(s.events).toEqual([{ type: 'blocked', dir: 3 }]);
    expect([s.hearts, s.combo, s.guard]).toEqual([3, 15, 0]);
    step(s, 400);
    expect(s.events).toEqual([{ type: 'hurt', dir: 1 }]);
    expect([s.hearts, s.combo]).toEqual([2, 0]);
  });

  it('brutes take two parries', () => {
    const s = newRun(1);
    s.nextHitAt = 1e9;
    const b = strike(s, { kind: 'brute', hp: 2, hitAt: 200 });
    step(s, 200);
    parry(s, 0);
    expect(s.events[0]).toMatchObject({ knockedBack: true });
    expect(s.strikes).toHaveLength(1);
    expect(distance(b, s.t)).toBeCloseTo(0.45);
    step(s, b.hitAt - s.t);
    parry(s, 0);
    expect(s.strikes).toEqual([]);
    expect(s.parries).toBe(2);
  });

  it('the multiplier grows with the combo', () => {
    expect([0, 9, 10, 25, 39, 40, 400].map(multiplier)).toEqual([1, 1, 2, 3, 4, 5, 5]);
  });

  it('stops for a boon every 20 parries, clears the lanes, and gives a breather after', () => {
    const s = newRun(1);
    s.nextHitAt = 1e9;
    s.parries = BOON_EVERY - 1;
    s.hearts = 2;
    strike(s, { hitAt: 0 });
    strike(s, { dir: 1, hitAt: 500 });
    parry(s, 0);
    expect(s.phase).toBe('boon');
    expect(s.strikes).toEqual([]);
    expect(new Set(s.offer).size).toBe(3);
    step(s, 10_000);
    expect(s.t).toBe(0); // Time stands still while you pick.
    const pick = s.offer[0]!;
    choose(s, pick);
    expect(s.phase).toBe('play');
    expect(s.nextHitAt).toBeGreaterThan(s.t + 1000);
    expect(Object.keys(BOONS)).toContain(pick);
  });
});
