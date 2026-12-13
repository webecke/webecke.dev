/**
 * Getting solves to the leader bird. A solve is sent as soon as it's made when you're
 * signed in. If that didn't work (signed out, no signal, or a sign-in that ran out while
 * the phone sat idle), the round stays marked unsent on the phone, and `sendUnsent()`
 * sends it the next time Floes' page or a leader bird opens while you're signed in.
 */
import type { SolveReport, SolveResult } from '../../../shared/leaderboard';
import { ApiError, api } from '../../api';
import { markSent, mergeSolved, unsentSolves, type SavedGame } from './storage';

/** What the phone tells the leader bird about a solved round. */
export function reportFor(key: string, game: Pick<SavedGame, 'seconds' | 'mode' | 'lives' | 'hinted' | 'superPenguin'>): SolveReport {
  return { round: key, seconds: Math.max(1, game.seconds), mode: game.mode, lives: game.lives, hinted: game.hinted, superPenguin: game.superPenguin };
}

/**
 * Sends one solve. On success, or when the leader bird refuses it for good (400), the
 * round is marked sent; anything else leaves it to try again later.
 */
export async function sendSolve(report: SolveReport): Promise<SolveResult> {
  try {
    const result = await api<SolveResult>('/api/floes/solves', { method: 'POST', body: JSON.stringify(report) });
    markSent(report.round);
    mergeSolved(result.solved);
    return result;
  } catch (e) {
    if (e instanceof ApiError && e.status === 400) markSent(report.round);
    throw e;
  }
}

/**
 * Sends every solve still waiting on this phone, oldest key first. Stops at the first
 * one that can't go (not signed in, or offline), as the rest wouldn't either. Returns
 * how many went, and whether it stopped because you're not signed in.
 */
export async function sendUnsent(): Promise<{ sent: number; signedOut: boolean }> {
  let sent = 0;
  for (const { key, game } of unsentSolves().sort((a, b) => a.key.localeCompare(b.key))) {
    try {
      await sendSolve(reportFor(key, game));
      sent++;
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (status === 400) continue;
      return { sent, signedOut: status === 401 };
    }
  }
  return { sent, signedOut: false };
}
