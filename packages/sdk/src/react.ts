/**
 * Browser side of the SDK.
 *
 *   const { user, loading, login, logout } = useUser();
 *
 * Backed by /_webecke/me, which the gate answers on every app host (and the
 * SDK answers locally in dev mode).
 */
import { useSyncExternalStore } from 'react';
import type { WebeckeUser } from './types';

export type UserState =
  | { status: 'loading'; user: null; error: null }
  | { status: 'ready'; user: WebeckeUser | null; error: null }
  | { status: 'error'; user: null; error: Error };

export interface UserStore {
  getState(): UserState;
  subscribe(listener: () => void): () => void;
  /** Fetch /_webecke/me again. */
  refresh(): Promise<void>;
}

const LOADING: UserState = { status: 'loading', user: null, error: null };

export function createUserStore(fetchImpl: typeof fetch = (...a) => fetch(...a)): UserStore {
  let state: UserState = LOADING;
  let started = false;
  let inflight: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const set = (next: UserState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  const refresh = (): Promise<void> => {
    started = true;
    inflight ??= (async () => {
      try {
        const res = await fetchImpl('/_webecke/me', { credentials: 'same-origin', cache: 'no-store' });
        if (!res.ok) throw new Error(`/_webecke/me returned ${res.status}`);
        const body = (await res.json()) as { user?: WebeckeUser | null };
        set({ status: 'ready', user: body.user ?? null, error: null });
      } catch (err) {
        set({ status: 'error', user: null, error: err instanceof Error ? err : new Error(String(err)) });
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      if (!started) void refresh();
      return () => listeners.delete(listener);
    },
    refresh,
  };
}

let defaultStore: UserStore | null = null;
function store(): UserStore {
  defaultStore ??= createUserStore();
  return defaultStore;
}

function currentPath(): string {
  const { pathname, search, hash } = window.location;
  return pathname + search + hash;
}

/** Send the browser through sign-in, then back to `returnTo` (default: this page). */
export function login(returnTo: string = currentPath()): void {
  window.location.assign(`/_webecke/login?return=${encodeURIComponent(returnTo)}`);
}

/**
 * Sign out, then come back to `returnTo` (default: this page). Submits a POST
 * form: the gate only signs out on POST, so other sites can't do it with a link.
 */
export function logout(returnTo: string = currentPath()): void {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = `/_webecke/logout?return=${encodeURIComponent(returnTo)}`;
  form.style.display = 'none';
  document.body.appendChild(form);
  form.submit();
}

export interface UseUser {
  /** The signed-in person, or null. Always null while loading. */
  user: WebeckeUser | null;
  loading: boolean;
  error: Error | null;
  login: typeof login;
  logout: typeof logout;
  refresh(): Promise<void>;
}

/** Who's signed in. Every component using it shares one request. */
export function useUser(userStore: UserStore = store()): UseUser {
  const state = useSyncExternalStore(userStore.subscribe, userStore.getState, userStore.getState);
  return {
    user: state.user,
    loading: state.status === 'loading',
    error: state.error,
    login,
    logout,
    refresh: userStore.refresh,
  };
}
