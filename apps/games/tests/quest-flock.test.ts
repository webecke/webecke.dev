/**
 * Count the Flock (shared/quest/minigames/flock.ts): the flock from a seed, that every
 * runner can be counted, the scoring, and the count kept from pages until the reveal.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { WatchData, WatchView } from '../shared/quest/kits/watch';
import {
  FLOCK_LEAD_MS,
  FLOCK_REVEAL_MS,
  FLOCK_ROUNDS,
  STAGE_H,
  STAGE_W,
  flock,
  flockPoints,
  makeFlock,
  parseFlockAnswer,
  runnerAt,
  type FlockClue,
} from '../shared/quest/minigames/flock';

const SEEDS = Array.from({ length: 150 }, (_, i) => (i * 2654435761) >>> 0);

describe('Count the Flock', () => {
  it('makes the same flock from the same seed and round, and another from another', () => {
    expect(makeFlock(1234, 1)).toEqual(makeFlock(1234, 1));
    expect(makeFlock(1234, 1)).not.toEqual(makeFlock(1235, 1));
    expect(makeFlock(1234, 0)).not.toEqual(makeFlock(1234, 1));
  });

  it('counts the goats it runs, a bigger flock each round, with decoys from round 2', () => {
    for (const seed of SEEDS) {
      const flocks = FLOCK_ROUNDS.map((_, r) => makeFlock(seed, r));
      flocks.forEach((f, r) => {
        const plan = FLOCK_ROUNDS[r]!;
        const goats = f.runners.filter((x) => x.kind === 'goat').length;
        expect(f.count).toBe(goats);
        // Nobody is left out for lack of room.
        expect(goats).toBeGreaterThanOrEqual(plan.goats[0]);
        expect(goats).toBeLessThanOrEqual(plan.goats[1]);
        expect(f.runners.filter((x) => x.kind === 'sheep').length).toBeGreaterThanOrEqual(plan.sheep[0]);
        expect(f.runners.filter((x) => x.kind === 'dog')).toHaveLength(plan.dogs);
      });
      expect(flocks[0]!.runners.every((x) => x.kind === 'goat')).toBe(true);
      expect(flocks[0]!.count).toBeLessThan(flocks[1]!.count);
      expect(flocks[1]!.count).toBeLessThan(flocks[2]!.count);
    }
  });

  it('puts every runner wholly on the meadow for a while during the show', () => {
    for (const seed of SEEDS) {
      for (let round = 0; round < FLOCK_ROUNDS.length; round++) {
        const f = makeFlock(seed, round);
        for (const r of f.runners) {
          expect(r.start).toBeGreaterThanOrEqual(FLOCK_LEAD_MS);
          let whole = 0;
          for (let t = 0; t <= f.showMs; t += 10) {
            const at = runnerAt(r, t);
            if (at.on && at.x - at.w / 2 >= 0 && at.x + at.w / 2 <= STAGE_W && at.y - at.h >= 0 && at.y <= STAGE_H) whole += 10;
          }
          // Not a frame: long enough to see and count.
          expect(whole, `seed ${seed} round ${round}`).toBeGreaterThanOrEqual(1_000);
        }
      }
    }
  });

  it('never runs two in a lane into each other', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const f = makeFlock(seed, 2);
      const lanes = new Map<number, typeof f.runners>();
      for (const r of f.runners) lanes.set(r.y, [...(lanes.get(r.y) ?? []), r]);
      for (const lane of lanes.values()) {
        expect(new Set(lane.map((r) => `${r.dir}:${r.dur}`)).size).toBe(1);
        for (let t = 0; t <= f.showMs; t += 20) {
          const on = lane.map((r) => runnerAt(r, t)).filter((a) => a.on).sort((a, b) => a.x - b.x);
          for (let i = 1; i < on.length; i++) expect(on[i]!.x - on[i - 1]!.x).toBeGreaterThanOrEqual(on[i]!.w * 0.98);
        }
      }
    }
  });

  it('scores exact 5, then 3, 2 and 1 a step off, a step a tenth of the flock', () => {
    expect([8, 9, 7, 10, 11, 12, 30].map((a) => flockPoints(8, a))).toEqual([5, 3, 3, 2, 1, 0, 0]);
    // 25 goats: a step is 3.
    expect([25, 27, 28, 29, 31, 34, 35].map((a) => flockPoints(25, a))).toEqual([5, 3, 3, 2, 2, 1, 0]);
  });

  it('takes a whole number from 0 to 199, and nothing else', () => {
    expect([0, 7, 199].map(parseFlockAnswer)).toEqual([0, 7, 199]);
    for (const raw of [-1, 200, 1.5, '7', null, undefined, NaN, Infinity]) expect(parseFlockAnswer(raw)).toBeNull();
  });

  it('tells phones which kinds ran from round 2, still not how many', () => {
    const seats = ['Ann', 'Ben'].map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
    let t = Date.parse('2026-12-25T19:00:00Z');
    const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => 0.42 });
    let d = flock.start(seats, ctx());
    // On to round 3's show: everything times out.
    while (d.round < 2 || d.phase !== 'show') {
      t = d.until;
      d = flock.timeout(d, ctx())!;
    }
    const kinds = new Set(makeFlock(d.seed, 2).runners.map((r) => r.kind));
    const phone = flock.view(d, { seat: 'ann', host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: false, runner: false, now: t }) as WatchView;
    expect(phone.clue).toEqual({ kinds: (['goat', 'sheep', 'dog'] as const).filter((k) => kinds.has(k)) });
    expect(kinds.has('dog')).toBe(true);
  });

  it('sends the TV the paths, phones only the kinds, and nobody the count until the reveal, then scores everyone', () => {
    let t = Date.parse('2026-12-25T19:00:00Z');
    const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => 0.42 });
    const look = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
    const seats = ['Ann', 'Ben', 'Cat'].map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
    const next = (d: WatchData) => {
      t = d.until;
      return flock.timeout(d, ctx())!;
    };
    let d = next(flock.start(seats, ctx()));
    expect(d.phase).toBe('show');
    const count = makeFlock(d.seed, 0).count;
    // The TV gets the runners to draw, never the count.
    const tv = flock.view(d, look(null)) as WatchView;
    expect(tv.truth).toBeNull();
    const clue = tv.clue as FlockClue;
    expect(clue.runners.length).toBeGreaterThan(0);
    expect('count' in clue).toBe(false);
    // A phone only asks: it gets which kinds ran, and nothing to count.
    const phone = flock.view(d, look('ann')) as WatchView;
    expect(phone.truth).toBeNull();
    expect(phone.clue).toEqual({ kinds: ['goat'] });
    d = next(d);
    expect(d.phase).toBe('answer');
    for (const [k, a] of [['ann', count], ['ben', count + 1], ['cat', count + 9]] as const) {
      const r = flock.apply(d, k, flock.parse({ t: 'answer', answer: a })!, ctx());
      if ('error' in r) throw new Error(r.error);
      d = r.data;
    }
    expect(d.phase).toBe('reveal');
    expect(d.until - t).toBe(FLOCK_REVEAL_MS);
    const v = flock.view(d, look(null)) as WatchView;
    expect(v.truth).toBe(count);
    expect(Object.fromEntries(v.answers!.map((a) => [a.seat, a.points]))).toEqual({ ann: 5, ben: 3, cat: 0 });
  });
});
