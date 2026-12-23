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

/** How far out along their needles faces may sit, and how wide one is, in the drawing's units. */
const FACE_LANES = [R - 26, R - 56, R - 86];
export const FACE = 27;

/** Where each needle's face sits: as far out as it can without covering another, else where it covers least. */
export function facePlaces(needles: readonly { key: string; at: number }[]): Map<string, { x: number; y: number }> {
  const placed = new Map<string, { x: number; y: number }>();
  for (const n of [...needles].sort((a, b) => a.at - b.at)) {
    let best = { x: 0, y: 0, room: -1 };
    for (const r of FACE_LANES) {
      const p = point(n.at, r);
      const room = Math.min(FACE, ...[...placed.values()].map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
      if (room > best.room) best = { ...p, room };
    }
    placed.set(n.key, { x: best.x, y: best.y });
  }
  return placed;
}
