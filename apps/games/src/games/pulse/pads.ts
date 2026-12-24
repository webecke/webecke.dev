/**
 * Where Pulse's pads are on the ring, and which one a touch is on. No DOM, so the tests
 * (and the Worker's type check) can read it.
 */
import { LANES } from '../../../shared/pulse/chart';

/** The angle of a pad: 0 at the top, going clockwise every 45°. */
export const laneAngle = (lane: number) => -Math.PI / 2 + (lane * 2 * Math.PI) / LANES;

/**
 * Which pad a point is on, from where it is around the middle, or null too near the
 * middle. `x`, `y` are fractions of the canvas, 0 to 1. A finger sliding from one pad to
 * the next only changes pad once it's well over (`keep`: the pad it's on now).
 */
export function laneAt(x: number, y: number, keep: number | null = null): number | null {
  const dx = x - 0.5;
  const dy = y - 0.5;
  if (Math.hypot(dx, dy) < 0.08) return keep;
  const a = Math.atan2(dy, dx) + Math.PI / 2; // 0 at the top, clockwise
  const sector = (2 * Math.PI) / LANES;
  const pos = (((a / sector) % LANES) + LANES) % LANES;
  const lane = Math.round(pos) % LANES;
  if (keep !== null && keep !== lane) {
    // Within a fifth of a pad of the line between them: stay.
    const fromKeep = Math.abs(((pos - keep + LANES / 2) % LANES + LANES) % LANES - LANES / 2);
    if (fromKeep < 0.5 + 0.2) return keep;
  }
  return lane;
}
