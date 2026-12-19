/**
 * Vroom's state on the page: who's signed in (or was, while offline), their cars, and
 * their outbox.
 *
 * - Fill-ups and maintenance are always saved to the outbox first, stamped with the
 *   person's id, then sent (shared/outbox.ts). So saving works the same with or without
 *   signal.
 * - The outbox is sent when the page opens, when the phone comes back online or the app
 *   back to the front, after each save, and every 30 seconds while something waits.
 * - The last data from the server is kept on the phone for the person it belongs to, so
 *   the app opens with no signal. Signing out, or someone else signing in, drops it.
 * - Everything else (cars, sharing, reminder intervals, deleting, importing) needs a connection.
 */
import { createUserStore, logout as sdkLogout, useUser } from '@webecke/sdk/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  dropItem,
  enqueue,
  flush,
  forgetUser,
  itemsFor,
  lastUser,
  readOutbox,
  rememberUser,
  requestFor,
  saveData,
  savedData,
  withPending,
  type KnownUser,
  type KV,
  type OutboxItem,
  type WhoAmI,
} from '../../shared/outbox';
import type { VroomData, Car, FillUpInput, ImportInput, LocationsInput, Member, ServiceInput } from '../../shared/types';
import type { Reminders } from '../../shared/reminders';
import { api } from '../api';

/** One sign-in check for the whole page, which the outbox can also ask (see whoAmI). */
export const userStore = createUserStore();

const kv: KV = (() => {
  try {
    return window.localStorage;
  } catch {
    const map = new Map<string, string>();
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
  }
})();

/** Who the gate says is signed in. A failed check means no signal (or the gate is down): 'offline'. */
async function whoAmI(): Promise<WhoAmI> {
  await userStore.refresh();
  const s = userStore.getState();
  if (s.status !== 'ready') return 'offline';
  return s.user ? { id: s.user.id } : null;
}

async function send(item: OutboxItem): Promise<Response> {
  const { path, init } = requestFor(item);
  return fetch(path, init);
}

export type Connection = 'online' | 'offline' | 'signed-out';

