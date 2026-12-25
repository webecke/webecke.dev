/**
 * Where a streamed race is on the TV (Buzzy Bee's meadow, Turkey Trot's farm): by the
 * phones, not the TV's own clock. Each phone plays its run on its own clock and streams its
 * time into the run; a phone that started a moment late, or dropped a few frames, is that
 * much behind the TV's clock, and the course on the TV would run ahead of what it shows.
 * So the TV draws the course at the middle of everyone still going (each as they last
 * said, plus the time since), and each runner offset by how far their own run is from it.
 */

export interface Heard {
  /** Their time into the run, as they last said. */
  t: number;
  /** When this page heard it (performance.now()). */
  heard: number;
  /** Out: it no longer moves on. */
  out: boolean;
}

/** A phone not heard from in this long has stopped streaming (gone, or asleep). */
export const STALE_MS = 1_500;
/**
 * Guess on past the last word for at most this long: a little over the time between words
 * (phones stream about every 80 ms), so the course runs smoothly, but not much further, or
 * a runner who's just been hit would already be behind the course when the TV hears it.
 */
const GUESS_MS = 200;

/** Where one runner is now, on its own run's clock. */
export const timeOf = (h: Heard, now: number) => (h.out ? h.t : h.t + Math.min(GUESS_MS, Math.max(0, now - h.heard)));

/**
 * The race's time now: the middle of those still going, or `fallback` (the TV's own clock
 * since GO) while nobody still going has been heard from lately. Null once everyone heard
 * from is out: the course waits where it is.
 */
export function paceOf(heard: Iterable<Heard>, now: number, fallback: number): number | null {
  let going = false;
  let any = false;
  const times: number[] = [];
  for (const h of heard) {
    any = true;
    if (h.out) continue;
    going = true;
    if (now - h.heard < STALE_MS) times.push(timeOf(h, now));
  }
  if (any && !going) return null;
  if (!times.length) return fallback;
  times.sort((a, b) => a - b);
  const mid = times.length >> 1;
  return times.length % 2 ? times[mid]! : (times[mid - 1]! + times[mid]!) / 2;
}
