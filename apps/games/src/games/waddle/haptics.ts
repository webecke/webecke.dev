/**
 * A little buzz as you play, on phones that can, and nothing at all elsewhere.
 *
 * - Android (Chrome and others with `navigator.vibrate`): real patterns, a tick, a
 *   stronger buzz and a celebration.
 * - iPhone: Safari has no `navigator.vibrate`. Since iOS 17.4 it plays the system haptic
 *   when an `<input type="checkbox" switch>` is toggled. Until iOS 26.4 a script could
 *   click the switch's label to get one; iOS 26.5 (WebKit PR #65327) stopped that, and
 *   now only a real tap counts. So the board lays a see-through label for a hidden switch
 *   over the squares (`tapThroughWanted`): the person's own tap lands on it, and the tap's
 *   click goes through to the switch only when the tap placed something (`takeTick`).
 *   iPhones get that one tick per tap: no stronger buzz or pattern is possible.
 * - Anything else (computers, older phones): nothing, quietly. iPads take the iPhone path,
 *   but have no haptics to play, so nothing happens there either.
 *
 * People turn it off on Waddle's page (`saveHaptics`); off means none of this runs.
 */
import type { Feel } from '../../../shared/waddle';
import { loadHaptics } from './storage';

/** Android patterns, in milliseconds: vibrate, pause, vibrate… */
const PATTERNS: Record<Feel, number | number[]> = {
  tick: 12,
  buzz: [90, 50, 90],
  celebrate: [30, 60, 30, 60, 30, 60, 140],
};

/** How long after a tap's pointerup its click may still let the iPhone tick through. */
const TICK_WINDOW_MS = 1000;

type Way = 'vibrate' | 'switch' | null;
let way: Way | undefined;

/** How this phone can buzz, if at all. Only touch screens: a computer has nothing to feel. */
function hapticsWay(): Way {
  if (way !== undefined) return way;
  way = null;
  try {
    if (window.matchMedia('(pointer: coarse)').matches) {
      if (typeof navigator.vibrate === 'function') way = 'vibrate';
      else if ('switch' in HTMLInputElement.prototype) way = 'switch';
    }
  } catch {
    // No window or matchMedia: no haptics.
  }
  return way;
}

/** This phone can buzz, so the on/off setting is worth showing. */
export function hapticsAvailable(): boolean {
  return hapticsWay() !== null;
}

/** iPhone: the board should lay the see-through label over its squares. */
export function tapThroughWanted(): boolean {
  return hapticsWay() === 'switch' && loadHaptics();
}

let armedAt = -Infinity;

/** Buzz, if this phone can and the setting is on. Call it while handling the tap itself. */
export function haptic(feel: Feel) {
  if (!loadHaptics()) return;
  const w = hapticsWay();
  if (w === 'vibrate') {
    try {
      navigator.vibrate(PATTERNS[feel]);
    } catch {
      // Some browsers throw instead of ignoring it; a missed buzz doesn't matter.
    }
  } else if (w === 'switch') {
    armedAt = performance.now();
  }
}

/** iPhone: a new tap is starting, so forget a tick that nobody tapped for (after a drag, say). */
export function startTap() {
  armedAt = -Infinity;
}

/** iPhone: the tap's click reached the label. True if it should go on to the switch and tick. */
export function takeTick(): boolean {
  const ok = performance.now() - armedAt < TICK_WINDOW_MS;
  armedAt = -Infinity;
  return ok;
}

/** Makes an `<input type="checkbox">` a switch: Safari draws it as one and plays its haptic. */
export function asSwitch(input: HTMLInputElement | null) {
  input?.setAttribute('switch', '');
}
