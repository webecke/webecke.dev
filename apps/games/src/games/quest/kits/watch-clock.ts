/**
 * When a watch game's show starts, on a page's own clock (the watch kit's screens,
 * `watch.tsx`). Views carry times as "ms from now", so each view that arrives says when the
 * show starts, give or take the trip here. No React.
 */
import type { WatchView } from '../../../../shared/quest/kits/watch';

/** When a round's show starts, on this page's clock. */
export interface ShowStart {
  round: number;
  at: number;
  /** Known from the view: it came before the show ended. After that, a view only says it began at least `showMs` ago. */
  sure: boolean;
}

/** When the show starts, from a view that reached this page at `now`. */
export function showStartOf(v: Pick<WatchView, 'round' | 'showIn' | 'showEndsIn' | 'showMs'>, now: number): ShowStart {
  if (v.showIn > 0) return { round: v.round, at: now + v.showIn, sure: true };
  if (v.showEndsIn > 0) return { round: v.round, at: now + v.showEndsIn - v.showMs, sure: true };
  return { round: v.round, at: now - v.showMs, sure: false };
}

/**
 * One start a round, kept as views come: the earliest sure one (the view that came
 * quickest). Views keep coming after the show (each answer brings one), and a start worked
 * out from those would move the show along with them.
 */
export function steadyStart(prev: ShowStart | null, next: ShowStart): ShowStart {
  if (!prev || prev.round !== next.round) return next;
  return next.sure && (!prev.sure || next.at < prev.at) ? next : prev;
}
