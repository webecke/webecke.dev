/**
 * Getting solves to the leaderboard. Every solve goes in a queue on the phone
 * (queueSolve in storage.ts) and is sent at once when you're signed in. If that didn't
 * work (signed out, no signal, or a sign-in that ran out while the phone sat idle), it
 * stays queued, and `sendUnsent()` sends it the next time Waddles' page or a leaderboard
 * opens while you're signed in.
 */
import type { SolveReport, SolveResult } from '../../../shared/waddle-board';
import { ApiError, api } from '../../api';
import { markSent, mergeSolved, unsentSolves, type SolveFacts } from './storage';

/** What the phone tells the leaderboard about a solved round. */
export function reportFor(key: string, game: SolveFacts): SolveReport {
  return {
    round: key,
    seconds: Math.max(1, game.seconds),
    mode: game.mode,
    lives: game.lives,
    hinted: game.hinted,
    superPenguin: game.superPenguin,
    ...(game.supersPenguin && { supersPenguin: true }),
    ...(game.playedAt !== undefined && { playedAt: game.playedAt }),
  };
}

function factsIn(report: SolveReport): SolveFacts {
  return {
    seconds: report.seconds,
    mode: report.mode,
    lives: report.lives,
    hinted: report.hinted,
    superPenguin: report.superPenguin === true,
    ...(report.supersPenguin && { supersPenguin: true }),
    ...(report.playedAt !== undefined && { playedAt: report.playedAt }),
  };
}

/**
 * Sends one solve. On success, or when the leaderboard refuses it for good (400), it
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
 * Sends a round's solve from its own page, and returns where it landed. Any earlier solve
 * of this round still waiting on the phone goes first, so the server hears them in the
 * order they were played (it numbers attempts by when they were played either way).
 */
export async function sendRound(key: string, facts: SolveFacts): Promise<SolveResult> {
  const mine = reportFor(key, facts);
  for (const waiting of unsentSolves().filter((u) => u.key === key)) {
    const earlier = reportFor(key, waiting.facts);
    if (JSON.stringify(earlier) === JSON.stringify(mine)) continue;
    try {
      await sendSolve(earlier);
    } catch (e) {
      // Refused for good: it's gone, carry on. Anything else: this one waits too, behind it.
      if (!(e instanceof ApiError && e.status === 400)) throw e;
    }
  }
  return sendSolve(mine);
}

/**
 * Sends every solve still waiting on this phone, by round key (a round can have
 * several, in the order they were played). `except` leaves out one round, whose page sends its own. Stops at the first
 * one that can't go (not signed in, or offline), as the rest wouldn't either. Returns
 * how many went, and whether it stopped because you're not signed in.
 */
export async function sendUnsent(except?: string): Promise<{ sent: number; signedOut: boolean }> {
  let sent = 0;
  for (const { key, facts } of unsentSolves()
    .filter((u) => u.key !== except)
    .sort((a, b) => a.key.localeCompare(b.key))) {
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
