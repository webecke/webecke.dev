/**
 * The sounds of the events a TV plays one after another (usePlayback.ts), each asked for as
 * soon as its time is known: `next` sets the coming event's sound while this one still
 * shows, and `start` plays it only if nothing set it.
 */
import type { Cue } from './sound';

export class CueLine {
  /** The event whose sound is already set. */
  private set = 0;
  private coming: (() => unknown)[] = [];

  constructor(private play: (c: Cue, inMs?: number) => (() => unknown) | void) {}

  /** Event `n` starts showing now. */
  start(n: number, cue: Cue | null): void {
    this.coming = [];
    if (cue && this.set !== n) this.play(cue);
  }

  /** Event `n` will start in `inMs`. */
  next(n: number, cue: Cue | null, inMs: number): void {
    if (this.set === n) return;
    this.set = n;
    if (cue) this.later(cue, inMs);
  }

  /** A sound within the event showing now, `inMs` from now. */
  later(cue: Cue, inMs: number): void {
    const cancel = this.play(cue, inMs);
    if (cancel) this.coming.push(cancel);
  }

  /** The page is going: what hasn't been heard won't be. */
  stop(): void {
    for (const cancel of this.coming.splice(0)) cancel();
  }
}
