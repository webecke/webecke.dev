import { describe, expect, it } from 'vitest';
import { contrast, inkOn, INK, normalizeColor, PALETTE, textOn } from '../shared/color';
import { validateColor } from '../shared/validate';

describe('show colors', () => {
  it('takes any #RRGGBB, stored in capitals, and nothing else', () => {
    expect(normalizeColor('#ef5b6e')).toBe('#EF5B6E');
    expect(normalizeColor('#123ABC')).toBe('#123ABC');
    for (const bad of ['red', '#fff', '#12345g', 'EF5B6E', '#EF5B6E ', ' #EF5B6E', '#EF5B6E00', 'url(x)', '', null, 42, {}]) {
      expect(normalizeColor(bad)).toBeNull();
      expect(validateColor(bad).ok).toBe(false);
    }
    expect(validateColor('#abcdef')).toEqual({ ok: true, value: '#ABCDEF' });
  });

  it('has a dozen to pick from (with the wheel), all different, keeping the first six', () => {
    expect(PALETTE.length).toBe(11);
    expect(new Set(PALETTE.map((p) => p.c)).size).toBe(PALETTE.length);
    expect(PALETTE.slice(0, 6).map((p) => p.c)).toEqual(['#EF5B6E', '#1FA59A', '#4C7BEA', '#9B5DE5', '#F2A922', '#6DBB4A']);
    for (const p of PALETTE) expect(normalizeColor(p.c)).toBe(p.c);
  });

  it("puts readable text on any color: the palette's own, else white or ink", () => {
    for (const p of PALETTE) expect(textOn(p.c)).toBe(p.on);
    expect(textOn('#ffffff')).toBe(INK);
    expect(textOn('#FFFF66')).toBe(INK);
    expect(textOn('#000000')).toBe('#FFFFFF');
    expect(textOn('#1A237E')).toBe('#FFFFFF');
    for (const c of ['#123456', '#FEDCBA', '#00FF00', '#FF00FF', '#777777']) {
      expect(Math.max(contrast(c, '#FFFFFF'), contrast(c, INK))).toBe(contrast(c, textOn(c)));
    }
  });

  it('keeps a color that reads as text, and nudges one that does not until it does', () => {
    // The first color reads on white already: unchanged.
    expect(inkOn('#EF5B6E', '#FFFFFF')).toBe('#EF5B6E');
    for (const [color, bg] of [
      ['#FFFFFF', '#FFFFFF'],
      ['#FFFF66', '#FFFFFF'],
      ['#F2A922', '#FFFFFF'],
      ['#000000', '#2C221D'],
      ['#24407E', '#2C221D'],
      ['#3B2A5C', '#2C221D'],
    ] as const) {
      const ink = inkOn(color, bg);
      expect(ink).not.toBe(color);
      expect(contrast(ink, bg)).toBeGreaterThanOrEqual(3);
      expect(normalizeColor(ink)).toBe(ink);
    }
    // Pale goes darker on a light card; dark goes lighter on a dark one.
    expect(inkOn('#FFFF66', '#FFFFFF') < '#FFFF66').toBe(true);
    expect(inkOn('#24407E', '#2C221D') > '#24407E').toBe(true);
  });
});
