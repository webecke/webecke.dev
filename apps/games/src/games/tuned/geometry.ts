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

/** How wide faces may be, biggest first: a crowd at one spot gets smaller ones, so its stack isn't so tall. */
export const FACE_SIZES = [27, 23, 19, 16] as const;
/** Faces start past the rim and the arrow at the answer. */
const FACES_FROM = R + 22;
/** How deep the layers may get before the next size down is tried: four of the biggest. */
const FACES_DEEP = 4 * (FACE_SIZES[0] + 1);
/** The room a dial with one layer of faces needs, past the sides and the top. */
const PAD = { side: 40, top: 30 };

export interface Faces {
  size: number;
  places: Map<string, { x: number; y: number }>;
}

/**
 * Where each needle's face sits: outside the dial, right in line with its needle. One that
 * would cover another moves further out, a layer at a time, until it doesn't.
 */
export function facePlaces(needles: readonly { key: string; at: number }[]): Faces {
  const sorted = [...needles].sort((a, b) => a.at - b.at);
  let faces: Faces = { size: FACE_SIZES[0], places: new Map() };
  for (const size of FACE_SIZES) {
    const places: Faces['places'] = new Map();
    let layers = 0;
    for (const n of sorted) {
      let layer = 0;
      const spot = () => point(n.at, FACES_FROM + size / 2 + layer * (size + 1));
      while ([...places.values()].some((q) => Math.hypot(q.x - spot().x, q.y - spot().y) < size + 0.5)) layer++;
      places.set(n.key, spot());
      layers = Math.max(layers, layer + 1);
    }
    faces = { size, places };
    if (layers * (size + 1) <= FACES_DEEP) break;
  }
  return faces;
}

/** The room these faces need past the dial's drawing, and never less than one layer's. */
export function roomFor({ size, places }: Faces): { left: number; right: number; top: number } {
  const spots = [...places.values()];
  const reach = size / 2 + 2;
  return {
    left: Math.max(PAD.side, ...spots.map((p) => reach - p.x)),
    right: Math.max(PAD.side, ...spots.map((p) => p.x + reach - W)),
    top: Math.max(PAD.top, ...spots.map((p) => reach - p.y)),
  };
}
