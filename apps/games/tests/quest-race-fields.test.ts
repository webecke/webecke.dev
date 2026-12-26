/**
 * How the score races' fields fit the TV (src/games/quest/minigames/field-layout.ts): Buzzy
 * Bee's name tags never cover one another, and Turkey Trot's lanes and Dash's floors fit
 * the stage without overlapping.
 */
import { describe, expect, it } from 'vitest';
import { gridFit, placeTags, type Tag } from '../src/games/quest/minigames/field-layout';

/** A little random, the same every run. */
function dice(seed: number) {
  let s = seed;
  return () => ((s = (s * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648);
}

describe('Buzzy Bee’s name tags', () => {
  const H = 24;
  const box = { x0: -240, reach: 30, top: 4, bottom: 556 };
  const tag = (x: number, y: number, w = 60, gone = false): Tag => ({ x, y, w, gone, left: 0, at: 0 });

  it('puts a lone bee’s name right behind it, at its height', () => {
    const [t] = placeTags([tag(104, 300)], H, box);
    expect(t!.at).toBe(300);
    expect(t!.left + t!.w).toBe(104 - 30);
  });

  it('never lets two names cover each other, however the bees bunch up', () => {
    const roll = dice(7);
    for (let round = 0; round < 300; round++) {
      const n = 2 + Math.floor(roll() * 11);
      // Most of the time they're all in one gap, often on the very same spot.
      const same = roll() < 0.3;
      const tags = Array.from({ length: n }, () =>
        tag(same ? 104 : 104 + (roll() - 0.5) * 60, same ? 280 : 200 + roll() * 160, 40 + roll() * 50, roll() < 0.2),
      );
      placeTags(tags, H, box);
      for (const [i, a] of tags.entries()) {
        expect(a.at - H / 2).toBeGreaterThanOrEqual(box.top);
        expect(a.at + H / 2).toBeLessThanOrEqual(box.bottom);
        for (const b of tags.slice(i + 1)) {
          const apart = a.left + a.w <= b.left || b.left + b.w <= a.left || Math.abs(a.at - b.at) >= H;
          expect(apart).toBe(true);
        }
      }
    }
  });

  it('keeps each name as near its own bee as there’s room for', () => {
    const tags = [tag(104, 300), tag(104, 300), tag(104, 300)];
    placeTags(tags, H, box);
    expect(tags.map((t) => Math.abs(t.at - 300)).sort((a, b) => a - b)).toEqual([0, H + 3, H + 3]);
  });

  it('goes in front of a bee with no room behind it', () => {
    const [t] = placeTags([tag(-200, 300)], H, box);
    expect(t!.left).toBe(-200 + 30);
  });
});

describe('Lanes and floors on the TV', () => {
  it('fit the stage, never overlapping, at 1080p and 720p', () => {
    for (const [w, h] of [[970, 830], [600, 520], [1400, 700], [500, 900]] as const) {
      for (let n = 1; n <= 12; n++) {
        for (const [aspect, extra] of [[480 / 190, 0], [728 / 928, 50]] as const) {
          const gap = 12;
          const { cols, width } = gridFit(n, w, h, { aspect, gap, extra, most: 3 });
          const rows = Math.ceil(n / cols);
          expect(cols * width + (cols - 1) * gap).toBeLessThanOrEqual(w);
          expect(rows * (width / aspect + extra) + (rows - 1) * gap).toBeLessThanOrEqual(h + 1);
          expect(width).toBeGreaterThan(0);
        }
      }
    }
  });

  it('puts many lanes side by side when that makes each bigger', () => {
    const one = gridFit(8, 970, 830, { aspect: 2.5, gap: 12, most: 1 });
    const best = gridFit(8, 970, 830, { aspect: 2.5, gap: 12, most: 3 });
    expect(best.cols).toBe(2);
    expect(best.width).toBeGreaterThan(one.width);
    // Three lanes have room for one column of big ones.
    expect(gridFit(3, 970, 830, { aspect: 2.5, gap: 12, most: 3 }).cols).toBe(1);
  });
});
