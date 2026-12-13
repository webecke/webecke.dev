// How a round looks: its turn and colors (src/games/waddle/view.ts).
import { describe, expect, it } from 'vitest';
import { seededRandom } from '../shared/waddle';
import { PALETTE, isView, randomView } from '../src/games/waddle/view';

describe('a new look', () => {
  it('turns the board one of eight ways and gives every floe its own color', () => {
    const rand = seededRandom(7);
    const turns = new Set<number>();
    const colors = new Set<number>();
    for (let i = 0; i < 200; i++) {
      for (const size of [5, 6, 7, 8, 9]) {
        const v = randomView(size, rand);
        expect(isView(v, size)).toBe(true);
        turns.add(v.turn);
        v.colors.forEach((c) => colors.add(c));
      }
    }
    expect([...turns].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // Every color in the palette gets used, and none outside it.
    expect([...colors].sort((a, b) => a - b)).toEqual([...Array(PALETTE).keys()]);
  });

  it('mixes the colors up, rather than always the same ones in order', () => {
    const rand = seededRandom(11);
    const firsts = new Set(Array.from({ length: 50 }, () => randomView(5, rand).colors.join(',')));
    expect(firsts.size).toBeGreaterThan(40);
  });
});
