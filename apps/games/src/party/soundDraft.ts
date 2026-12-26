/**
 * What the host's Sound sliders show (./SoundLevels.tsx). A slider the host is moving shows
 * their own value at once (the draft), not the room's: the room only hears every
 * `SEND_EVERY_MS`, so its echoes lag behind the thumb.
 */
import type { AudioLevels } from '../../shared/party/online';

export type Level = keyof AudioLevels;
export type Draft = Partial<AudioLevels>;

/** What a slider shows: the host's draft while there is one, else the room's level. */
export const shown = (draft: Draft, audio: AudioLevels, k: Level): number => draft[k] ?? audio[k];

/** The host moved a slider to `v`. */
export const moved = (draft: Draft, k: Level, v: number): Draft => (draft[k] === v ? draft : { ...draft, [k]: v });

/**
 * Drops the drafts the room has caught up with, so those sliders show the room's level
 * again. A slider still held keeps its draft whatever the room says: an echo of a value
 * sent a moment ago would otherwise pull the thumb back from under the pointer.
 * Returns `draft` itself when nothing changes.
 */
export function caughtUp(draft: Draft, audio: AudioLevels, held: ReadonlySet<Level>): Draft {
  const left = Object.fromEntries(Object.entries(draft).filter(([k, v]) => held.has(k as Level) || audio[k as Level] !== v)) as Draft;
  return Object.keys(left).length === Object.keys(draft).length ? draft : left;
}
