/**
 * Getting finished daily words to the leaderboards. Each one waits on the phone
 * (queueResult in storage.ts), stamped with whoever played it, and is sent when they're
 * signed in: the next time a Birdle page with a leaderboard opens. A day played with
 * nobody signed in goes to the next person who signs in, and counts only if it was won.
 */
import { api } from '../../api';
import { results } from './storage';

/** Sends every result waiting on this phone for whoever is signed in. Returns how many went. */
export function sendResults(): Promise<number> {
  return results.send((report) => api('/api/birdle/results', { method: 'POST', body: JSON.stringify(report) }));
}
