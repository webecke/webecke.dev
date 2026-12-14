/**
 * Getting finished daily words to the leaderboards. Each one goes in a queue on the
 * phone (queueResult in storage.ts) and is sent when you're signed in. One that
 * couldn't go (signed out, or no signal) waits, and goes the next time a Birdle page with
 * a leaderboard opens while you're signed in.
 */
import { api, sendWaiting } from '../../api';
import { markResultSent, unsentResults } from './storage';

/** Sends every result waiting on this phone (see sendWaiting). Returns how many went. */
export function sendResults(): Promise<number> {
  return sendWaiting(unsentResults(), (report) => api('/api/birdle/results', { method: 'POST', body: JSON.stringify(report) }), (report) => markResultSent(report.day));
}
