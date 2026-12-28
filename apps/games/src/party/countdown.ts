/**
 * A party game's countdown alerts: when a clock on the TV reaches each of its last 5
 * seconds (`useTimerBeeps` in beeps.ts), and in Webecke Quest 10 seconds and 0 too
 * (`playCountdown` in its sound.ts); there the phone of whoever must choose buzzes at 10
 * and 5 (`buzzCountdown` in QuestPages.tsx).
 *
 * - Each mark sounds once, when the clock passes it: a re-render or a fresh view with the
 *   same deadline doesn't sound it again.
 * - A page that opens (or reloads) mid-countdown starts from there: it doesn't play the
 *   marks it missed. A countdown that starts under 10 seconds skips the 10.
 * - A page that slept through several marks (a tab in the background) plays only the
 *   latest.
 * - It goes by the screens' clock (src/party/clock.ts), so it stands still, silent, while
 *   the party's host has the game paused, and carries on after the Resume.
 * - A beep takes a moment to be heard, so with `lead` the alert is called that long before
 *   its mark, with how long is left (`inMs`) for the sound to be set to it (ahead.ts). If the
 *   countdown stops meanwhile the beep is taken back, and a fresh view of the same clock
 *   sounds it.
 * - The choice made, the countdown is gone (`endAt` null) and so are its alerts.
 */
import { useEffect, useRef } from 'react';
import { screenNow, screenTimeout } from './clock';

/** A second a countdown alerts at: 10 (the warning), 5 to 1 (the ticks), 0 (time's up). */
export type Mark = 10 | 5 | 4 | 3 | 2 | 1 | 0;

/** Every mark, latest last: Quest's TV's set. */
export const MARKS: readonly Mark[] = [10, 5, 4, 3, 2, 1, 0];
/** Quest's phones': a buzz at 10 and at 5. */
export const PHONE_MARKS: readonly Mark[] = [10, 5];

/** More time left than the least seen by this much is a new countdown, not the same one's clock catching up. */
export const RESTART_MS = 2_000;

/** What a mark sounds like: the 10-second warning, a tick of the last 5, or time's up. */
export const kindOf = (m: Mark): 'ten' | 'tick' | 'end' => (m === 10 ? 'ten' : m === 0 ? 'end' : 'tick');

/**
 * One look at a countdown: `left` ms to go now, `low` the least seen of it before (null on
 * the first look). Gives the least seen now, and the mark to sound, if it passed one since:
 * only the latest, if it passed several.
 */
export function alertStep(left: number, low: number | null, marks: readonly Mark[] = MARKS): { low: number; mark: Mark | null } {
  // The first look, or a new countdown: no catching up.
  if (low === null || left > low + RESTART_MS) return { low: left, mark: null };
  let mark: Mark | null = null;
  for (const m of marks) if (low > m * 1000 && m * 1000 >= left && (mark === null || m < mark)) mark = m;
  return { low: Math.min(low, left), mark };
}

/** How long until the next mark below `low` (the least seen), with `left` ms to go: null when none is left. */
export function nextMarkIn(left: number, low: number, marks: readonly Mark[] = MARKS): number | null {
  let next: Mark | null = null;
  for (const m of marks) if (m * 1000 < low && (next === null || m > next)) next = m;
  return next === null ? null : Math.max(0, left - next * 1000);
}

/** Sounds a mark, `inMs` from now. It may return a function that takes it back (true if it was still to be heard); anything else is ignored. */
export type Alert = (m: Mark, inMs: number) => unknown;

/** What a countdown remembers between looks: which countdown it is, and the least time seen of it. */
export interface Seen {
  key: string | null;
  low: number | null;
}

/**
 * Follows a countdown ending at `endAt` on the screens' clock, calling `alert` at each mark
 * as it passes. `seen` carries over from the countdown's last follow (a fresh view of it);
 * a different `key` is a different countdown. Returns the stop.
 */
export function followCountdown(endAt: number, key: string, seen: Seen, alert: Alert, marks: readonly Mark[] = MARKS, lead: () => number = () => 0): () => void {
  if (seen.key !== key) {
    seen.key = key;
    seen.low = null;
  }
  let stop = () => {};
  // The last mark alerted, which may still be to come.
  let takeBack = () => {};
  const look = () => {
    const left = endAt - screenNow();
    const low = seen.low;
    // The first look plays nothing, so it doesn't look ahead.
    const step = alertStep(low === null ? left : left - lead(), low, marks);
    seen.low = step.low;
    if (step.mark !== null) {
      const cancel = alert(step.mark, Math.max(0, left - step.mark * 1000));
      takeBack = () => {
        if (typeof cancel === 'function' && cancel() && seen.key === key) seen.low = low;
      };
    }
    const wait = nextMarkIn(left - lead(), step.low, marks);
    if (wait !== null) stop = screenTimeout(look, wait);
  };
  // On the screens' clock: right now, or after the Resume if they're paused.
  // This can look at once, which sets `stop` to the next look: so it's kept apart.
  const first = screenTimeout(look, 0);
  return () => {
    first();
    stop();
    takeBack();
  };
}

/**
 * Alerts a countdown's marks while `endAt` (on the screens' clock) is set; null stops it
 * and forgets it. `key` names the countdown (a turn and phase, a round), so a new one
 * starts afresh. Pass `marks` as a constant (`MARKS`, `PHONE_MARKS`), and `lead` too: a new one restarts it.
 */
export function useCountdownAlerts(endAt: number | null, key: string, alert: Alert, marks: readonly Mark[] = MARKS, lead?: () => number) {
  const seen = useRef<Seen>({ key: null, low: null });
  const latest = useRef(alert);
  latest.current = alert;
  useEffect(() => {
    if (endAt === null) {
      seen.current = { key: null, low: null };
      return;
    }
    return followCountdown(endAt, key, seen.current, (m, inMs) => latest.current(m, inMs), marks, lead);
  }, [endAt, key, marks, lead]);
}
