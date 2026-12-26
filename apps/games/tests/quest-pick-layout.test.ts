/**
 * The pick step's TV layout (src/games/quest/moments/pickLayout.ts): every team's card fits the
 * screen with nothing cut off or overlapping, from 1 team to 8 and 1 to 24 people, on a 1280×720
 * TV and a 1920×1080 one; one team is a card in the middle, not a box across the screen; and the
 * waiting panel stays beside the cards.
 */
import { describe, expect, it } from 'vitest';
import { FACE_CAP, HERO_CAP, cardParts, pickGrid, waitingGrid, type PickGrid } from '../src/games/quest/moments/pickLayout';

/** The cards' space on each TV, in rem: the screen less the header, footer and padding (root font 16px at 720p, 21.12px at 1080p). */
const SCREENS = { '1280×720': { w: 74, h: 24 }, '1920×1080': { w: 85, h: 31 } } as const;

const EPS = 1e-6;

function checkFits(g: PickGrid, n: number, w: number, h: number) {
  expect(g.spots).toHaveLength(Math.max(1, n));
  for (const s of g.spots) {
    expect(s.x).toBeGreaterThanOrEqual(-EPS);
    expect(s.y).toBeGreaterThanOrEqual(-EPS);
    expect(s.x + g.w).toBeLessThanOrEqual(w + EPS);
    expect(s.y + g.h).toBeLessThanOrEqual(h + EPS);
  }
  // No two cards overlap.
  for (let i = 0; i < g.spots.length; i++)
    for (let j = i + 1; j < g.spots.length; j++) {
      const a = g.spots[i]!;
      const b = g.spots[j]!;
      const apart = a.x + g.w <= b.x + EPS || b.x + g.w <= a.x + EPS || a.y + g.h <= b.y + EPS || b.y + g.h <= a.y + EPS;
      expect(apart).toBe(true);
    }
}

/** What's inside a card fits inside it. */
function checkInside(g: PickGrid) {
  const p = g.parts;
  const iw = g.w - p.pad * 2;
  const ih = g.h - p.pad * 2;
  if (g.shape === 'tall') {
    expect(p.heroH + p.gap + p.peopleH).toBeLessThanOrEqual(ih + 0.01);
    expect(p.perRow * p.chipW).toBeLessThanOrEqual(iw + 0.01);
  } else {
    expect(p.heroW + p.gap * 1.5 + p.peopleW).toBeLessThanOrEqual(iw + 0.01);
    expect(p.peopleH).toBeLessThanOrEqual(ih + 0.01);
    expect(p.hero).toBeLessThanOrEqual(ih + 0.01);
  }
  expect(p.face).toBeLessThanOrEqual(p.chipW + EPS);
}

describe("the pick step's cards", () => {
  for (const [screen, { w, h }] of Object.entries(SCREENS))
    for (const size of [1, 2, 3])
      for (let n = 1; n <= 9; n++)
        it(`fit a ${screen} TV: ${n} cards, up to ${size} on a team`, () => {
          const g = pickGrid(n, w, h, size);
          checkFits(g, n, w, h);
          checkInside(g);
          // Big enough to read from the couch: the piece and every face.
          expect(g.parts.hero).toBeGreaterThan(5);
          expect(g.parts.face).toBeGreaterThan(1.9);
          expect(g.parts.name).toBeGreaterThanOrEqual(0.85);
        });

  it('makes one team a card in the middle, not a box across the screen', () => {
    for (const { w, h } of Object.values(SCREENS))
      for (const size of [1, 2, 3]) {
        const g = pickGrid(1, w, h, size);
        expect(g.w).toBeLessThan(w * 0.6);
        expect(g.parts.hero).toBeLessThanOrEqual(HERO_CAP + EPS);
        const s = g.spots[0]!;
        expect(Math.abs(s.x + g.w / 2 - w / 2)).toBeLessThan(0.01);
        expect(Math.abs(s.y + g.h / 2 - h / 2)).toBeLessThan(0.01);
      }
  });

  it('shrinks cards as teams come, and never grows a face past the cap', () => {
    const { w, h } = SCREENS['1920×1080'];
    let last = Infinity;
    for (let n = 1; n <= 8; n++) {
      const g = pickGrid(n, w, h, 3);
      const area = g.w * g.h;
      expect(area).toBeLessThanOrEqual(last + 0.01);
      expect(g.parts.face).toBeLessThanOrEqual(FACE_CAP * 1.25 + EPS);
      last = area;
    }
  });

  it('centers a short last row under the others (5 is 3 and 2, never 4 and 1)', () => {
    const { w, h } = SCREENS['1920×1080'];
    for (let n = 2; n <= 8; n++) {
      const g = pickGrid(n, w, h, 2);
      if (g.rows < 2) continue;
      const last = n - (g.rows - 1) * g.cols;
      expect(last).toBeGreaterThanOrEqual(Math.ceil(g.cols / 2));
      const row = g.spots.slice((g.rows - 1) * g.cols);
      const mid = (row[0]!.x + row[row.length - 1]!.x + g.w) / 2;
      expect(Math.abs(mid - w / 2)).toBeLessThan(0.01);
    }
  });

  it('gives The Library tall cards, each person\u2019s picture over their name', () => {
    for (const { w, h } of Object.values(SCREENS))
      for (let n = 1; n <= 8; n++) {
        const g = pickGrid(n, w, h, 1, true);
        expect(g.shape).toBe('tall');
        expect(g.parts.face).toBe(0);
        checkFits(g, n, w, h);
        expect(g.parts.hero).toBeGreaterThan(5);
      }
  });

  it('keeps the parts inside any card it is asked about', () => {
    for (const shape of ['tall', 'wide'] as const)
      for (const [cw, ch] of [
        [12, 14],
        [20, 12],
        [30, 20],
      ])
        for (const slots of [1, 2, 3]) {
          const p = cardParts(cw!, ch!, shape, slots);
          expect(p.face).toBeGreaterThanOrEqual(0);
          expect(p.hero).toBeGreaterThan(0);
          expect(p.perRow).toBeGreaterThanOrEqual(1);
          expect(p.perRow).toBeLessThanOrEqual(slots);
        }
  });
});

describe('the people not on a team yet', () => {
  for (const [screen, { w, h }] of Object.entries(SCREENS))
    for (const m of [1, 3, 8, 16, 24])
      for (const teams of [0, 2, 8])
        it(`fit beside the teams on a ${screen} TV: ${m} waiting, ${teams} teams`, () => {
          if (m + teams > 24) return; // 24 people at most
          const maxW = w * (!teams ? 0.6 : teams > 4 ? 0.22 : 0.3);
          const g = waitingGrid(m, h, maxW, teams > 4 ? 3.2 : 4.2);
          expect(g.w).toBeLessThanOrEqual(maxW + EPS);
          expect(g.h).toBeLessThanOrEqual(h + EPS);
          // Every face has a spot, and they fit the panel's width.
          expect(g.cols * g.chipW + (g.cols - 1) * 0.6 + 2.2).toBeLessThanOrEqual(g.w + 0.01);
          expect(g.face).toBeGreaterThan(m > 12 && teams > 4 ? 1.6 : 2.2);
          expect(g.name).toBeGreaterThanOrEqual(0.85);
          // Room for the cards: they keep at least two thirds of the screen once there are teams.
          if (teams) expect(g.w).toBeLessThanOrEqual(w * 0.31);
        });

  it('stays narrow: no more columns than it needs', () => {
    const g = waitingGrid(3, 30, 40);
    expect(g.cols).toBeLessThanOrEqual(2);
  });
});
