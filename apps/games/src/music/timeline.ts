/**
 * The music player's sums (src/music/player.ts), apart from the browser so tests can run
 * them: where in its file a looping song is, where a cue picks up again, and which songs
 * to let go of. No Web Audio here.
 */

/**
 * Where in the file a song is after `elapsed` seconds of playing it from the start: the
 * lead-in once, then round and round the loop (`loopStart` to `loopEnd`), as an
 * AudioBufferSourceNode with `loop` plays it. Also where a song started at `offset` is
 * after playing `t` seconds: `positionAt(offset + t, …)`, since a start inside the loop
 * goes round it the same way.
 */
export function positionAt(elapsed: number, loopStart: number, loopEnd: number): number {
  if (!(elapsed > 0)) return 0;
  if (elapsed < loopEnd) return elapsed;
  const length = loopEnd - loopStart;
  if (!(length > 0)) return Math.min(elapsed, Math.max(0, loopEnd));
  return loopStart + ((elapsed - loopStart) % length);
}

/** A cue left within this long picks up where it was; after, it starts again from the top. */
export const PICK_UP_WITHIN_MS = 5 * 60_000;

/** Where a cue was when it last stopped: its place in the file, and when (ms). */
export interface Left {
  at: number;
  when: number;
}

/**
 * Where a cue starts, in seconds into its file: where it was left, if that was a little
 * while ago (back to the board after a minigame, or after a pause), else the top.
 */
export function startPoint(left: Left | undefined, now: number): number {
  return left && now - left.when < PICK_UP_WITHIN_MS && left.at >= 0 ? left.at : 0;
}

/**
 * Which songs to let go of, oldest first, to keep at most `max` (a three-minute song is
 * about 70 MB once decoded, so a TV keeps only a few). Never one in `keep`: the one
 * playing, or wanted.
 */
export function toDrop<T>(oldestFirst: readonly T[], keep: ReadonlySet<T>, max: number): T[] {
  let over = oldestFirst.length - max;
  const out: T[] = [];
  for (const c of oldestFirst) {
    if (over <= 0) break;
    if (keep.has(c)) continue;
    out.push(c);
    over--;
  }
  return out;
}
