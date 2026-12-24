/**
 * Getting Ninefold's finishes to its leaderboards. Every finish goes in the outbox on the
 * phone (queueSolve in storage.ts), stamped with whoever played it, and is sent at once
 * when they're signed in. If that didn't work (signed out, no signal), it waits, and
 * `shareProgress()` or `sendUnsent()` sends it the next time a Ninefold page opens while
 * they're signed in. One played with nobody signed in is claimed by the next person who
 * signs in.
 */
import type { SendResult } from '@webecke/sdk/outbox';
import type { SolveReport, SolveResult } from '../../../shared/ninefold-board';
import { ApiError, api } from '../../api';
import { loadProgress, solveId, solves, type Solve } from './storage';

/** What a send that didn't get the finish there means, as the page's API errors say it. */
function failure(state: SendResult['state']): ApiError {
  if (state === 'signed-out') return new ApiError('Sign in to put it on the leaderboard.', 401);
  if (state === 'retry') return new ApiError('The leaderboard is busy. It’ll go later.', 503);
  if (state === 'done') return new ApiError('The leaderboard didn’t take that one.', 400);
  return new ApiError('Couldn’t reach the leaderboard. Your time will go later.', 0);
}

/** Sends waiting finishes (`only` picks which), oldest first, for whoever is signed in. */
async function send(only: (s: Solve) => boolean = () => true) {
  const results = new Map<string, SolveResult>();
  const r = await solves.send(
    async ({ key, seconds, hints, mistakes, playedAt }, info) => {
      const report: SolveReport = { round: key, seconds, hints, mistakes, playedAt, ...(info.claimed && { claimed: true }) };
      results.set(info.id, await api<SolveResult>('/api/ninefold/solves', { method: 'POST', body: JSON.stringify(report) }));
    },
    { only: (e) => only(e.body) },
  );
  return { r, results };
}

/**
 * Sends a round's finish (already queued) from its own page, and returns where it landed.
 * Any earlier one of this round still waiting goes first. Throws an ApiError when it
 * didn't go: 401 signed out, 0 no signal, 400 turned down.
 */
export async function sendRound(solve: Solve): Promise<SolveResult> {
  const { r, results } = await send((s) => s.key === solve.key);
  const mine = results.get(solveId(solve));
  if (mine) return mine;
  throw failure(r.state);
}

/** Sends every finish still waiting (`except` leaves out one round, whose page sends its own); returns how many went. */
export async function sendUnsent(except?: string): Promise<number> {
  return (await send((s) => s.key !== except)).results.size;
}

/** Signed in: sends what's waiting, and how far this phone has got, for the furthest board. Never throws. */
export async function shareProgress(): Promise<void> {
  try {
    await sendUnsent();
    const { done } = loadProgress();
    if (done > 0) await api('/api/ninefold/progress', { method: 'POST', body: JSON.stringify({ solved: done }) });
  } catch {
    // No signal: it goes the next time.
  }
}
