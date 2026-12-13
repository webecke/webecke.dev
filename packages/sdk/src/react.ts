/**
 * Browser side of the SDK.
 *
 *   const { user, loading, login, logout } = useUser();
 *
 * Backed by /_webecke/me, which the gate answers on every app host (and the
 * SDK answers locally in dev mode).
 *
 *   const human = useHumanCheck();   // for forms on app.json's humanCheck paths
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { HUMAN_CHECK_FAILED, HUMAN_HEADER, type WebeckeUser } from './types';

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

// ---------- the human check ----------

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}

const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let turnstileScript: Promise<TurnstileApi> | null = null;

function turnstileApi(): TurnstileApi | undefined {
  return (window as unknown as { turnstile?: TurnstileApi }).turnstile;
}

function loadTurnstile(): Promise<TurnstileApi> {
  const ready = turnstileApi();
  if (ready) return Promise.resolve(ready);
  turnstileScript ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TURNSTILE_SRC;
    s.async = true;
    s.onload = () => {
      const api = turnstileApi();
      if (api) resolve(api);
      else reject(new Error('Turnstile didn’t load'));
    };
    s.onerror = () => {
      turnstileScript = null;
      reject(new Error('Turnstile didn’t load'));
    };
    document.head.appendChild(s);
  });
  return turnstileScript;
}

export interface HumanCheck {
  /**
   * Put on an empty <div>. Usually nothing shows; Cloudflare adds a checkbox only when
   * unsure. The div can come and go (say, a "thanks" screen in between): the check
   * follows it.
   */
  ref: (el: HTMLDivElement | null) => void;
  /**
   * Headers to send with the write. Waits for the check (up to 15 seconds), uses its
   * answer once (each answer works once) and starts a fresh check for next time.
   * Resolves to {} if there's no answer; signed-in people get through without one.
   */
  headers(): Promise<Record<string, string>>;
  /** Start the check over, e.g. after the gate said it failed. */
  reset(): void;
  /** The check couldn't load (blocked or offline), so anonymous writes will be refused. */
  unavailable: boolean;
}

export interface HumanCheckOptions {
  /** For tests. */
  fetch?: typeof fetch;
  /** How long headers() waits for an answer. Default 15 seconds. */
  timeoutMs?: number;
}

/**
 * The platform's human check (Cloudflare Turnstile) for a form that posts to one of
 * app.json's `humanCheck` paths. The gate verifies the answer before the request
 * reaches the app; the app never sees a key or an answer.
 *
 *   const human = useHumanCheck();
 *   <div ref={human.ref} />
 *   const res = await fetch('/api/sign', { method: 'POST', headers: { ...(await human.headers()), 'content-type': 'application/json' }, body });
 *   if (res.status === 403 && isHumanCheckFailed(await res.json())) { ... ask them to try again ... }
 *
 * The app's CSP must allow https://challenges.cloudflare.com in script-src and frame-src.
 */
export function useHumanCheck(options: HumanCheckOptions = {}): HumanCheck {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const widget = useRef<string | null>(null);
  const answer = useRef<string | null>(null);
  const waiters = useRef<Array<(a: string | null) => void>>([]);
  const failed = useRef(false);
  const mounted = useRef(true);
  const fetchImpl = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const timeoutMs = options.timeoutMs ?? 15_000;

  const giveUp = (err: unknown) => {
    console.warn('human check unavailable:', err);
    failed.current = true;
    waiters.current.splice(0).forEach((w) => w(null));
    if (mounted.current) setUnavailable(true);
  };

  // The site key, once per form (fetchImpl is only swapped in tests).
  useEffect(() => {
    mounted.current = true;
    (async () => {
      try {
        const res = await fetchImpl('/_webecke/human-check', { credentials: 'same-origin' });
        const body = (await res.json()) as { siteKey?: string | null };
        if (!body.siteKey) throw new Error('no site key');
        if (mounted.current) setSiteKey(body.siteKey);
      } catch (err) {
        giveUp(err);
      }
    })();
    return () => {
      mounted.current = false;
    };
  }, []);

  // A widget in whichever div is on screen; removed when the div goes.
  useEffect(() => {
    if (!el || !siteKey) return;
    let cancelled = false;
    let id: string | null = null;
    loadTurnstile()
      .then((api) => {
        if (cancelled) return;
        id = api.render(el, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          size: 'flexible',
          callback: (a: string) => {
            answer.current = a;
            waiters.current.splice(0).forEach((w) => w(a));
          },
          'expired-callback': () => {
            answer.current = null;
          },
          'error-callback': () => {
            answer.current = null;
          },
        });
        widget.current = id;
      })
      .catch((err) => {
        if (!cancelled) giveUp(err);
      });
    return () => {
      cancelled = true;
      answer.current = null; // it belonged to the widget that's going
      const api = turnstileApi();
      if (id && api) api.remove(id);
      if (widget.current === id) widget.current = null;
    };
  }, [el, siteKey]);

  const reset = useCallback(() => {
    answer.current = null;
    const api = turnstileApi();
    if (widget.current && api) api.reset(widget.current);
  }, []);

  const headers = useCallback((): Promise<Record<string, string>> => {
    const use = (a: string | null): Record<string, string> => {
      if (!a) return {};
      reset(); // this answer is spent: start the next one now
      return { [HUMAN_HEADER]: a };
    };
    if (answer.current) return Promise.resolve(use(answer.current));
    if (failed.current) return Promise.resolve({});
    return new Promise((resolve) => {
      const waiter = (a: string | null) => {
        clearTimeout(timer);
        resolve(use(a));
      };
      const timer = setTimeout(() => {
        waiters.current = waiters.current.filter((w) => w !== waiter);
        resolve({});
      }, timeoutMs);
      waiters.current.push(waiter);
    });
  }, [reset, timeoutMs]);

  return { ref: setEl, headers, reset, unavailable };
}

/** Is this response body the gate saying the human check failed? (It comes with status 403.) */
export function isHumanCheckFailed(body: unknown): boolean {
  return !!body && typeof body === 'object' && (body as { error?: unknown }).error === HUMAN_CHECK_FAILED;
}
