/**
 * When a live minigame's GO is on the screens' clock (shared/quest/kits/live.ts), kept from
 * the earliest view that knew it, so later views don't nudge the game. No React.
 */
export const steadyGo = (prev: number | null, goIn: number, now: number): number => {
  const next = now + goIn;
  return prev === null || Math.abs(prev - next) > 1_500 ? next : Math.min(prev, next);
};
