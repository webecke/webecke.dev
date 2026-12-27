/**
 * Getting finished runs to the leaderboards. Each run waits on the phone (queueRun),
 * stamped with whoever played it, and goes the next time that game's leaderboard shows
 * while they're signed in. A run played with nobody signed in goes to the next person
 * who signs in (a day's best only ever goes up, so it can't set them back).
 */
import { arcadePath, type ArcadeGame } from '../../../shared/arcade';
import { api } from '../../api';
import { runs } from './storage';

/** Sends every run of `game` waiting on this phone for whoever is signed in (src/waiting.ts). Returns how many went. */
export function sendRuns(game: ArcadeGame): Promise<number> {
  return runs(game).send((report) => api(`/api/${arcadePath(game)}/scores`, { method: 'POST', body: JSON.stringify(report) }));
}
