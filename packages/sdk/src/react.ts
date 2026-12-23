/**
 * Browser side of the SDK.
 *
 *   const { user, loading, login, logout } = useUser();
 *
 * Backed by /_webecke/me, which the gate answers on every app host (and the
 * SDK answers locally in dev mode).
 *
 *   const human = useHumanCheck();   // for forms on app.json's humanCheck paths
 *
 *   const { people } = usePeopleSearch(text);   // find people, e.g. to share with
 *   const { people } = usePeople(ids);          // names and goats for stored ids
 *
 *   const known = useKnownUser();   // the last person signed in here, kept with no signal
 *
 * With no signal, `useUser()` gives the last person signed in here (`offline: true`), so
 * an app works as theirs until the gate can answer again.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { browserStorage, knownUser, noteSignedIn, onKnownUserChange, type KV, type KnownUser } from './offline';
import {
  HUMAN_CHECK_FAILED,
  HUMAN_HEADER,
  PEOPLE_MAX_IDS,
  PEOPLE_MAX_QUERY,
  PEOPLE_MIN_QUERY,
  PEOPLE_PATH,
  type WebeckePerson,
  type WebeckeUser,
} from './types';

export type UserState =
  | { status: 'loading'; user: null; error: null; offline: false }
  | { status: 'ready'; user: WebeckeUser | null; error: null; offline: boolean }
  | { status: 'error'; user: null; error: Error; offline: false };

export interface UserStore {
  getState(): UserState;
  subscribe(listener: () => void): () => void;
  /** Fetch /_webecke/me again. */
  refresh(): Promise<void>;
}

const LOADING: UserState = { status: 'loading', user: null, error: null, offline: false };

export interface UserStoreOptions {
  /** How long to wait for the gate before going on as the last person signed in here. Default 5 seconds. */
  offlineAfterMs?: number;
}

/**
 * The last person signed in here, as a user, for when the gate can't be reached. Their
 * email isn't kept on the phone, so it's empty.
 */
function offlineUser(k: KnownUser): WebeckeUser {
  return { id: k.id, email: '', name: k.name, picture: k.picture, groups: [...k.groups], role: k.role };
}

/**
 * `remember`: where the answer is kept for `knownUser()` (@webecke/sdk/offline), so an
 * app with no signal still knows whose things it's saving.
 *
 * With no signal (the request fails without an answer, or none comes in
 * `offlineAfterMs`), the user is the last person the gate said was signed in here,
 * marked `offline: true`; with nobody remembered, it's the error as before. The gate is
 * asked again when the signal comes back, and when the app comes back to the front while
 * offline. This is only what the page shows: the gate still checks every request.
 */
export function createUserStore(fetchImpl: typeof fetch = (...a) => fetch(...a), remember: KV | null = browserStorage(), options: UserStoreOptions = {}): UserStore {
  const offlineAfterMs = options.offlineAfterMs ?? 5000;
  let state: UserState = LOADING;
  let started = false;
  let inflight: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const set = (next: UserState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  /** Goes on as the last person signed in here; false if there's nobody to go on as. */
  const goOffline = (): boolean => {
    const known = knownUser(remember);
    if (!known) return false;
    set({ status: 'ready', user: offlineUser(known), error: null, offline: true });
    return true;
  };

  const refresh = (): Promise<void> => {
    started = true;
    inflight ??= (async () => {
      // Slow enough to be no signal: go on as the last person here while it keeps trying.
      const slow = setTimeout(() => {
        if (state.status === 'loading') goOffline();
      }, offlineAfterMs);
      try {
        let res: Response;
        try {
          res = await fetchImpl('/_webecke/me', { credentials: 'same-origin', cache: 'no-store' });
        } catch (err) {
          // No answer at all: no signal.
          if (!goOffline()) set({ status: 'error', user: null, error: err instanceof Error ? err : new Error(String(err)), offline: false });
          return;
        }
        if (!res.ok) throw new Error(`/_webecke/me returned ${res.status}`);
        const body = (await res.json()) as { user?: WebeckeUser | null };
        // Nobody signed in doesn't forget who uses this phone; only signing out does.
        if (body.user) noteSignedIn(body.user, remember);
        set({ status: 'ready', user: body.user ?? null, error: null, offline: false });
      } catch (err) {
        set({ status: 'error', user: null, error: err instanceof Error ? err : new Error(String(err)), offline: false });
      } finally {
        clearTimeout(slow);
        inflight = null;
      }
    })();
    return inflight;
  };

  let watching = false;
  /** Asks the gate again when the signal comes back, or the app comes to the front while offline. */
  const watch = () => {
    if (watching || typeof window === 'undefined') return;
    watching = true;
    window.addEventListener('online', () => void refresh());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.offline) void refresh();
    });
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      if (!started) {
        watch();
        void refresh();
      }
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
  // This phone is nobody's now: what's played next is the guest's.
  noteSignedIn(null);
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = `/_webecke/logout?return=${encodeURIComponent(returnTo)}`;
  form.style.display = 'none';
  document.body.appendChild(form);
  form.submit();
}

export interface UseUser {
  /**
   * The signed-in person, or null. Always null while loading. With no signal, the last
   * person signed in here (`offline` is true, and `email` is empty).
   */
  user: WebeckeUser | null;
  loading: boolean;
  /** No signal: `user` is who was signed in here last, not an answer from the gate. */
  offline: boolean;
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
    offline: state.offline,
    error: state.error,
    login,
    logout,
    refresh: userStore.refresh,
  };
}

