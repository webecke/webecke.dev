/** Words about where a Wordwood finish landed on the leaderboard, for the drawer. No React, so tests can use it. */
import { clock } from '../../../shared/boards';
import type { SolveResult } from '../../../shared/wordwood-board';
import { ordinal } from '../waddle/ranking';

const NOT_COUNTED: Record<NonNullable<SolveResult['reason']>, string> = {
  hinted: 'A hint was used, so this time isn’t on the leaderboard.',
  closed: 'That day’s search is closed, so this time isn’t on the leaderboard.',
  earlier: 'Played signed out before a try you already had, so it isn’t on the leaderboard.',
};

export function rankingText(r: SolveResult): string {
  const which = r.attempt === undefined ? '' : r.attempt === 1 ? 'First try. ' : `${ordinal(r.attempt)} try. `;
  if (!r.counted) return which + NOT_COUNTED[r.reason ?? 'hinted'];
  if (r.rank === undefined) return which.trim();
  const place = r.rank === 1 ? 'You’re #1 on the leaderboard!' : `You’re #${r.rank} on the leaderboard.`;
  let line = place;
  if (r.best !== undefined && r.bestAttempt !== undefined && r.bestAttempt !== r.attempt) {
    line = `Your best is still ${clock(r.best)}, from your ${r.bestAttempt === 1 ? 'first' : ordinal(r.bestAttempt)} try. ${place}`;
  } else if (r.attempt !== undefined && r.attempt > 1) line = `Your best yet! ${place}`;
  const first = r.firstRank !== undefined && r.firstRank !== r.rank ? ` #${r.firstRank} on first tries.` : '';
  return which + line + first;
}
