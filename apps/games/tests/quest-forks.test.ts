/**
 * The labels at a fork (src/games/quest/ways.ts): every fork's ways on every map get a
 * letter and a color in `next` order, the same on the TV's arrows and the phone's buttons,
 * and each arrow and badge sits where the TV can show it.
 */
import { describe, expect, it } from 'vitest';
import { MAP_IDS } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { ARROW_LEGS, WAY_LABELS, badgeIsClear, forkWays, mapForks, wayLabel, wayLetters } from '../src/games/quest/ways';

/** Relative luminance of a #rrggbb color (WCAG). */
function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('fork labels', () => {
  it('are A, B and C, each its own color, in lightness too, with a letter that reads on it', () => {
    expect(WAY_LABELS.map((l) => l.letter)).toEqual(['A', 'B', 'C']);
    expect(new Set(WAY_LABELS.map((l) => l.fill)).size).toBe(WAY_LABELS.length);
    for (const l of WAY_LABELS) expect(contrast(l.fill, l.ink), l.letter).toBeGreaterThanOrEqual(4.5);
    // Told apart without color: each pair of fills differs in lightness.
    for (let i = 0; i < WAY_LABELS.length; i++)
      for (let j = i + 1; j < WAY_LABELS.length; j++) expect(contrast(WAY_LABELS[i]!.fill, WAY_LABELS[j]!.fill), `${i} ${j}`).toBeGreaterThan(1.4);
    expect(wayLabel(0).letter).toBe('A');
    expect(() => wayLabel(WAY_LABELS.length)).toThrow();
    expect(wayLetters(2)).toBe('A or B');
    expect(wayLetters(3)).toBe('A, B or C');
  });

  it('has a fork to label on every map', () => {
    for (const id of MAP_IDS) expect(mapForks(MAPS[id]).length, id).toBeGreaterThan(0);
  });

  describe.each(MAP_IDS.map((id) => [id, MAPS[id]] as const))('on %s', (_, map) => {
    it.each(mapForks(map).map((f) => [f.fork, f.ways] as const))('fork %i: a label, arrow and clear badge for each way, in next order', (fork, ways) => {
      const here = map.spaces[fork]!;
      expect(ways.map((w) => w.i)).toEqual(here.next.map((_, i) => i));
      expect(ways.map((w) => w.label)).toEqual(here.next.map((_, i) => WAY_LABELS[i]));
      for (const w of ways) {
        // The arrow starts at the fork and goes down its own way.
        expect(w.spaces[0]).toBe(fork);
        expect(w.spaces[1]).toBe(here.next[w.i]);
        expect(w.spaces.length).toBeGreaterThanOrEqual(2);
        expect(w.spaces.length).toBeLessThanOrEqual(ARROW_LEGS + 1);
        for (let k = 1; k < w.spaces.length; k++) expect(map.spaces[w.spaces[k - 1]!]!.next).toContain(w.spaces[k]);
        expect(w.points[0]).toEqual({ x: here.x, y: here.y });
        expect(Number.isFinite(w.angle)).toBe(true);
        expect(badgeIsClear(map, ways, w.i), `badge ${w.label.letter}`).toBe(true);
      }
      // The ways' arrows don't share their first step.
      expect(new Set(ways.map((w) => w.spaces[1])).size).toBe(ways.length);
    });
  });

  it('has nothing for a space that is not a fork', () => {
    const map = MAPS.mountain;
    expect(forkWays(map, map.start)).toEqual([]);
    expect(forkWays(map, 999)).toEqual([]);
  });
});