/**
 * The last person the gate said was signed in on this browser (see `knownUser()` in
 * @webecke/sdk/offline), or null. Unlike `useUser()`, it still has them with no signal,
 * so use it to show whose progress is on screen, and to key it. It changes when someone
 * signs in or out, in this tab or another.
 */
export function useKnownUser(): KnownUser | null {
  const [known, setKnown] = useState<KnownUser | null>(() => knownUser());
  useEffect(() => {
    setKnown(knownUser());
    return onKnownUserChange(setKnown);
  }, []);
  return known;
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
   * Resolves to {} if there's no answer. Only people in a group, and the app's admins,
   * get through without one, so the widget shows for everyone.
   */
  headers(): Promise<Record<string, string>>;
  /** Start the check over, e.g. after the gate said it failed. */
  reset(): void;
  /** The check couldn't load (blocked or offline), so writes from anyone who needs it will be refused. */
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

// ---------- people ----------

/** A people search or lookup the gate refused. `code`: login_required, rate_limited, bad_request, unavailable. */
export class PeopleError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`people ${code} (${status})`);
    this.name = 'PeopleError';
  }
}

export interface PeopleOptions {
  /** For tests. */
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

async function askPeople(params: URLSearchParams, options: PeopleOptions): Promise<WebeckePerson[]> {
  const fetchImpl = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const res = await fetchImpl(`${PEOPLE_PATH}?${params}`, { credentials: 'same-origin', cache: 'no-store', signal: options.signal });
  const body = (await res.json().catch(() => null)) as { people?: WebeckePerson[]; error?: string } | null;
  if (!res.ok || !Array.isArray(body?.people)) throw new PeopleError(res.status, body?.error ?? 'unavailable');
  return body.people;
}

const cleanQuery = (query: string) => query.replace(/\s+/g, ' ').trim();

/** Would findPeople() ask at all? Names need 2 characters; an email (with "@") needs none. */
export function isPeopleQuery(query: string): boolean {
  const q = cleanQuery(query);
  return q.length <= PEOPLE_MAX_QUERY && (q.includes('@') || q.length >= PEOPLE_MIN_QUERY);
}

/**
 * People the signed-in person can find from this app, by name (anywhere in it) or by an
 * exact email address: at most 20, never themself, only people who can open the app, and
 * private people only if they share a group. Each has an id, a name and a goat (no email).
 * Too short a query gives [] without asking.
 */
export async function findPeople(query: string, options: PeopleOptions = {}): Promise<WebeckePerson[]> {
  if (!isPeopleQuery(query)) return [];
  return askPeople(new URLSearchParams({ q: cleanQuery(query) }), options);
}

/**
 * The current name and goat for people an app stored by id (say, who something is shared
 * with). Ids it can't show (deleted accounts, private people outside your groups) are
 * left out: show them as "Someone".
 */
export async function getPeople(ids: readonly string[], options: PeopleOptions = {}): Promise<WebeckePerson[]> {
  const unique = [...new Set(ids.filter((id) => typeof id === 'string' && id !== '' && !id.includes(',')))];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += PEOPLE_MAX_IDS) chunks.push(unique.slice(i, i + PEOPLE_MAX_IDS));
  const found = await Promise.all(chunks.map((c) => askPeople(new URLSearchParams({ ids: c.join(',') }), options)));
  return found.flat();
}

export interface PeopleSearch {
  people: WebeckePerson[];
  /** Waiting for the typing to pause, or for the answer. */
  loading: boolean;
  error: Error | null;
}

/**
 * findPeople() as you type: asks once the text stops changing for `debounceMs` (default
 * 250), and drops answers for text that has since changed.
 */
export function usePeopleSearch(query: string, options: { debounceMs?: number; fetch?: typeof fetch } = {}): PeopleSearch {
  const [state, setState] = useState<PeopleSearch>({ people: [], loading: false, error: null });
  const fetchImpl = options.fetch;
  const debounceMs = options.debounceMs ?? 250;
  useEffect(() => {
    if (!isPeopleQuery(query)) {
      setState({ people: [], loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    const abort = new AbortController();
    const timer = setTimeout(() => {
      findPeople(query, { fetch: fetchImpl, signal: abort.signal }).then(
        (people) => !abort.signal.aborted && setState({ people, loading: false, error: null }),
        (err) => !abort.signal.aborted && setState({ people: [], loading: false, error: err instanceof Error ? err : new Error(String(err)) }),
      );
    }, debounceMs);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query, debounceMs, fetchImpl]);
  return state;
}

export interface PeopleLookup {
  /** By id. An id that's missing can't be shown: show "Someone". */
  people: Record<string, WebeckePerson>;
  loading: boolean;
  error: Error | null;
}

/** getPeople() for a list of ids; asks again when the set of ids changes. */
export function usePeople(ids: readonly string[], options: { fetch?: typeof fetch } = {}): PeopleLookup {
  const key = [...new Set(ids)].sort().join('\n');
  const [state, setState] = useState<PeopleLookup>({ people: {}, loading: key !== '', error: null });
  const fetchImpl = options.fetch;
  useEffect(() => {
    const list = key === '' ? [] : key.split('\n');
    if (!list.length) {
      setState({ people: {}, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    const abort = new AbortController();
    getPeople(list, { fetch: fetchImpl, signal: abort.signal }).then(
      (found) => !abort.signal.aborted && setState({ people: Object.fromEntries(found.map((p) => [p.id, p])), loading: false, error: null }),
      (err) => !abort.signal.aborted && setState({ people: {}, loading: false, error: err instanceof Error ? err : new Error(String(err)) }),
    );
    return () => abort.abort();
  }, [key, fetchImpl]);
  return state;
}
