/**
 * Getting finished daily words to the leader birds. Each one goes in a queue on the
 * phone (queueResult in storage.ts) and is sent when you're signed in. One that
 * couldn't go (signed out, or no signal) waits, and goes the next time a Birdle page with
 * a leader bird opens while you're signed in.
 */
import type { BirdleResult } from '../../../shared/birdle-board';
import { ApiError, api } from '../../api';
import { markResultSent, unsentResults } from './storage';

/**
 * Sends every result waiting on this phone. A refusal for good (400) drops it; anything
 * else stops, as the rest wouldn't go either. Returns how many went, and today's verdict
 * if `day` was among them.
 */
export async function sendResults(day?: string): Promise<{ sent: number; mine?: BirdleResult }> {
  let sent = 0;
  let mine: BirdleResult | undefined;
  for (const report of unsentResults()) {
    try {
      const result = await api<BirdleResult>('/api/birdle/results', { method: 'POST', body: JSON.stringify(report) });
      markResultSent(report.day);
      sent++;
      if (report.day === day) mine = result;
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        markResultSent(report.day);
        continue;
      }
      break;
    }
  }
  return { sent, ...(mine && { mine }) };
}
