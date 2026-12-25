/** Which sounds a TV plays when Tuned In changes: worked out from the game before and after. */
import type { Beat } from '../../party/beats';
import { TOP_POINTS, type GameView } from '../../../shared/tuned/online';

export type Cue =
  | { name: 'join' | 'start' | 'clue' | 'reveal' | 'bullseye' | 'tick' | 'tock' }
  /** The end, as the finale shows it (src/party/Finale.tsx): a name on the list, a step of the podium, the drumroll, the winner. */
  | { name: Beat }
  /** A clue locked in while everyone writes; `share` is how far up they've climbed (0 to 1). */
  | { name: 'climb'; share: number }
  /** A needle locked in; `share` is how many of the room's are in. */
  | { name: 'lock'; share: number };

/** Nothing for the first look at a game (a TV opened or reconnected), or when nothing worth a sound happened. */
export function cuesBetween(before: GameView | null, now: GameView): Cue[] {
  if (!before || before.code !== now.code) return [];
  // The finale plays its own, in time with what it shows.
  if (now.phase === 'over') return [];
  if (now.phase === 'reveal') {
    if (before.phase === 'reveal') return [];
    return [{ name: now.round?.needles?.some((n) => n.points === TOP_POINTS) ? 'bullseye' : 'reveal' }];
  }
  if (now.phase === 'lobby') return before.phase === 'lobby' && now.players.length > before.players.length ? [{ name: 'join' }] : [];
  if (now.phase === 'write') {
    if (before.phase !== 'write') return [{ name: 'start' }];
    const was = new Map(before.players.map((p) => [p.key, p.written]));
    return now.players.filter((p) => p.written > (was.get(p.key) ?? 0)).map((p) => ({ name: 'climb', share: p.written / p.toWrite }));
  }
  if (now.phase === 'clue') return before.phase !== 'clue' || before.round?.n !== now.round?.n ? [{ name: 'start' }] : [];
  if (now.phase === 'guess') {
    if (before.phase !== 'guess' || before.round?.n !== now.round?.n) return [{ name: 'clue' }];
    const locked = (g: GameView) => g.players.filter((p) => p.locked).length;
    return locked(now) > locked(before) ? [{ name: 'lock', share: locked(now) / (locked(now) + now.waiting) }] : [];
  }
  return [];
}
