/**
 * The page's data: your couches, the open couch, and changes to it.
 *
 * - Taps show at once and save in the background. If a save fails, the couch reloads
 *   from the server and a toast says so.
 * - Everyone on a couch sees each other's changes: the open couch reloads every 15
 *   seconds while the page is visible, and whenever you come back to it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Couch, CouchMovie, CouchShow, CouchSummary, EpisodeRating, Plan, Rating, Visibility, Watched } from '../../shared/types';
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
  // Like replaceCouch, but waits until every tap has landed, so a quick second tap isn't undone.
  const settleCouch = (r: { couch: Couch }, c: Couch) => (pending.current === 0 ? r.couch : c);
  const moviePath = (movieId: string) => `${base}/movies/${encodeURIComponent(movieId)}`;
  const mapMovie = (movieId: string, fn: (m: CouchMovie) => CouchMovie) => (c: Couch): Couch => ({
    ...c,
    movies: c.movies.map((m) => (m.movie.id === movieId ? fn(m) : m)),
  });
  const newestFirst = (m: CouchMovie): CouchMovie => ({ ...m, watches: [...m.watches].sort((a, b) => b.on.localeCompare(a.on)) });

  const actions = {
    /** Marks or unmarks episodes of one season (1-based season). */
    setWatched(showId: string, season: number, episodes: number[], watched: boolean) {
      const key = 's' + season;
      // Unmarked episodes lose their ratings (the server drops them too).
      const unrated = (c: Couch): Couch => (watched ? c : { ...c, episodeRatings: c.episodeRatings.filter((r) => !(r.showId === showId && r.season === season && episodes.includes(r.episode))) });
      return write(
        (c) =>
          unrated(
            mapShow(showId, (s) => {
              const set = new Set(s.watched[key] ?? []);
              episodes.forEach((e) => (watched ? set.add(e) : set.delete(e)));
              return { ...s, watched: { ...s.watched, [key]: [...set].sort((a, b) => a - b) } };
            })(c),
          ),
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
    /** Puts a show on the couch; `queued`: on its watchlist, for later */
    async addShow(showId: string, color: string, queued = false) {
      const r = await write(null, () => api<{ couch: Couch }>(`${base}/shows`, { method: 'POST', body: JSON.stringify({ showId, color, ...(queued ? { queued } : {}) }) }), replaceCouch);
      return !!r;
    },
    /** Moves a show onto the watchlist, or (false) off it and onto the shelf. */
    setQueued(showId: string, queued: boolean) {
      return write(mapShow(showId, (s) => ({ ...s, queued })), () => api(showPath(showId), { method: 'PATCH', body: JSON.stringify({ queued }) }));
    },
    /** Your stars (1–10 half stars) for a show or movie on the couch, or null to take them back. */
    setRating(userId: string, kind: Rating['kind'], itemId: string, stars: number | null) {
      const mine = (r: Rating) => r.kind === kind && r.id === itemId && r.userId === userId;
      return write(
        (c) => {
          const has = c.ratings.some(mine);
          const ratings = stars === null ? c.ratings.filter((r) => !mine(r)) : has ? c.ratings.map((r) => (mine(r) ? { ...r, stars } : r)) : [...c.ratings, { kind, id: itemId, userId, stars }];
          return { ...c, ratings };
        },
        () => api<{ ratings: Rating[] }>(`${base}/ratings`, { method: 'PUT', body: JSON.stringify({ kind, id: itemId, stars }) }),
        (r, c) => (pending.current === 0 ? { ...c, ratings: r.ratings } : c),
      );
    },
    /** Your stars (1–10 half stars) for an episode the couch watched, or null to take them back. */
    setEpisodeRating(userId: string, showId: string, season: number, episode: number, stars: number | null) {
      const mine = (r: EpisodeRating) => r.userId === userId && r.showId === showId && r.season === season && r.episode === episode;
      return write(
        (c) => {
          const has = c.episodeRatings.some(mine);
          const episodeRatings = stars === null ? c.episodeRatings.filter((r) => !mine(r)) : has ? c.episodeRatings.map((r) => (mine(r) ? { ...r, stars } : r)) : [...c.episodeRatings, { showId, season, episode, userId, stars }];
          return { ...c, episodeRatings };
        },
        () => api<{ episodeRatings: EpisodeRating[] }>(`${base}/episode-ratings`, { method: 'PUT', body: JSON.stringify({ showId, season, episode, stars }) }),
        (r, c) => (pending.current === 0 ? { ...c, episodeRatings: r.episodeRatings } : c),
      );
    },
    async removeShow(showId: string) {
      const r = await write(
        (c) => ({ ...c, shows: c.shows.filter((s) => s.show.id !== showId), currentShowId: c.currentShowId === showId ? null : c.currentShowId }),
        () => api(showPath(showId), { method: 'DELETE' }).then(() => true),
      );
      return !!r;
    },
    async addMovie(movieId: string) {
      return !!(await write(null, () => api<{ couch: Couch }>(`${base}/movies`, { method: 'POST', body: JSON.stringify({ movieId }) }), replaceCouch));
    },
    async removeMovie(movieId: string) {
      const r = await write(
        (c) => ({ ...c, movies: c.movies.filter((m) => m.movie.id !== movieId) }),
        () => api<{ couch: Couch }>(moviePath(movieId), { method: 'DELETE' }),
        settleCouch,
      );
      return !!r;
    },
    /** The couch watched a movie (again) on a day (YYYY-MM-DD). */
    async addWatch(movieId: string, on: string) {
      const r = await write(
        mapMovie(movieId, (m) => newestFirst({ ...m, watches: [{ id: `new-${Date.now()}`, on }, ...m.watches] })),
        () => api<{ couch: Couch }>(`${moviePath(movieId)}/watches`, { method: 'POST', body: JSON.stringify({ on }) }),
        settleCouch,
      );
      return !!r;
    },
    async changeWatch(movieId: string, watchId: string, on: string) {
      const r = await write(
        mapMovie(movieId, (m) => newestFirst({ ...m, watches: m.watches.map((w) => (w.id === watchId ? { ...w, on } : w)) })),
        () => api<{ couch: Couch }>(`${moviePath(movieId)}/watches/${encodeURIComponent(watchId)}`, { method: 'PATCH', body: JSON.stringify({ on }) }),
        settleCouch,
      );
      return !!r;
    },
    async removeWatch(movieId: string, watchId: string) {
      const r = await write(
        mapMovie(movieId, (m) => ({ ...m, watches: m.watches.filter((w) => w.id !== watchId) })),
        () => api<{ couch: Couch }>(`${moviePath(movieId)}/watches/${encodeURIComponent(watchId)}`, { method: 'DELETE' }),
        settleCouch,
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
    /** Someone found with the people search, by their account id: on the couch at once. */
    async addMember(person: { id: string; name: string; picture: string | null }) {
      // The couch has no name for them until they come by; show the one just picked meanwhile.
      const named = (r: { couch: Couch }): Couch => ({
        ...r.couch,
        members: r.couch.members.map((m) => (m.userId === person.id && !m.name ? { ...m, name: person.name, picture: person.picture } : m)),
      });
      return !!(await write(null, () => api<{ couch: Couch }>(`${base}/members`, { method: 'POST', body: JSON.stringify({ userId: person.id }) }), named));
    },
    /** Who can find the couch (owner only). Going private turns away anyone asking. */
    async setVisibility(visibility: Visibility) {
      return !!(await write(
        (c) => ({ ...c, visibility, requests: visibility === 'private' ? [] : c.requests }),
        () => api<{ couch: Couch }>(base, { method: 'PATCH', body: JSON.stringify({ visibility }) }),
        replaceCouch,
      ));
    },
    /** The owner lets someone asking to join onto the couch (yes), or turns them away. */
    async answerRequest(userId: string, yes: boolean) {
      return !!(await write(
        (c) => ({ ...c, requests: c.requests.filter((r) => r !== userId) }),
        () => api<{ couch: Couch }>(`${base}/requests/${encodeURIComponent(userId)}`, { method: yes ? 'POST' : 'DELETE' }),
        replaceCouch,
      ));
    },
    /**
     * Joins someone else's open couch and opens it (true), or asks to join an invite
     * couch (false). Throws with the API's message if it can't.
     */
    async joinCouch(couchId: string) {
      const r = await api<{ joined: boolean }>(`/api/couches/${encodeURIComponent(couchId)}/join`, { method: 'POST' });
      if (r.joined) {
        await loadMe();
        setCouchId(couchId);
      }
      return r.joined;
    },
    /** Takes back a request to join. */
    async cancelRequest(couchId: string) {
      await api(`/api/couches/${encodeURIComponent(couchId)}/join`, { method: 'DELETE' });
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
