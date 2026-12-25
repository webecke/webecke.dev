/**
 * Follow the Box (shared/quest/minigames/followbox.ts): the shuffle from a seed, where the
 * marble ends up, the points, what an answer may be, and what pages see before the reveal.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import type { WatchData, WatchView } from '../shared/quest/kits/watch';
import {
  FOLLOW_INTRO_MS,
  FOLLOW_END_MS,
  FOLLOW_POINTS,
  FOLLOW_ROUNDS,
  followQuestion,
  followScore,
  followShowMs,
  followbox,
  marbleAt,
} from '../shared/quest/minigames/followbox';

let t = Date.parse('2026-12-25T19:00:00Z');
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => 0.25 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });
const step = (d: WatchData) => {
  t = Math.max(t, followbox.deadline(d)!);
  return followbox.timeout(d, ctx()) ?? d;
};
const ok = (c: { data: WatchData } | { error: string }): WatchData => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};

describe('Follow the Box', () => {
  it('shuffles the same way every time from a seed, and differently from another', () => {
    for (let r = 0; r < FOLLOW_ROUNDS.length; r++) expect(followQuestion(1234, r)).toEqual(followQuestion(1234, r));
    expect(followQuestion(1234, 0)).not.toEqual(followQuestion(1235, 0));
    expect(followQuestion(1234, 0).swaps).not.toEqual(followQuestion(1234, 1).swaps.slice(0, 5));
  });

  it('gets faster with more swaps each round, and the last has four Boxes', () => {
    const qs = FOLLOW_ROUNDS.map((_, r) => followQuestion(99, r));
    expect(qs.map((q) => q.boxes)).toEqual([3, 3, 3, 4]);
    expect(qs.map((q) => q.swaps.length)).toEqual(FOLLOW_ROUNDS.map((p) => p.swaps));
    for (let r = 1; r < 3; r++) {
      expect(qs[r]!.stepMs).toBeLessThan(qs[r - 1]!.stepMs);
      expect(qs[r]!.swaps.length).toBeGreaterThan(qs[r - 1]!.swaps.length);
    }
    // Not impossible: no swap quicker than about a third of a second.
    for (const q of qs) expect(q.stepMs).toBeGreaterThanOrEqual(300);
  });

  it('makes fair shuffles: two different places a swap, the marble’s Box in at least half, no pair three times running', () => {
    for (let seed = 1; seed < 300; seed++) {
      for (let r = 0; r < FOLLOW_ROUNDS.length; r++) {
        const q = followQuestion(seed * 7919, r);
        expect(q.start).toBeGreaterThanOrEqual(0);
        expect(q.start).toBeLessThan(q.boxes);
        let at = q.start;
        let moved = 0;
        q.swaps.forEach(([a, b], i) => {
          expect(a).toBeLessThan(b);
          expect(a).toBeGreaterThanOrEqual(0);
          expect(b).toBeLessThan(q.boxes);
          const before = q.swaps.slice(Math.max(0, i - 2), i);
          expect(before.length === 2 && before.every((s) => s[0] === a && s[1] === b)).toBe(false);
          if (at === a || at === b) moved++;
          at = at === a ? b : at === b ? a : at;
        });
        expect(moved * 2).toBeGreaterThanOrEqual(q.swaps.length);
      }
    }
  });

  it('follows the marble’s Box through the swaps', () => {
    const q = { boxes: 3, start: 0, swaps: [[0, 1], [1, 2], [0, 2], [0, 1]] as [number, number][], stepMs: 500 };
    expect([0, 1, 2, 3, 4].map((n) => marbleAt(q, n))).toEqual([0, 1, 2, 0, 1]);
    expect(marbleAt({ start: 2, swaps: [[0, 1]] })).toBe(2);
    // Every place ends up the answer somewhere.
    const ends = new Set(Array.from({ length: 60 }, (_, s) => marbleAt(followQuestion(s, 0))));
    expect([...ends].sort()).toEqual([0, 1, 2]);
  });

  it('times the show from the swaps', () => {
    const q = followQuestion(5, 2);
    expect(followShowMs(q)).toBe(FOLLOW_INTRO_MS + q.swaps.length * q.stepMs + FOLLOW_END_MS);
  });

  it('scores the right Box, a little more for a quick one, and nothing for the wrong one', () => {
    const q = followQuestion(42, 0);
    const right = marbleAt(q);
    const wrong = (right + 1) % q.boxes;
    expect(followScore(q, right, 400)).toBe(FOLLOW_POINTS + 2);
    expect(followScore(q, right, 2_000)).toBe(FOLLOW_POINTS + 1);
    expect(followScore(q, right, 5_000)).toBe(FOLLOW_POINTS);
    expect(followScore(q, wrong, 100)).toBe(0);
    expect(followScore(q, 3, 100)).toBe(0);
  });

  it('takes a place 0 to 3, nothing else', () => {
    for (const a of [0, 1, 2, 3]) expect(followbox.parse({ t: 'answer', answer: a })).toEqual({ t: 'answer', answer: a });
    for (const a of [-1, 4, 1.5, '1', null, undefined, [1], { slot: 1 }]) expect(followbox.parse({ t: 'answer', answer: a })).toBeNull();
  });

  it('sends the TV the start and the swaps, phones only how many Boxes, and nobody where the marble ends up, until the reveal', () => {
    let d = followbox.start(seats('Ann', 'Ben'), ctx());
    d = step(d);
    expect(d.phase).toBe('show');
    const v = followbox.view(d, looking(null)) as WatchView;
    const q = followQuestion(d.seed, 0);
    expect(v.clue).toEqual({ boxes: q.boxes, start: q.start, swaps: q.swaps, stepMs: q.stepMs });
    expect(v.truth).toBeNull();
    // A phone can't follow the swaps itself: it never gets them.
    const phone = followbox.view(d, looking('ann')) as WatchView;
    expect(phone.clue).toEqual({ boxes: 3 });
    expect(phone.truth).toBeNull();
    expect(v.showMs).toBe(followShowMs(q));
    d = step(d);
    expect(d.phase).toBe('answer');
    const right = marbleAt(q);
    t += 1_000;
    d = ok(followbox.apply(d, 'ann', followbox.parse({ t: 'answer', answer: right })!, ctx()));
    d = ok(followbox.apply(d, 'ben', followbox.parse({ t: 'answer', answer: (right + 1) % 3 })!, ctx()));
    expect(d.phase).toBe('reveal');
    const r = followbox.view(d, looking(null)) as WatchView;
    expect(r.truth).toEqual({ slot: right, boxes: 3 });
    expect(r.answers).toEqual([
      { seat: 'ann', answer: right, points: FOLLOW_POINTS + 2 },
      { seat: 'ben', answer: (right + 1) % 3, points: 0 },
    ]);
  });
});
