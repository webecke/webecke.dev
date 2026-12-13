/**
 * Getting solves to the leader bird. Every solve goes in a queue on the phone
 * (queueSolve in storage.ts) and is sent at once when you're signed in. If that didn't
 * work (signed out, no signal, or a sign-in that ran out while the phone sat idle), it
 * stays queued, and `sendUnsent()` sends it the next time Waddle's page or a leader bird
 * opens while you're signed in.
 */
import type { SolveReport, SolveResult } from '../../../shared/leaderboard';
import { ApiError, api } from '../../api';
import { markSent, mergeSolved, unsentSolves, type SolveFacts } from './storage';

/** What the phone tells the leader bird about a solved round. */
export function reportFor(key: string, game: SolveFacts): SolveReport {
  return { round: key, seconds: Math.max(1, game.seconds), mode: game.mode, lives: game.lives, hinted: game.hinted, superPenguin: game.superPenguin };
}

function factsIn(report: SolveReport): SolveFacts {
  return { seconds: report.seconds, mode: report.mode, lives: report.lives, hinted: report.hinted, superPenguin: report.superPenguin === true };
}

/**
 * Sends one solve. On success, or when the leader bird refuses it for good (400), it
 * leaves the queue; anything else leaves it to try again later.
 */
export async function sendSolve(report: SolveReport): Promise<SolveResult> {
  try {
    const result = await api<SolveResult>('/api/waddle/solves', { method: 'POST', body: JSON.stringify(report) });
    markSent(report.round, factsIn(report));
    mergeSolved(result.solved);
    return result;
  } catch (e) {
    if (e instanceof ApiError && e.status === 400) markSent(report.round, factsIn(report));
    throw e;
  }
}

/**
 * Sends every solve still waiting on this phone, by round key (a round can have two). Stops at the first
 * one that can't go (not signed in, or offline), as the rest wouldn't either. Returns
 * how many went, and whether it stopped because you're not signed in.
 */
export async function sendUnsent(): Promise<{ sent: number; signedOut: boolean }> {
  let sent = 0;
  for (const { key, facts } of unsentSolves().sort((a, b) => a.key.localeCompare(b.key))) {
    try {
      await sendSolve(reportFor(key, facts));
      sent++;
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 400) continue;
      return { sent, signedOut: status === 401 };
    }
  }
  return { sent, signedOut: false };
}
