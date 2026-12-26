/** The rules of a press while sound is blocked (src/sound.ts), apart from the browser so tests can run them. */

/**
 * The events that may start sound: each is one Safari counts as the person's own, so a
 * resume() in it is let through (a mouse button going down, a click, a key, a finger
 * lifted). `pointerup` isn't: with a mouse, Safari doesn't count it.
 */
export const PRESS_EVENTS = ['mousedown', 'click', 'keydown', 'touchend'] as const;

/**
 * Whether a press starts blocked sound. On a button only its click does (Enter and Space
 * click it), so the sound button's own click still finds the sound blocked and turns it on.
 * Escape doesn't count (browsers don't let it start sound).
 */
export function wakes(type: string, key: string | undefined, onButton: boolean): boolean {
  if (type === 'keydown' && key === 'Escape') return false;
  if (type === 'click' || !onButton) return true;
  return type === 'keydown' && key !== 'Enter' && key !== ' ';
}

/** What a press on the sound button leaves it as: pressing it while sound is blocked means "yes, sound". */
export function afterPress(on: boolean, blocked: boolean): boolean {
  return blocked || !on;
}

/** The page's clock and the sound's clock at one moment: wall ms, and the AudioContext's seconds. */
export interface Tick {
  wall: number;
  audio: number;
}

/**
 * A context that says it's `running` but whose clock isn't moving (WebKit can leave one so
 * after focus, tab and audio route changes): over a second or more of the page's time, the
 * sound's clock went less than a quarter as far.
 */
export function clockStalled(before: Tick, after: Tick): boolean {
  const wall = (after.wall - before.wall) / 1000;
  if (wall < 1) return false;
  return after.audio - before.audio < wall * 0.25;
}

/**
 * What a press does to start sound, given the context there is (`state`, null for none):
 * nothing (it's playing), resume it, or close it and make a fresh one, there in the press.
 * Fresh when there's none, it's closed, its clock stands still, a press already failed to
 * resume it, or it has never played and no press has touched it yet: Safari only starts a
 * context made outside a press if it feels like it, and one made inside a press at once.
 */
export function pressPlan(c: { state: string | null; stalled: boolean; failed: boolean; everRan: boolean; pressed: boolean }): 'none' | 'resume' | 'fresh' {
  if (c.state === null || c.state === 'closed' || c.stalled || c.failed) return 'fresh';
  if (c.state === 'running') return 'none';
  return !c.everRan && !c.pressed ? 'fresh' : 'resume';
}
