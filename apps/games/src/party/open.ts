/**
 * Starting a party room, from the party's own page or a game's Host button. A game's
 * button opens the room with that game picked already (`choice`), so a Mafia night is a
 * party whose first game is Mafia: the same room, the same join code, and the host can
 * switch games after it.
 */
import { useUser } from '@webecke/sdk/react';
import { useState } from 'react';
import type { ActivityId } from '../../shared/party/activities';
import { ApiError, api } from '../api';
import { navigate } from '../router';
import { seatId } from './storage';

export function useOpenParty(game?: ActivityId) {
  const { user, loading, login } = useUser();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    if (!user) return login();
    setBusy(true);
    setError(null);
    try {
      const { code } = await api<{ code: string }>('/api/party/rooms', {
        method: 'POST',
        body: JSON.stringify(game ? { seat: seatId(), game } : { seat: seatId() }),
      });
      navigate(`/party/${code}`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return login();
      setError(e instanceof ApiError && e.status !== 0 ? e.message : 'Couldn’t start a party. Check your connection and try again.');
      setBusy(false);
    }
  }

  return { open, busy, error, signedIn: !!user, loading };
}
