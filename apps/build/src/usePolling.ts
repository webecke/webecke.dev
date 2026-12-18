/**
 * Load something now, then again every few seconds while the page is on screen.
 *
 * What was last loaded for a key stays in memory, so going back to a page shows it at
 * once (and quietly checks for news) instead of a blank "loading". `prefetch()` starts a
 * load before the page that needs it is open: on first load, or when a link is pointed at.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** Last data per key, kept for the life of the page (one person's own requests). */
const cache = new Map<string, unknown>();
/** Loads started by prefetch() that a page can pick up instead of starting its own. */
const inflight = new Map<string, Promise<unknown>>();

/**
 * Start loading `url` for `key` now, if nothing's cached or on its way. `select` turns the
 * answer into what the page's own load returns, so the two are the same. Quiet: a failure
 * is dropped, and the page loads it again itself (and shows the error) when it opens.
 */
export function prefetch(key: string, url: string, select: (body: never) => unknown = (body) => body): void {
  if (cache.has(key) || inflight.has(key)) return;
  const p = fetch(url)
    .then((res) => (res.ok ? (res.json() as Promise<never>).then(select) : null))
    .catch(() => null)
    .then((data) => {
      if (data !== null && !cache.has(key)) cache.set(key, data);
      return data;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
}

export function usePolling<T>(load: () => Promise<T>, everyMs: number, key: string) {
  const [data, setDataState] = useState<T | null>(() => (cache.get(key) as T | undefined) ?? null);
  const [error, setError] = useState<string | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const keyRef = useRef(key);
  keyRef.current = key;
  // The last answer as text: an unchanged answer doesn't re-draw the page.
  const lastJson = useRef<string | null>(null);

  const dataRef = useRef(data);
  dataRef.current = data;

  /** Show this now (an answer from an action, or a guess until the next load). */
  const setData = useCallback((next: T | ((prev: T | null) => T)) => {
    const value = typeof next === 'function' ? (next as (prev: T | null) => T)(dataRef.current) : next;
    dataRef.current = value;
    cache.set(keyRef.current, value);
    lastJson.current = JSON.stringify(value);
    setDataState(value);
  }, []);

  const refresh = useCallback(async () => {
    const forKey = keyRef.current;
    try {
      const next = await loadRef.current();
      if (forKey !== keyRef.current) return; // the page moved on while this loaded
      cache.set(forKey, next);
      const json = JSON.stringify(next);
      if (json !== lastJson.current) {
        lastJson.current = json;
        setDataState(next);
      }
      setError(null);
    } catch (e) {
      if (forKey === keyRef.current) setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const cached = (cache.get(key) as T | undefined) ?? null;
    lastJson.current = cached === null ? null : JSON.stringify(cached);
    setDataState(cached);
    setError(null);
    let timer: ReturnType<typeof setInterval> | undefined;
    let first = true;
    const start = () => {
      clearInterval(timer);
      if (document.visibilityState !== 'visible') return;
      // A prefetch already on its way counts as the first load.
      const pending = first ? inflight.get(key) : undefined;
      first = false;
      if (pending) {
        void pending.then((d) => {
          if (d !== null && keyRef.current === key && lastJson.current === null) {
            lastJson.current = JSON.stringify(d);
            setDataState(d as T);
          }
          if (d === null) void refresh();
        });
      } else {
        void refresh();
      }
      timer = setInterval(() => void refresh(), everyMs);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', start);
    };
  }, [key, everyMs, refresh]);

  return { data, setData, error, refresh };
}

/** The time now, moved on every `everyMs`, so "3m ago" keeps up between loads. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
