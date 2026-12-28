/** The person's journal, and changing it. Every change answers with the whole of it. */
import { useCallback, useEffect, useState } from 'react';
import type { Journal } from '../shared/types';
import { api } from './api';
import { localToday } from './today';

/** Makes a change; resolves once it's saved, and throws with a message to show if it isn't. */
export type Change = (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<void>;

export function useJournal(userId: string | undefined) {
  const [journal, setJournal] = useState<Journal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState(localToday);

  const load = useCallback(() => {
    setToday(localToday());
    api<Journal>('/api/journal')
      .then((j) => {
        setJournal(j);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!userId) return;
    load();
    // A home-screen app can sit open for days: catch up when it's looked at again.
    const seen = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', seen);
    return () => document.removeEventListener('visibilitychange', seen);
  }, [userId, load]);

  const change = useCallback<Change>(async (method, path, body) => {
    setJournal(await api<Journal>(path, { method, ...(body !== undefined && { body: JSON.stringify(body) }) }));
    setToday(localToday());
  }, []);

  return { journal, error, today, change, reload: load };
}

/** Runs a save: keeps `saving` and `error` for the form that asked. */
export function useSave() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = useCallback(async (work: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await work();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  }, []);
  return { saving, error, save };
}
