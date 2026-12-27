import { useLayoutEffect, type RefObject } from 'react';

/** Kept clear above it: the page's own bar, which stays at the top. */
const BAR = 68;

type Box = Pick<HTMLElement, 'getBoundingClientRect'>;
type Page = Pick<Window, 'innerHeight' | 'scrollY' | 'scrollTo'>;

/**
 * Scrolls the page so `box` starts just under the bar, if its top or bottom is off the screen
 * (the host may have scrolled down a long list to pick it). Returns how to go back to where
 * the page was, if that was further up.
 */
export function bringOnScreen(box: Box, page: Page): (() => void) | undefined {
  const { top, bottom } = box.getBoundingClientRect();
  const under = top < BAR;
  if (!under && bottom <= page.innerHeight) return undefined;
  const was = page.scrollY;
  page.scrollTo(0, was + top - BAR);
  return under ? undefined : () => page.scrollTo(0, was);
}

/**
 * A phone's minigame, all on the screen from the start: a move can be 3 seconds, and its
 * buttons were below the fold on most phones. The page goes back when it's over.
 */
export function useOnScreen(box: RefObject<HTMLElement | null>, ready: boolean): void {
  useLayoutEffect(() => (ready && box.current ? bringOnScreen(box.current, window) : undefined), [box, ready]);
}
