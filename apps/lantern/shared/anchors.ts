/** Which anchors are read today, and which passage of each. */
import type { AnchorReads, Journal, Passage } from './types';

/** `>=`: someone who flew west can have read on a date that hasn't come yet here. */
export const readToday = (reads: AnchorReads, today: string) => reads.last !== null && reads.last >= today;

/**
 * Whose turn it is. It moves on with each day of reading, not with the calendar, so a day
 * away never skips a passage, and reading again the same day gives the same ones.
 */
export function passageToday(passages: Passage[], reads: AnchorReads, today: string): Passage {
  const before = reads.days - (readToday(reads, today) ? 1 : 0);
  return passages[before % passages.length]!;
}

/** Today's reading, in order. */
export const todaysPassages = ({ anchors, anchorReads }: Journal, today: string) =>
  anchors.filter((a) => !a.aside).map((a) => passageToday(a.passages, anchorReads, today));
