/**
 * Back to your party: the room this phone last sat in, if it was there in the last hour
 * (`lastRoom` in storage.ts) and the room is still going. The room's code is looked up
 * (`/api/codes/<code>`); a room the host ended, or one cleared away, is forgotten. The
 * front page and /party show it.
 */
import { useEffect, useState } from 'react';
import type { CodeLookup } from '../../shared/venue';
import { forgetLastRoom, lastRoom } from './storage';

export function useBackToParty(): string | null {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const last = lastRoom();
    if (!last) return;
    let live = true;
    fetch(`/api/codes/${last}`)
      .then(async (res) => {
        if (res.status === 404) return forgetLastRoom(last);
        if (!res.ok) return;
        const found = (await res.json()) as CodeLookup;
        if (found.game !== 'party') return forgetLastRoom(last);
        if (live) setCode(last);
      })
      // No signal: say nothing, and ask again next time.
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return code;
}
