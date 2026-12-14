/**
 * Calls to Tack's API (worker/tack/api.ts), and getting games against the computer to
 * your records. Reading the lobby or records never sends anyone to sign in; starting a
 * game does (a 401 there comes from trying to play).
 */
import { login } from '@webecke/sdk/react';
import type { Lobby, Records } from '../../../shared/tack/online';
import type { Variant } from '../../../shared/tack/rules';
import { ApiError, api } from '../../api';
import { markResultSent, unsentResults } from './storage';

export { ApiError };

export const getLobby = () => api<Lobby>('/api/tack/games');
export const getRecords = () => api<Records>('/api/tack/records');

/** Starts an online game and returns its id. Signed out, it sends the person to sign in. */
export async function startGame(variant: Variant, side: 'X' | 'O' | 'random'): Promise<string> {
  try {
    const { id } = await api<{ id: string }>('/api/tack/games', { method: 'POST', body: JSON.stringify({ variant, side }) });
    return id;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      login();
      throw new ApiError('Signing you in…', 401);
    }
    throw e;
  }
}

/**
 * Sends every game against the computer waiting on this phone. One the server refuses
 * for good (400) is dropped; anything else stops, as the rest wouldn't go either.
 * Returns how many went.
 */
export async function sendResults(): Promise<number> {
  let sent = 0;
  for (const result of unsentResults()) {
    try {
      await api('/api/tack/computer', { method: 'POST', body: JSON.stringify(result) });
      markResultSent(result.id);
      sent++;
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) {
        markResultSent(result.id);
        continue;
      }
      break;
    }
  }
  return sent;
}
