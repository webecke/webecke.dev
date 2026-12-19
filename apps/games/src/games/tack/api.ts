/**
 * Calls to Tack's API (worker/tack/api.ts), and getting games against the computer to
 * your records. Reading the lobby or records never sends anyone to sign in; starting a
 * game does (a 401 there comes from trying to play).
 */
import { login } from '@webecke/sdk/react';
import type { Lobby, Records } from '../../../shared/tack/online';
import type { Variant } from '../../../shared/tack/rules';
import { ApiError, api } from '../../api';
import { results } from './storage';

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

/** Sends every game against the computer waiting on this phone for whoever is signed in (src/waiting.ts). Returns how many went. */
export function sendResults(): Promise<number> {
  return results.send((result) => api('/api/tack/computer', { method: 'POST', body: JSON.stringify(result) }));
}
