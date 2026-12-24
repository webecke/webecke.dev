/**
 * Words about where a Waddles solve landed on the leader birds: the win dialog's line
 * (`rankingText`) and "4th try" on a board's rows (`ordinal`). No React, so tests can use it.
 */
import { clock } from '../../../shared/boards';
import type { SolveResult } from '../../../shared/waddle-board';

/** "1st", "2nd", "3rd", "4th"… */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

const NOT_COUNTED = {
  relaxed: 'Relaxed rounds don’t get a time on the leader bird.',
  hinted: 'A hint was used, so this time isn’t on the leader bird.',
  closed: 'That day’s puzzle is closed, so this time isn’t on the leader bird.',
  earlier: 'Played signed out before a try you already had, so it isn’t on the leader bird.',
} as const;

/** What the leaderboard said about a solve, in words. */
export function rankingText(r: SolveResult): string {
  const which = r.attempt === undefined ? '' : r.attempt === 1 ? 'First try. ' : `${ordinal(r.attempt)} try. `;
  // An older server may give a reason this page doesn't know (it said `repeat`).
  if (!r.counted) return which + (NOT_COUNTED[r.reason as keyof typeof NOT_COUNTED] ?? NOT_COUNTED.relaxed);
  if (r.rank === undefined) return which.trim();
  const place = r.rank === 1 ? 'You’re #1 on the leader bird!' : `You’re #${r.rank} on the leader bird.`;
  let line = place;
  if (r.bestAttempt !== undefined && r.attempt !== undefined && r.bestAttempt !== r.attempt && r.best !== undefined) {
    line = `Your best is still ${clock(r.best)}, from your ${r.bestAttempt === 1 ? 'first' : ordinal(r.bestAttempt)} try. ${place}`;
  } else if (r.bestAttempt !== undefined && r.bestAttempt === r.attempt && r.attempt > 1) line = `Your best yet! ${place}`;
  const parts = [which + line];
  // Organic (without super penguin), you may place higher among organic runs.
  if (r.rankWithout !== undefined && r.rankWithout !== r.rank) parts.push(`#${r.rankWithout} among organic runs.`);
  if (r.firstRank !== undefined && r.firstRank !== r.rank) parts.push(`#${r.firstRank} on first tries.`);
  return parts.join(' ');
}
