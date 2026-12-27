import { describe, expect, it } from 'vitest';
import { SLACK, perRow, rowWidth, rowsOf } from '../src/games/quest/moments/rows';
import { awardGroups } from '../src/games/quest/moments/awards';
import { APART_MS, CARD, FLIP_MS, SIDES_SHOWN_MS, SIDE_HEAD, STAGE, flipsAt, sideBox, sidesLayout } from '../src/games/quest/moments/sidesLayout';
import { SIDES_MS } from '../shared/quest/rules';
import type { SideColor, SpaceColor } from '../shared/quest/sides';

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

describe('taking sides', () => {
  type Spot = { x: number; y: number };
  const clear = (spots: Spot[], x: number, y: number, w: number, h: number) => {
    for (const [i, s] of spots.entries()) {
      expect(s.x).toBeGreaterThanOrEqual(x - 0.01);
      expect(s.y).toBeGreaterThanOrEqual(y - 0.01);
      expect(s.x + CARD.w).toBeLessThanOrEqual(x + w + 0.01);
      expect(s.y + CARD.h).toBeLessThanOrEqual(y + h + 0.01);
      for (const o of spots.slice(i + 1)) expect(Math.abs(s.x - o.x) >= CARD.w || Math.abs(s.y - o.y) >= CARD.h).toBe(true);
    }
  };
  it('every split of up to 8 pieces fits, together and on its side, with no card over another', () => {
    for (let n = 1; n <= 8; n++) {
      for (let mask = 0; mask < 2 ** n; mask++) {
        const color = Array.from({ length: n }, (_, i): SideColor => ((mask >> i) & 1 ? 'red' : 'blue'));
        const at = sidesLayout(color);
        clear(at.map((s) => s!.together), 0, 0, STAGE.w, STAGE.h);
        for (const c of ['red', 'blue'] as const) clear(at.filter((_, i) => color[i] === c).map((s) => s!.apart), sideBox(c).x, SIDE_HEAD, sideBox(c).w, STAGE.h - SIDE_HEAD);
      }
    }
    expect(sidesLayout(['red', null, 'blue'])[1]).toBeNull();
  });
  it('fits the TV, which is about 90 by 50 rem', () => {
    expect(STAGE.w).toBeLessThanOrEqual(88);
    expect(STAGE.h + 9.4 + 1.6).toBeLessThanOrEqual(48);
  });
  it('lands every coin before the sides part, and tells phones after', () => {
    for (let n = 1; n <= 8; n++) {
      const from = Array.from({ length: n }, (): SpaceColor => 'green');
      const flips = flipsAt({ from, color: from.map((): SideColor => 'red') });
      expect(Math.max(...flips.map((f) => f!))).toBeLessThanOrEqual(APART_MS - 200);
      expect(Math.min(...flips.map((f) => f!))).toBeGreaterThan(FLIP_MS);
    }
    expect(flipsAt({ from: ['red', 'green', 'green'], color: ['red', null, 'blue'] })[1]).toBeNull();
    expect(SIDES_SHOWN_MS).toBeGreaterThanOrEqual(APART_MS + 700);
    expect(SIDES_SHOWN_MS).toBeLessThan(SIDES_MS - 2_000);
  });
});
