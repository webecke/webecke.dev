/**
 * How fast the belt is shown. The rules don't care: they run in ticks, and a round's time
 * is its ticks, so the speed only changes how long a tick takes on screen.
 *
 * The normal pace (1x) is medium on every level: a tick every 250 ms, slower than the
 * 150 ms the belt used to run at. The speed button switches to 2x (a tick every 125 ms),
 * and back.
 */
import type { Speed } from './storage';

/** One tick at the normal 1x pace. */
export const NORMAL_TICK_MS = 250;

export function tickMs(speed: Speed): number {
  return NORMAL_TICK_MS / speed;
}
