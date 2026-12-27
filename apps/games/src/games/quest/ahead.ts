/**
 * Plays a sound so it's heard at a moment known ahead: the die landing, each hop of a walk,
 * the wheel's pegs, a countdown's beeps. Asked for only as the picture gets there, a sound
 * is always late: the timer or frame runs late, then the browser takes a while to get it to
 * the speakers. So this wakes `SLACK_MS` early and gives the sound to the audio clock, set
 * to start at the moment less what the browser says it takes (`outputLead` in
 * src/soundEngine.ts, capped, so it can't be heard early).
 *
 * The moment is on the screens' clock (src/party/clock.ts): a pause takes back a sound that
 * hasn't started, and it plays after the Resume, at its time. A sound past its moment plays
 * at once, or not at all if it's more than `late` ms past (a page that slept shouldn't play
 * a walk's hops all together).
 */
import { onScreensHeld, screenPerf, screenTimeout, screensHeld } from '../../party/clock';
import { engine } from '../../sound';

/** Woken this long before a sound has to start, for a timer that runs late. */
export const SLACK_MS = 60;
/** For sounds that come in a row: one this late is dropped. */
export const LATE_MS = 150;

/** How long before its moment a sound is given to the audio clock, in ms. */
export const soundAhead = (): number => SLACK_MS + engine.lead() * 1000;

/** Stops a sound still to come. True if it hadn't been heard yet. */
export type Cancel = () => boolean;

/**
 * Has `start` heard `ms` from now. `start` gets how many seconds from now to start on the
 * audio clock, and returns how to take the sound back (null if it can't play now).
 */
export function soundIn(ms: number, start: (at: number) => (() => void) | null, late = Infinity): Cancel {
  const due = screenPerf() + ms;
  let state: 'waiting' | 'set' | 'done' = 'waiting';
  let clear = () => {};
  let off = () => {};
  const finish = () => {
    state = 'done';
    clear();
    off();
  };
  const go = () => {
    const left = due - screenPerf();
    if (-left > late) return finish();
    const at = Math.max(0, left / 1000 - engine.lead());
    const undo = start(at);
    if (left <= 0 || !undo) return finish();
    state = 'set';
    const starts = due - left + at * 1000;
    off = onScreensHeld(() => {
      // Already on its way to the speakers: nothing can take it back, so let it play.
      if (!screensHeld() || screenPerf() >= starts) return;
      undo();
      wait();
    });
    clear = screenTimeout(finish, left);
    takeBack = undo;
  };
  let takeBack = () => {};
  function wait() {
    off();
    clear();
    state = 'waiting';
    const left = due - screenPerf() - soundAhead();
    if (left > 0 || screensHeld()) clear = screenTimeout(go, Math.max(0, left));
    else go();
  }
  wait();
  return () => {
    if (state === 'done') return false;
    if (state === 'set') takeBack();
    finish();
    return true;
  };
}
