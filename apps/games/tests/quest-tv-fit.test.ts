import { describe, expect, it } from 'vitest';
import { SLACK, perRow, rowWidth, rowsOf } from '../src/games/quest/moments/rows';
import { awardGroups } from '../src/games/quest/moments/awards';

describe('rows on the TV', () => {
  it('uses as few rows as fit, each as full as the others', () => {
    expect(perRow(12, 11)).toBe(6);
    expect(perRow(16, 15)).toBe(8);
    expect(perRow(24, 15)).toBe(12);
    expect(perRow(9, 11)).toBe(9);
    expect(perRow(7, 4)).toBe(4);
    expect(rowsOf(12, 11)).toBe(2);
    expect(rowsOf(25, 15)).toBe(2);
    expect(rowsOf(31, 15)).toBe(3);
  });

  it('never leaves one on a row by itself when it could be helped', () => {
    for (let most = 2; most <= 16; most++) {
      for (let n = 1; n <= 40; n++) {
        const per = perRow(n, most);
        expect(per).toBeLessThanOrEqual(most);
        expect(Math.ceil(n / per)).toBe(Math.ceil(n / most)); // no more rows than needed
        const last = n - per * (Math.ceil(n / per) - 1);
        expect(per - last).toBeLessThan(Math.ceil(n / per)); // rows differ by less than one each
      }
    }
  });

  it('copes with nothing, and with a cap under one', () => {
    expect(perRow(0, 5)).toBe(0);
    expect(rowsOf(0, 5)).toBe(0);
    expect(rowWidth(0, 5, 4, 1)).toBe(0);
    expect(perRow(3, 0)).toBe(1);
  });

  it('gives a width that holds the row and not one more', () => {
    const w = rowWidth(12, 11, 7, 1.4);
    expect(w).toBeCloseTo(6 * 7 + 5 * 1.4 + SLACK);
    expect(w).toBeLessThan(7 * 7 + 6 * 1.4);
  });
});

describe('Bonus Box awards', () => {
  const who = (name: string, title: string) => ({ name, title, picture: null });
  it('puts a tie on one card, in the order given', () => {
    const groups = awardGroups([who('Ann', 'Minigame star'), who('Ben', 'Minigame star'), who('Cat', 'Marble finder'), who('Ann', 'Duelist'), who('Dan', 'Duelist')]);
    expect(groups.map((g) => [g.title, g.who.map((w) => w.name)])).toEqual([
      ['Minigame star', ['Ann', 'Ben']],
      ['Marble finder', ['Cat']],
      ['Duelist', ['Ann', 'Dan']],
    ]);
  });
  it('is never more cards than titles', () => {
    const many = ['Minigame star', 'Marble finder', 'Duelist'].flatMap((t) => Array.from({ length: 8 }, (_, i) => who(`P${i}`, t)));
    expect(awardGroups(many)).toHaveLength(3);
  });
});
