/**
 * Getting finished runs to the leaderboards. Each run goes in a queue on the phone
 * (queueRun) and is sent when you're signed in. One that couldn't go (signed out, or no
 * signal) waits, and goes the next time that game's leaderboard shows while you're
 * signed in.
 */
import type { ArcadeGame } from '../../../shared/arcade';
import { api, sendWaiting } from '../../api';
import { markRunSent, unsentRuns } from './storage';

/** Sends every run of `game` waiting on this phone (see sendWaiting). Returns how many went. */
export function sendRuns(game: ArcadeGame): Promise<number> {
  return sendWaiting(unsentRuns(game), (report) => api(`/api/${game}/scores`, { method: 'POST', body: JSON.stringify(report) }), markRunSent);
}
