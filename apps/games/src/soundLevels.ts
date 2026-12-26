/**
 * The sums behind a page's sound levels (src/sound.ts), apart from the browser so tests can
 * run them. A party room's host sets three levels, 0 to 100 (`AudioLevels`): the TVs' whole
 * volume, the music and the sound effects. Each TV can also mute itself. What a sound
 * plays at is mute × volume × (music or effects).
 */
import type { AudioLevels } from '../shared/party/online';

/** Outside a party room: everything at full, as a page has always played. */
export const FULL: AudioLevels = { master: 100, music: 100, effects: 100 };

/**
 * A level (0 to 100) as a gain (0 to 1). Squared, as volume knobs are, so the slider's
 * middle sounds about half as loud rather than barely quieter, and its bottom fades to
 * nothing evenly.
 */
export function gainOf(level: number): number {
  const x = Number.isFinite(level) ? Math.min(1, Math.max(0, level / 100)) : 0;
  return x * x;
}

/** The three gains a page's sound goes through: the whole (with the TV's mute), then the music's and the effects'. */
export function busGains(levels: AudioLevels, muted: boolean): { master: number; music: number; effects: number } {
  return { master: muted ? 0 : gainOf(levels.master), music: gainOf(levels.music), effects: gainOf(levels.effects) };
}

/** What a sound on `bus` plays at, all told: mute × volume × the bus's level. */
export function finalLevel(levels: AudioLevels, muted: boolean, bus: 'music' | 'effects'): number {
  const g = busGains(levels, muted);
  return g.master * g[bus];
}
