/**
 * Getting solves to the leaderboard. Every solve goes in the outbox on the phone
 * (queueSolve in storage.ts), stamped with whoever played it, and is sent at once when
 * they're signed in. If that didn't work (signed out, no signal, or a sign-in that ran
 * out while the phone sat idle), it waits, and `sendUnsent()` sends it the next time
 * Waddles' page or a leaderboard opens while they're signed in. A solve played with
 * nobody signed in is claimed by the next person who signs in.
 */
import type { SendResult } from '@webecke/sdk/outbox';
import type { SolveReport, SolveResult } from '../../../shared/waddle-board';
import { ApiError, api } from '../../api';
import { cleanSolve, mergeSolved, queueSolve, solveId, solves, type SolveFacts, type WaitingSolve } from './storage';

/** What the phone tells the leaderboard about a solved round. */
export function reportFor(key: string, game: SolveFacts): SolveReport {
  return {
    round: key,
    seconds: Math.max(1, game.seconds),
    mode: game.mode,
    lives: game.lives,
    hinted: game.hinted,
    superPenguin: game.superPenguin,
    ...(game.playedAt !== undefined && { playedAt: game.playedAt }),
    ...(game.wipe !== undefined && { wipe: game.wipe }),
  };
}

/** What a send that didn't get the solve there means, as the page's API errors say it. */
function failure(state: SendResult['state'] | 'refused'): ApiError {
  if (state === 'signed-out') return new ApiError('Sign in to put it on the leader bird.', 401);
  if (state === 'retry') return new ApiError('The leader bird is busy. It’ll go later.', 503);
  if (state === 'offline' || state === 'idle') return new ApiError('Couldn’t reach the leaderboard. Check your connection.', 0);
  return new ApiError('The leader bird didn’t take that one.', 400);
}

/**
 * Sends waiting solves (`only` picks which), oldest first, for whoever is signed in, and
 * the guest's, which they claim: those go marked `claimed`, so the server only keeps one
 * that can't set them back. Each answer's progress comes back to this phone.
 */
function sendSolves(only: (w: WaitingSolve) => boolean) {
  const results = new Map<string, SolveResult>();
  const sent = solves.send(
    async (w, info) => {
      const report: SolveReport = { ...reportFor(w.key, w.facts), ...(info.claimed && { claimed: true }) };
      const result = await api<SolveResult>('/api/waddle/solves', { method: 'POST', body: JSON.stringify(report) });
      mergeSolved(result.solved);
      results.set(info.id, result);
    },
    { only: (e) => only(e.body) },
  );
  return sent.then((r) => ({ r, results }));
}

/**
 * Sends a round's solve from its own page, and returns where it landed. Any earlier solve
 * of this round still waiting on the phone goes first, so the server hears them in the
 * order they were played (it numbers attempts by when they were played either way).
 * Throws an ApiError when it didn't go: 401 signed out, 0 no signal, 400 turned down.
 */
export async function sendRound(key: string, facts: SolveFacts): Promise<SolveResult> {
  queueSolve(key, facts);
  const id = solveId(key, cleanSolve(facts));
  const { r, results } = await sendSolves((w) => w.key === key);
  const mine = results.get(id);
  if (mine) return mine;
  throw failure(r.state === 'done' ? 'refused' : r.state);
}

/**
 * Sends every solve still waiting on this phone for whoever is signed in. `except` leaves
 * out one round, whose page sends its own. Stops at the first one that can't go (not
 * signed in, or offline), as the rest wouldn't either. Returns how many went, and whether
 * it stopped because you're not signed in.
 */
export async function sendUnsent(except?: string): Promise<{ sent: number; signedOut: boolean }> {
  const { r, results } = await sendSolves((w) => w.key !== except);
  return { sent: results.size, signedOut: r.state === 'signed-out' };
}
