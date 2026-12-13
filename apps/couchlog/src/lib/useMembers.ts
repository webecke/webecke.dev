/**
 * A couch's people with their current names and goats. The SDK (`usePeople`) has the
 * names people pick on account.webecke.dev; the couch's own copy is a fallback for anyone
 * the SDK can't show, and "Someone" for a person added who hasn't opened Couch Log yet.
 */
import { usePeople } from '@webecke/sdk/react';
import { useMemo } from 'react';
import type { Member } from '../../shared/types';

export function useMembers(members: readonly Member[]): Member[] {
  const { people } = usePeople(members.map((m) => m.userId));
  return useMemo(
    () =>
      members.map((m) => {
        const p = people[m.userId];
        return p ? { ...m, name: p.name, picture: p.picture } : { ...m, name: m.name || 'Someone' };
      }),
    [members, people],
  );
}
