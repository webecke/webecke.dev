import { loadHaptics } from './storage';
/** Android patterns, in milliseconds: vibrate, pause, vibrate… */
const PATTERNS = {
    tick: 12,
    buzz: [90, 50, 90],
    celebrate: [30, 60, 30, 60, 30, 60, 140],
};
/** How long after a tap's pointerup its click may still let the iPhone tick through. */
const TICK_WINDOW_MS = 1000;
let way;
/** How this phone can buzz, if at all. Only touch screens: a computer has nothing to feel. */
function hapticsWay() {
    if (way !== undefined)
        return way;
    way = null;
    try {
        if (window.matchMedia('(pointer: coarse)').matches) {
            if (typeof navigator.vibrate === 'function')
                way = 'vibrate';
            else if ('switch' in HTMLInputElement.prototype)
                way = 'switch';
        }
    }
    catch {
        // No window or matchMedia: no haptics.
    }
    return way;
}
/** This phone can buzz, so the on/off setting is worth showing. */
export function hapticsAvailable() {
    return hapticsWay() !== null;
}
/** iPhone: the board should lay the see-through label over its squares. */
export function tapThroughWanted() {
    return hapticsWay() === 'switch' && loadHaptics();
}
let armedAt = -Infinity;
/** Buzz, if this phone can and the setting is on. Call it while handling the tap itself. */
export function haptic(feel) {
    if (!loadHaptics())
        return;
    const w = hapticsWay();
    if (w === 'vibrate') {
        try {
            navigator.vibrate(PATTERNS[feel]);
        }
        catch {
            // Some browsers throw instead of ignoring it; a missed buzz doesn't matter.
        }
    }
    else if (w === 'switch') {
        armedAt = performance.now();
    }
}
/** iPhone: a new tap is starting, so forget a tick that nobody tapped for (after a drag, say). */
export function startTap() {
    armedAt = -Infinity;
}
/** iPhone: the tap's click reached the label. True if it should go on to the switch and tick. */
export function takeTick() {
    const ok = performance.now() - armedAt < TICK_WINDOW_MS;
    armedAt = -Infinity;
    return ok;
}
/** Makes an `<input type="checkbox">` a switch: Safari draws it as one and plays its haptic. */
export function asSwitch(input) {
    input?.setAttribute('switch', '');
}
