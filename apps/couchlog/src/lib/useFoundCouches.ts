/**
 * Couches in your groups that you could join (GET /api/discover), shared by the home's
 * row of them, the couch bar's button and the full list. Reloads when you come back to
 * the page. "Seen" couches are kept on this device, so the button only counts new ones.
 */
import { useCallback, useEffect, useState } from 'react';
import type { FoundCouch } from '../../shared/types';
import { api } from '../api';
import type { Actions } from './useCouchLog';

const LS_SEEN = 'couchlog.seenCouches';

function readSeen(): Set<string> {
  try {
    const list = JSON.parse(localStorage.getItem(LS_SEEN) ?? '[]') as unknown;
    return new Set(Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function useFoundCouches(actions: Actions, toast: (m: string) => void) {
  const [couches, setCouches] = useState<FoundCouch[] | null>(null);
  const [inGroups, setInGroups] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [seen, setSeen] = useState(readSeen);

  const load = useCallback(async () => {
    try {
      const r = await api<{ couches: FoundCouch[]; inGroups: boolean }>('/api/discover');
      setCouches(r.couches);
      setInGroups(r.inGroups);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const mark = (id: string, requested: boolean) => setCouches((list) => list?.map((c) => (c.id === id ? { ...c, requested } : c)) ?? null);

  async function run(c: FoundCouch, fn: () => Promise<void>) {
    setBusy(c.id);
    setError(null);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Joins an open couch (and opens it), or asks to join an invite one. True once on it. */
  async function join(c: FoundCouch): Promise<boolean> {
    let joined = false;
    await run(c, async () => {
      joined = await actions.joinCouch(c.id);
      if (joined) {
        setCouches((list) => list?.filter((x) => x.id !== c.id) ?? null);
        toast(`You're on ${c.name}`);
      } else {
        mark(c.id, true);
        toast(`Asked to join ${c.name}. It shows up in your couches once they say yes.`);
      }
    });
    return joined;
  }

  const takeBack = (c: FoundCouch) =>
    run(c, async () => {
      await actions.cancelRequest(c.id);
      mark(c.id, false);
    });

  /** Couches you haven't seen in the list yet (on this device). */
  const unseen = couches?.filter((c) => !seen.has(c.id)).length ?? 0;
  const markSeen = useCallback(() => {
    if (!couches) return;
    const next = new Set(couches.map((c) => c.id)); // only ones still there, so the list stays small
    setSeen(next);
    try {
      localStorage.setItem(LS_SEEN, JSON.stringify([...next]));
    } catch {
      /* private mode */
    }
  }, [couches]);

  return { couches, inGroups, error, busy, join, takeBack, reload: load, unseen, markSeen };
}

export type FoundCouches = ReturnType<typeof useFoundCouches>;