export function useVroom() {
  const { user, loading, error: userError } = useUser(userStore);
  const [known, setKnown] = useState<KnownUser | null>(() => lastUser(kv));
  const [serverData, setServerData] = useState<VroomData | null>(() => {
    const k = lastUser(kv);
    return k ? savedData(kv, k.id) : null;
  });
  const [items, setItems] = useState<OutboxItem[]>(() => readOutbox(kv));
  const [connection, setConnection] = useState<Connection>(() => (navigator.onLine ? 'online' : 'offline'));
  const [syncing, setSyncing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // The gate answered with a person: remember them for opening offline. Someone new on
  // this phone: drop what was shown for the last person.
  useEffect(() => {
    if (!user) return;
    const next: KnownUser = { id: user.id, name: user.name, picture: user.picture };
    if (known?.id !== user.id) setServerData(savedData(kv, user.id));
    rememberUser(kv, next);
    setKnown(next);
  }, [user?.id, user?.name, user?.picture]);

  /**
   * Who this page is for. The signed-in person when the gate has said so; while there's
   * no answer (no signal, or still asking), whoever it said last on this phone. Changing
   * who's signed in needs the network, so with no signal it's still them.
   */
  const me: KnownUser | null = user ? { id: user.id, name: user.name, picture: user.picture } : loading || userError ? known : null;
  const signedOut = !loading && !userError && !user;

  const meRef = useRef(me);
  meRef.current = me;

  const load = useCallback(async () => {
    // Only load for someone the gate has said is signed in: the data is saved under their id.
    let state = userStore.getState();
    if (state.status === 'loading') {
      await userStore.refresh();
      state = userStore.getState();
    }
    if (state.status === 'error') return setConnection('offline');
    const who = state.user;
    if (!who) return setConnection('signed-out');
    let res: Response;
    try {
      res = await fetch('/api/data', { cache: 'no-store' });
    } catch {
      setConnection('offline');
      return;
    }
    if (res.status === 401) return setConnection('signed-out');
    if (!res.ok) return setLoadError(`Couldn't load your cars (${res.status}). Pull down or reopen to try again.`);
    const data = (await res.json()) as VroomData;
    saveData(kv, who.id, data);
    setServerData(data);
    setLoadError(null);
    setConnection('online');
  }, []);

  const running = useRef<Promise<void> | null>(null);
  const sync = useCallback((): Promise<void> => {
    running.current ??= (async () => {
      setSyncing(true);
      try {
        const result = await flush(kv, whoAmI, send);
        setItems(readOutbox(kv));
        if (result.state === 'offline') setConnection('offline');
        else if (result.state === 'signed-out') setConnection('signed-out');
        else await load();
      } finally {
        setSyncing(false);
        running.current = null;
      }
    })();
    return running.current;
  }, [load]);

  // When to send: now, back online, back to the front, and every 30 s while something waits.
  useEffect(() => {
    void sync();
    const onOnline = () => void sync();
    const onOffline = () => setConnection('offline');
    const onVisible = () => document.visibilityState === 'visible' && void sync();
    // Another tab of Vroom saved or sent something.
    const onStorage = () => setItems(readOutbox(kv));
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sync]);

  const mine = useMemo(() => itemsFor(items, me?.id), [items, me?.id]);
  const waiting = mine.filter((i) => !i.error);
  const refused = mine.filter((i) => i.error);
  const heldForOthers = items.length - mine.length;

  useEffect(() => {
    if (!waiting.length) return;
    const t = setInterval(() => document.visibilityState === 'visible' && void sync(), 30_000);
    return () => clearInterval(t);
  }, [waiting.length, sync]);

  const data = useMemo(() => (serverData && me ? withPending(serverData, waiting) : null), [serverData, waiting, me]);
  const pendingIds = useMemo(() => new Set(waiting.map((i) => i.id)), [waiting]);

  // ---------- Saving: works offline ----------

  const save = useCallback(
    (item: Omit<OutboxItem, 'userId' | 'savedAt'>) => {
      const who = meRef.current;
      if (!who) return;
      enqueue(kv, { ...item, userId: who.id, savedAt: new Date().toISOString() } as OutboxItem);
      setItems(readOutbox(kv));
      void sync();
    },
    [sync],
  );
  const saveFillUp = useCallback((id: string, body: FillUpInput) => save({ id, kind: 'fillup', body }), [save]);
  const saveService = useCallback((id: string, body: ServiceInput) => save({ id, kind: 'service', body }), [save]);

  /** Drops a waiting entry, or deletes a saved one (that needs a connection). */
  const deleteEntry = useCallback(
    async (kind: 'fillup' | 'service', id: string) => {
      const onServer = serverData?.cars.some((c) => (kind === 'fillup' ? c.fillups : c.services).some((x) => x.id === id));
      if (onServer) await api(`/api/${kind === 'fillup' ? 'fillups' : 'services'}/${id}`, { method: 'DELETE' });
      dropItem(kv, id);
      setItems(readOutbox(kv));
      if (onServer) await load();
    },
    [serverData, load],
  );

  const discard = useCallback((id: string) => {
    dropItem(kv, id);
    setItems(readOutbox(kv));
  }, []);

  // ---------- Needs a connection ----------

  const addCar = useCallback(
    async (name: string, color: string) => {
      const { car } = await api<{ car: Car }>('/api/cars', { method: 'POST', body: JSON.stringify({ name, color }) });
      await load();
      return car;
    },
    [load],
  );
  const updateCar = useCallback(
    async (id: string, changes: { name?: string; color?: string }) => {
      await api(`/api/cars/${id}`, { method: 'PATCH', body: JSON.stringify(changes) });
      await load();
    },
    [load],
  );
  const deleteCar = useCallback(
    async (id: string) => {
      await api(`/api/cars/${id}`, { method: 'DELETE' });
      await load();
    },
    [load],
  );
  const addMember = useCallback(
    async (carId: string, userId: string) => {
      await api<{ members: Member[] }>(`/api/cars/${carId}/members`, { method: 'POST', body: JSON.stringify({ userId }) });
      await load();
    },
    [load],
  );
  const removeMember = useCallback(
    async (carId: string, userId: string) => {
      await api(`/api/cars/${carId}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
      await load();
    },
    [load],
  );

  const setReminders = useCallback(
    async (carId: string, reminders: Reminders) => {
      await api(`/api/cars/${carId}/reminders`, { method: 'PUT', body: JSON.stringify(reminders) });
      await load();
    },
    [load],
  );

  /** Fill-ups from a spreadsheet, all at once. */
  const importFillUps = useCallback(
    async (carId: string, input: ImportInput) => {
      const { imported } = await api<{ imported: number }>(`/api/cars/${carId}/import`, { method: 'POST', body: JSON.stringify(input) });
      await load();
      return imported;
    },
    [load],
  );

  /** Where stations are, from a spreadsheet: only ones with no location yet take one. */
  const placeStations = useCallback(
    async (input: LocationsInput) => {
      const { placed } = await api<{ placed: number }>('/api/stations/locations', { method: 'POST', body: JSON.stringify(input) });
      await load();
      return placed;
    },
    [load],
  );

  /** Sign out: forget this person's saved data here. Their waiting entries stay, for them. */
  const logout = useCallback(() => {
    forgetUser(kv);
    sdkLogout('/');
  }, []);

  return {
    me,
    loading: loading && !known,
    signedOut,
    connection: signedOut ? ('signed-out' as const) : connection,
    syncing,
    loadError,
    data,
    pendingIds,
    waiting,
    refused,
    heldForOthers,
    sync,
    saveFillUp,
    saveService,
    deleteEntry,
    discard,
    addCar,
    updateCar,
    deleteCar,
    addMember,
    removeMember,
    setReminders,
    importFillUps,
    placeStations,
    logout,
  };
}

export type Vroom = ReturnType<typeof useVroom>;
