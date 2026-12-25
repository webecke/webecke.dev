/** Small helpers the boards' scenery shares: a seeded random, so it's the same on every screen, and rounding. No React. */

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rounded to a tenth, for short path data. */
export const n1 = (v: number) => Math.round(v * 10) / 10;
