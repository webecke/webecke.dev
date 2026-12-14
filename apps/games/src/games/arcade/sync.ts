/**
 * Getting finished runs to the leader birds. Each run goes in a queue on the phone
 * (queueRun) and is sent when you're signed in. One that couldn't go (signed out, or no
 * signal) waits, and goes the next time that game's leader bird shows while you're
 * signed in.
 */
import type { ArcadeGame, ArcadeResult } from '../../../shared/arcade';
import { ApiError, api } from '../../api';
import { markRunSent, unsentRuns } from './storage';

/**
 * Sends every run of `game` waiting on this phone. A refusal for good (400) drops it;
 * anything else stops, as the rest wouldn't go either. Returns the verdict on `day`'s run.
 */
export async function sendRuns(game: ArcadeGame, day?: string): Promise<ArcadeResult | undefined> {
  let mine: ArcadeResult | undefined;
  for (const report of unsentRuns(game)) {
    try {
      const result = await api<ArcadeResult>('/api/arcade/scores', { method: 'POST', body: JSON.stringify(report) });
      markRunSent(report);
      if (report.day === day) mine = result;
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        markRunSent(report);
        continue;
      }
      break;
    }
  }
  return mine;
}
