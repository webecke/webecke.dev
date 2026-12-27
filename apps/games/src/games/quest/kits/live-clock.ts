/**
 * When a live minigame's GO is on the screens' clock (shared/quest/kits/live.ts), kept from
 * the earliest view that knew it, so later views don't nudge the game. No React.
 */
export const steadyGo = (prev: number | null, goIn: number, now: number): number => {
  const next = now + goIn;
  return prev === null || Math.abs(prev - next) > 1_500 ? next : Math.min(prev, next);
};

/** GO as the views have said it, and the last view heard. */
export interface GoAt {
  view: { goIn: number } | null;
  at: number;
}

/**
 * GO with this view. A view's `goIn` was true only when it came, so the same view drawn again
 * later (the sound turned on, the connection lost) says nothing new.
 */
export const heardGo = (prev: GoAt, view: { goIn: number }, now: number): GoAt =>
  view === prev.view ? prev : { view, at: steadyGo(prev.view && prev.at, view.goIn, now) };

/** Whether the lead TV should tell the rules this now: at once when it's new, and again every second till they have it. */
export function shouldTell(says: string, known: boolean, told: { says: string; at: number }, now: number): boolean {
  return !known && now - told.at > (says === told.says ? 1_000 : 100);
}

/**
 * Whether the TV's canvas is big enough to draw on. It has no height for its first frame or so,
 * and a game's drawing leaves room along the top, so its sizes would come out below nothing.
 */
export const roomToDraw = (w: number, h: number, rem: number): boolean => w > 10 * rem && h > 10 * rem;
