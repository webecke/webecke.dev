/**
 * The page's data: your couches, the open couch, and changes to it.
 *
 * - Taps show at once and save in the background. If a save fails, the couch reloads
 *   from the server and a toast says so.
 * - Everyone on a couch sees each other's changes: the open couch reloads every 15
 *   seconds while the page is visible, and whenever you come back to it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Couch, CouchShow, CouchSummary, Plan, Watched } from '../../shared/types';
import { api } from '../api';

const LS_COUCH = 'couchlog.couch';
const POLL_MS = 15_000;

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};

export type SyncState = 'loading' | 'synced' | 'saving' | 'offline';

export function useCouchLog(onError: (msg: string) => void) {
  const [couches, setCouches] = useState<CouchSummary[] | null>(null);
  const [couchId, setCouchIdState] = useState<string | null>(null);
  const [couch, setCouch] = useState<Couch | null>(null);
  const [sync, setSync] = useState<SyncState>('loading');
  const [fatal, setFatal] = useState<string | null>(null);
  // Writes in flight, and a counter that moves on every local change: a reload that
  // started before a change would bring back old data, so it's dropped.
  const pending = useRef(0);
  const version = useRef(0);
  const couchRef = useRef<Couch | null>(null);
  couchRef.current = couch;

  const loadMe = useCallback(async () => {
    const { couches } = await api<{ couches: CouchSummary[] }>('/api/me');
    setCouches(couches);
    return couches;
  }, []);

  const loadCouch = useCallback(async (id: string, quiet = false) => {
    const v = version.current;
    try {
      const { couch } = await api<{ couch: Couch }>(`/api/couches/${encodeURIComponent(id)}`);
      if (v !== version.current || pending.current > 0) return; // a newer local change wins
      setCouch(couch);
      setSync('synced');
    } catch (e) {
      if (!quiet) onError((e as Error).message);
      setSync('offline');
      throw e;
    }
  }, [onError]);

  const setCouchId = useCallback((id: string) => {
    ls.set(LS_COUCH, id);
    setCouchIdState(id);
  }, []);

  // First load: couches, then the one you had open last time.
  useEffect(() => {
    loadMe()
      .then((list) => {
        const saved = ls.get(LS_COUCH);
        setCouchIdState(list.find((c) => c.id === saved)?.id ?? list[0]?.id ?? null);
      })
      .catch((e: Error) => setFatal(e.message));
  }, [loadMe]);

  useEffect(() => {
    if (!couchId) return;
    if (couchRef.current?.id !== couchId) setCouch(null);
    loadCouch(couchId).catch(() => {
      // Removed from it since last time? Fall back to another couch.
      loadMe().then((list) => {
        if (!list.some((c) => c.id === couchId) && list[0]) setCouchId(list[0].id);
      }).catch(() => {});
    });
  }, [couchId, loadCouch, loadMe, setCouchId]);

  // Keep up with everyone else on the couch.
  useEffect(() => {
    if (!couchId) return;
    const tick = () => {
      if (document.visibilityState === 'visible' && pending.current === 0) loadCouch(couchId, true).catch(() => {});
    };
    const timer = setInterval(tick, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        tick();
        loadMe().catch(() => {}); // picks up couches you were just added to
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', tick);
    };
  }, [couchId, loadCouch, loadMe]);

  /** Applies a change locally now, then runs the request. On failure, reloads. */
  const write = useCallback(
    async <T,>(local: ((c: Couch) => Couch) | null, request: () => Promise<T>, after?: (result: T, c: Couch) => Couch): Promise<T | undefined> => {
      version.current++;
      if (local) setCouch((c) => (c ? local(c) : c));
      pending.current++;
      setSync('saving');
      try {
        const result = await request();
        pending.current--;
        version.current++;
        if (after) setCouch((c) => (c ? after(result, c) : c));
        if (pending.current === 0) setSync('synced');
        return result;
      } catch (e) {
        pending.current--;
        onError((e as Error).message || "That change didn't save. Check your connection and try again.");
        setSync('offline');
        if (pending.current === 0 && couchRef.current) loadCouch(couchRef.current.id, true).catch(() => {});
        return undefined;
      }
    },
    [loadCouch, onError],
  );

  const id = couch?.id ?? '';
  const base = `/api/couches/${encodeURIComponent(id)}`;
  const showPath = (showId: string) => `${base}/shows/${encodeURIComponent(showId)}`;
  const mapShow = (showId: string, fn: (s: CouchShow) => CouchShow) => (c: Couch): Couch => ({
    ...c,
    shows: c.shows.map((s) => (s.show.id === showId ? fn(s) : s)),
  });
  const replaceCouch = (r: { couch: Couch }) => r.couch;

  const actions = {
    /** Marks or unmarks episodes of one season (1-based season). */
    setWatched(showId: string, season: number, episodes: number[], watched: boolean) {
      const key = 's' + season;
      return write(
        mapShow(showId, (s) => {
          const set = new Set(s.watched[key] ?? []);
          episodes.forEach((e) => (watched ? set.add(e) : set.delete(e)));
          return { ...s, watched: { ...s.watched, [key]: [...set].sort((a, b) => a - b) } };
        }),
        () => api<{ watched: Watched }>(`${showPath(showId)}/watched`, { method: 'POST', body: JSON.stringify({ season, episodes, watched }) }),
        // Only take the server's copy once every tap has landed, so a quick second tap isn't undone.
        (r, c) => (pending.current === 0 ? mapShow(showId, (s) => ({ ...s, watched: r.watched }))(c) : c),
      );
    },
    setPlan(showId: string, plan: Plan | null) {
      return write(mapShow(showId, (s) => ({ ...s, plan })), () => api(showPath(showId), { method: 'PATCH', body: JSON.stringify({ plan }) }));
    },
    setColor(showId: string, color: string) {
      return write(mapShow(showId, (s) => ({ ...s, color })), () => api(showPath(showId), { method: 'PATCH', body: JSON.stringify({ color }) }));
    },
    setCurrent(showId: string | null) {
      return write((c) => ({ ...c, currentShowId: showId }), () => api(base, { method: 'PATCH', body: JSON.stringify({ currentShowId: showId }) }));
    },
    async addShow(showId: string, color: string) {
      const r = await write(null, () => api<{ couch: Couch }>(`${base}/shows`, { method: 'POST', body: JSON.stringify({ showId, color }) }), replaceCouch);
      return !!r;
    },
    async removeShow(showId: string) {
      const r = await write(
        (c) => ({ ...c, shows: c.shows.filter((s) => s.show.id !== showId), currentShowId: c.currentShowId === showId ? null : c.currentShowId }),
        () => api(showPath(showId), { method: 'DELETE' }).then(() => true),
      );
      return !!r;
    },
    /** After the catalog copy of a show changed (episodes added, renamed…). */
    refresh() {
      return couchRef.current ? loadCouch(couchRef.current.id, true).catch(() => {}) : Promise.resolve();
    },
    async rename(name: string) {
      const r = await write(null, () => api<{ couch: Couch }>(base, { method: 'PATCH', body: JSON.stringify({ name }) }), replaceCouch);
      if (r) setCouches((list) => list?.map((c) => (c.id === id ? { ...c, name: r.couch.name } : c)) ?? null);
      return !!r;
    },
    async invite(email: string) {
      return !!(await write(null, () => api<{ couch: Couch }>(`${base}/invites`, { method: 'POST', body: JSON.stringify({ email }) }), replaceCouch));
    },
    async uninvite(email: string) {
      return !!(await write(null, () => api<{ couch: Couch }>(`${base}/invites/${encodeURIComponent(email)}`, { method: 'DELETE' }), replaceCouch));
    },
    async removeMember(userId: string) {
      return !!(await write(null, () => api<{ couch: Couch }>(`${base}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' }), replaceCouch));
    },
    /** Leave the couch (members) or delete it (owner), then open another. */
    async leaveOrDelete(selfId: string, isOwner: boolean) {
      const ok = await write(null, () => api(isOwner ? base : `${base}/members/${encodeURIComponent(selfId)}`, { method: 'DELETE' }).then(() => true));
      if (!ok) return false;
      const list = await loadMe();
      setCouch(null);
      if (list[0]) setCouchId(list[0].id);
      return true;
    },
    async createCouch(name: string) {
      const r = await api<{ couch: CouchSummary }>('/api/couches', { method: 'POST', body: JSON.stringify({ name }) });
      await loadMe();
      setCouchId(r.couch.id);
      return r.couch;
    },
    async importBackup(shows: unknown) {
      const r = await api<{ imported: string[]; couch: Couch }>(`${base}/import`, { method: 'POST', body: JSON.stringify({ shows }) });
      version.current++;
      setCouch(r.couch);
      return r.imported;
    },
  };

  return { couches, couchId, couch, sync, fatal, setCouchId, actions };
}

export type Actions = ReturnType<typeof useCouchLog>['actions'];
