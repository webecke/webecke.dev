/**
 * The screens' clock: the time a game's countdowns, bars, wheels and fields are drawn by on
 * this page. It's this page's own clock, less the time the party's host has had the game
 * paused, so it stands still under the Paused cover and carries on from there after the
 * Resume, just as the room's game clock does (`gameNow` in shared/party/room.ts). Outside a
 * party, or until a game is paused, it's the page's own clock exactly.
 *
 * - `screenNow()` in place of `Date.now()`, `screenPerf()` in place of `performance.now()`
 *   (and of a frame's own time), for anything a game shows that counts time. Every time a
 *   screen works out (`now + endsIn`) must come from the same one, so they keep step.
 * - `screenTimeout` in place of `setTimeout`, for something due at a time on the screen.
 * - `useScreenNow` ticks a React screen along; `screensHeld()` and `useScreensHeld()` say
 *   it's paused, for a loop that should stop (a run on a phone).
 * - The room's pages hold it while the game is paused (`useHoldScreens` in PartyPages.tsx),
 *   and also pause every CSS animation but the cover's (`.screens-held` in src/styles.css).
 *
 * No game needs code of its own for this: its rules' clock is the room's.
 */
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';

/** The class on <html> while held: it stops CSS animations under the cover. */
export const HELD_CLASS = 'screens-held';

const perf = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** When it was held, on both clocks, or null while it runs. */
let heldAt: { wall: number; perf: number } | null = null;
/** How long it has stood still in all, before the hold now. */
let lost = 0;
const listeners = new Set<() => void>();

/** The time on the screens, as `Date.now()` would say it (ms since 1970, less the time paused). */
export function screenNow(): number {
  return (heldAt ? heldAt.wall : Date.now()) - lost;
}

/** The same clock as `performance.now()` would say it: for frames and short gaps. */
export function screenPerf(): number {
  return (heldAt ? heldAt.perf : perf()) - lost;
}

/** The screens are paused now. */
export function screensHeld(): boolean {
  return heldAt !== null;
}

/** Stops the screens' clock (`true`) or starts it again from where it stopped (`false`). */
export function holdScreens(on: boolean): void {
  if (on === (heldAt !== null)) return;
  if (on) heldAt = { wall: Date.now(), perf: perf() };
  else {
    lost += perf() - heldAt!.perf;
    heldAt = null;
  }
  // No document in tests (or the Worker's typecheck): only the clock then.
  const page = (globalThis as { document?: { documentElement: { classList: { toggle(c: string, on: boolean): unknown } } } }).document;
  page?.documentElement.classList.toggle(HELD_CLASS, on);
  for (const fn of [...listeners]) fn();
}

/** Hears every hold and start, until the returned function is called. */
export function onScreensHeld(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/**
 * Calls `fn` once `ms` have gone by on the screens' clock: later by however long they stand
 * paused meanwhile. Returns a function that cancels it.
 */
export function screenTimeout(fn: () => void, ms: number): () => void {
  const due = screenNow() + ms;
  let id: ReturnType<typeof setTimeout> | undefined;
  let done = false;
  const arm = () => {
    clearTimeout(id);
    if (done || heldAt) return;
    const left = due - screenNow();
    if (left > 0) id = setTimeout(arm, left);
    else {
      stop();
      fn();
    }
  };
  const off = onScreensHeld(arm);
  const stop = () => {
    done = true;
    clearTimeout(id);
    off();
  };
  arm();
  return stop;
}

/** Waits `ms` on the screens' clock. */
export const screenSleep = (ms: number) => new Promise<void>((done) => void screenTimeout(done, ms));

/** The screens are paused, for React. */
export function useScreensHeld(): boolean {
  return useSyncExternalStore(onScreensHeld, screensHeld, () => false);
}

/** The screens' time, updated every `every` ms while `on` (it stays put while paused). */
export function useScreenNow(on = true, every = 250): number {
  const [now, setNow] = useState(screenNow);
  useEffect(() => {
    if (!on) return;
    setNow(screenNow());
    const id = setInterval(() => setNow(screenNow()), every);
    return () => clearInterval(id);
  }, [on, every]);
  return now;
}

/** What the room says of a pause (`paused` in its view): null while the game's on. */
export type Paused = { resumesIn: number | null } | null;

/**
 * Holds the screens for a pause as the room has it: from now, and until its Resume's 3, 2, 1
 * is done (`resumesIn` from now), when the room's clock starts again. Returns the release.
 */
export function holdFor(paused: Paused): () => void {
  if (!paused) {
    holdScreens(false);
    return () => {};
  }
  holdScreens(true);
  const id = paused.resumesIn === null ? undefined : setTimeout(() => holdScreens(false), paused.resumesIn);
  return () => {
    clearTimeout(id);
    holdScreens(false);
  };
}

/**
 * A room page holds its screens while the game is paused (`paused` from the room's view,
 * or null once it's over), and lets go when it carries on or the page closes.
 */
export function useHoldScreens(paused: Paused | undefined): void {
  const on = !!paused;
  const resumesIn = paused?.resumesIn ?? null;
  // Before the screens draw, so a view that came with the pause already counts as held.
  useLayoutEffect(() => holdFor(on ? { resumesIn } : null), [on, resumesIn]);
}
