/** Where things sit on Tuned In's dial (Dial.tsx), in its drawing's units. */
import { DIAL_MAX } from '../../../shared/tuned/online';

export const W = 320;
export const CX = 160;
export const CY = 172;
export const H = CY + 18;
export const R = 148;

/** A notch's angle: π at the left end, 0 at the right. */
const angle = (v: number) => Math.PI - (v / DIAL_MAX) * Math.PI;
export const point = (v: number, r: number) => ({
  x: CX + r * Math.cos(angle(v)),
  y: CY - r * Math.sin(angle(v)),
});

/** How wide a face is, and how far out their middles sit: just outside the rim and the signal's spark. */
export const FACE = 27;
const FACE_R = R + 30;
/** The room a dial with faces round it needs, past the sides and the top. */
export const PAD = { x: 34, top: 24 };
/** The least notches between two faces for them not to touch. */
const FACE_GAP = ((2 * Math.asin((FACE + 1) / 2 / FACE_R)) / Math.PI) * DIAL_MAX;

/**
 * Where each needle's face sits, round the outside of the dial: at the needle's end, or
 * where people tuned close together, moved along the edge as little as it takes for them
 * not to cover each other, still in order. A full room (15 needles) always fits.
 */
export function facePlaces(needles: readonly { key: string; at: number }[]): Map<string, { x: number; y: number }> {
  const sorted = [...needles].sort((a, b) => a.at - b.at);
  // Groups pushed together, each centered on where its people pointed.
  const groups: { sum: number; n: number }[] = [];
  sorted.forEach((needle, i) => {
    let g = { sum: needle.at - i * FACE_GAP, n: 1 };
    for (let last = groups.at(-1); last && last.sum / last.n > g.sum / g.n; last = groups.at(-1)) {
      groups.pop();
      g = { sum: g.sum + last.sum, n: g.n + last.n };
    }
    groups.push(g);
  });
  const most = DIAL_MAX - (sorted.length - 1) * FACE_GAP;
  const starts = groups.flatMap((g) => Array.from({ length: g.n }, () => Math.max(0, Math.min(most, g.sum / g.n))));
  return new Map(sorted.map((needle, i) => [needle.key, point(starts[i]! + i * FACE_GAP, FACE_R)]));
}
