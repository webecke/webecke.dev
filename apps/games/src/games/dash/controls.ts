/**
 * Reading a touch on Dungeon Dash's board, as plain math (tests/dash-controls.test.ts): a
 * swipe is one step the way it went; a tap steps toward where it landed, or waits on
 * yourself.
 */
import type { Dir } from '../../../shared/dash';

/** How far a finger moves before a touch is a swipe, not a tap, in CSS pixels. */
export const SWIPE_PX = 24;

/** The way a swipe went (0 up, 1 right, 2 down, 3 left), or null while it's still a tap. */
export function swipeDir(dx: number, dy: number, min = SWIPE_PX): Dir | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < min) return null;
  return ax > ay ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
}

/**
 * A tap `dx`, `dy` squares from the middle of your square: a step toward it, along
 * whichever way is further, or a wait on your own square.
 */
export function tapDir(dx: number, dy: number): Dir | 'wait' {
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return 'wait';
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
}
