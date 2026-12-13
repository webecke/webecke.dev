/**
 * The open couch's watch history (worker/history.ts), for the Slick theme's diary and
 * stats. Loaded while they're on screen, and again whenever the couch's episode count
 * changes (someone marked or unmarked one, here or on another phone).
 */
import { useEffect, useState } from 'react';
import type { Couch, History } from '../../shared/types';
import { api } from '../api';

export function useHistory(couch: Couch, on: boolean) {
  const [history, setHistory] = useState<History | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  // Every episode on the couch, counted: it changes whenever someone marks one.
  const marked = couch.shows.reduce((n, s) => n + Object.values(s.watched).reduce((k, w) => k + w.length, 0), 0);
  const key = `${couch.id}:${couch.shows.length}:${marked}`;

  useEffect(() => {
    if (!on) return;
    let live = true;
    api<{ history: History }>(`/api/couches/${encodeURIComponent(couch.id)}/history`)
      .then((r) => live && (setHistory(r.history), setLoadedFor(couch.id), setError(null)))
      .catch((e: Error) => live && setError(e.message || "Couldn't load what you've watched."));
    return () => {
      live = false;
    };
    // `key` stands for the couch's id and its episode count.
  }, [key, on]);

  // Another couch's history is never shown, even while this one's loads.
  return { history: history && loadedFor === couch.id ? history : null, error };
}
