import { describe, expect, it } from 'vitest';
import type { RoundResult } from '../shared/tuned/online';
import { tunedAwards } from '../src/games/tuned/awards';
import { finaleBeats, finaleHoldMs, placesOf } from '../src/party/beats';

describe('the finale on the TV', () => {
  it('shares places for ties, and skips the ones after', () => {
    expect(placesOf([5, 9, 9, 2])).toEqual([3, 1, 1, 4]);
  });

  it('shows 3rd, 2nd and the winner, and only then 4th place down, however many play', () => {
    for (let n = 2; n <= 16; n++) {
      const b = finaleBeats(Array.from({ length: n }, (_, i) => i + 1));
      const order = [...[3, 2, 1].flatMap((p) => b.steps[p] ?? []), ...b.rest, b.awards];
      expect(order).toEqual([...order].sort((x, y) => x - y));
      expect(new Set(order).size).toBe(n + 1);
      expect(b.drum!).toBeLessThan(b.win!);
      expect(b.win!).toBeLessThan(10);
    }
  });

  it('moves the podium aside after the winner and before the list, and only when there is one', () => {
    for (const quick of [false, true]) {
      const b = finaleBeats([1, 2, 3, 4], { quick });
      expect(b.slide!).toBeGreaterThan(b.win!);
      expect(b.rest[0]!).toBeGreaterThan(b.slide!);
      expect(finaleBeats([1, 2, 3], { quick }).slide).toBeNull();
    }
  });

  it('gives a tie one step, with no gap for the places it skips', () => {
    const b = finaleBeats([1, 1, 3]);
    expect(Object.keys(b.steps)).toEqual(['1', '3']);
  });

  it('has no podium, drumroll or wait when nobody won', () => {
    const b = finaleBeats([1, 1, 1], { crowned: false });
    expect(b).toMatchObject({ steps: {}, drum: null, win: null });
    expect(b.rest).toHaveLength(3);
    expect(finaleHoldMs([1, 1, 1], false)).toBe(0);
  });

  it('keeps phones quiet until the TV has shown the winner', () => {
    const places = [1, 2, 3, 4];
    expect(finaleHoldMs(places, true)).toBeGreaterThan(finaleBeats(places).win! * 1000);
  });
});

describe('Tuned In’s awards', () => {
  const round = (giver: string, clue: string, signal: number, giverPoints: number, needles: [string, number, number][]): RoundResult => ({
    n: 1,
    giver,
    giverName: giver,
    left: 'Cold',
    right: 'Hot',
    clue,
    signal,
    giverPoints,
    needles: needles.map(([key, at, points]) => ({ key, name: key, at, points })),
  });

  it('finds the best clue, the best ear and the worst miss', () => {
    const history = [
      round('Ann', 'soup', 50, 6, [['Ben', 53, 3], ['Cat', 47, 3]]),
      round('Ben', 'lava', 90, 6, [['Ann', 90, 5], ['Cat', 10, 0]]),
      round('Cat', 'snow', 10, 6, [['Ann', 11, 5], ['Ben', 12, 3]]),
    ];
    expect(tunedAwards(history)).toEqual([
      { id: 'clue', key: 'Cat', name: 'Cat', detail: '“snow”' },
      { id: 'ear', key: 'Ann', name: 'Ann', detail: 'Locked on twice' },
      { id: 'lost', key: 'Cat', name: 'Cat', detail: 'Way off on “lava”' },
    ]);
  });

  it('leaves out what nobody earned', () => {
    expect(tunedAwards([])).toEqual([]);
    expect(tunedAwards([round('Ann', 'soup', 50, 0, [])])).toEqual([]);
  });
});
