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
 *   const push = usePush();   // this person's notifications for this app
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
  PUSH_PATH,
  PUSH_SW_PATH,
  PUSH_SW_SCOPE,
  type PushDevice,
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
 * If this device gets the app's notifications, it first turns them off here (for up to
 * 2 seconds), so a shared device stops getting this person's. That works on every page,
 * whether or not it used `usePush()`, and costs nothing when they're off.
 */
export function logout(returnTo: string = currentPath()): void {
  // This phone is nobody's now: what's played next is the guest's.
  noteSignedIn(null);
  const platform = typeof window === 'undefined' ? null : browserPush();
  if (!defaultPushStore && !platform?.mode()) {
    submitLogout(returnTo);
    return;
  }
  void turnOffBeforeLogout(platform, 2000).finally(() => submitLogout(returnTo));
}

function submitLogout(returnTo: string): void {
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

// ---------- notifications ----------

/**
 * This device's notifications for this app:
 * - `loading`: still finding out.
 * - `signed-out`: only signed-in people can have notifications.
 * - `unsupported`: this browser can't get push (old iOS, in-app browsers), or the app
 *   doesn't send notifications (no `"notify": true` in app.json).
 * - `install-first`: iPhone or iPad, not opened from the Home Screen. Push works there
 *   once the site is added to the Home Screen; show how.
 * - `blocked`: the person said no to the browser's prompt; only the phone's or browser's
 *   settings can undo that.
 * - `off` / `on`.
 * - `unavailable`: the platform couldn't be reached; it asks again when the page comes back.
 */
export type PushStatus = 'loading' | 'signed-out' | 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on' | 'unavailable';

export interface PushState {
  status: PushStatus;
  /** The signed-in person's devices with notifications on for this app, this one included. */
  devices: PushDevice[];
  /** turnOn() / turnOff() / turnOffEverywhere() is running. */
  busy: boolean;
  /** What went wrong with the last turnOn() / turnOff(), if it did. */
  error: Error | null;
}

/** A browser push subscription, as much of it as the SDK uses. */
export interface PushSubscriptionLike {
  endpoint: string;
  options?: { applicationServerKey?: ArrayBuffer | null };
  toJSON(): { endpoint?: string; keys?: Record<string, string> };
  unsubscribe(): Promise<boolean>;
}

/** The browser's push features, behind an interface so tests can stand in for them. */
export interface PushPlatform {
  /** How this browser subscribes: from the page (Safari 18.4+), through a service worker, or not at all. */
  mode(): 'page' | 'worker' | null;
  /** An iPhone or iPad not opened from the Home Screen. */
  needsInstall(): boolean;
  /** Notification permission, or null if there's no Notification API. */
  permission(): NotificationPermission | null;
  getSubscription(): Promise<PushSubscriptionLike | null>;
  /** Asks for permission if needed. Call from a tap. */
  subscribe(key: Uint8Array): Promise<PushSubscriptionLike>;
}

function isAppleMobile(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1 && nav.standalone !== undefined);
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
}

type PagePushManager = PushManager;
const pagePushManager = (): PagePushManager | undefined => (window as unknown as { pushManager?: PagePushManager }).pushManager;

async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  const reg = await navigator.serviceWorker.register(PUSH_SW_PATH, { scope: PUSH_SW_SCOPE });
  if (reg.active) return reg;
  const worker = reg.installing ?? reg.waiting;
  if (!worker) throw new Error('the notification service worker didn’t start');
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      if (worker.state === 'activated') resolve();
      else if (worker.state === 'redundant') reject(new Error('the notification service worker didn’t start'));
    };
    worker.addEventListener('statechange', check);
    check();
  });
  return reg;
}

/** The real browser. */
export function browserPush(): PushPlatform {
  return {
    mode() {
      if (typeof window === 'undefined') return null;
      if (pagePushManager()) return 'page';
      if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'worker';
      return null;
    },
    needsInstall: () => isAppleMobile() && !isStandalone(),
    permission: () => ('Notification' in window ? Notification.permission : null),
    async getSubscription() {
      const page = pagePushManager();
      if (page) return (await page.getSubscription()) as PushSubscriptionLike | null;
      const reg = await navigator.serviceWorker.getRegistration(PUSH_SW_SCOPE);
      // The SDK's offline worker covers the whole site, so it matches this URL too when
      // ours isn't installed; only ours counts.
      if (!reg || !reg.scope.endsWith(PUSH_SW_SCOPE)) return null;
      return (await reg.pushManager.getSubscription()) as PushSubscriptionLike | null;
    },
    async subscribe(key) {
      const options: PushSubscriptionOptionsInit = { userVisibleOnly: true, applicationServerKey: key as BufferSource };
      const page = pagePushManager();
      if (page) return (await page.subscribe(options)) as PushSubscriptionLike;
      const reg = await activeRegistration();
      return (await reg.pushManager.subscribe(options)) as PushSubscriptionLike;
    },
  };
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function sameKey(sub: PushSubscriptionLike, key: Uint8Array): boolean {
  const k = sub.options?.applicationServerKey;
  if (!k) return true; // can't tell: keep it
  const a = new Uint8Array(k);
  return a.length === key.length && a.every((b, i) => b === key[i]);
}

/** A failed push request: `code` login_required, forbidden, bad_request, unavailable, … */
export class PushError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`notifications ${code} (${status})`);
    this.name = 'PushError';
  }
}

export interface PushStore {
  getState(): PushState;
  subscribe(listener: () => void): () => void;
  /** Ask the platform again (also done when the page becomes visible, or the signal comes back). */
  refresh(): Promise<void>;
  turnOn(): Promise<void>;
  turnOff(): Promise<void>;
  turnOffEverywhere(): Promise<void>;
}

export interface PushStoreOptions {
  /** For tests. */
  fetch?: typeof fetch;
  /** For tests: stands in for the browser's push features. */
  platform?: PushPlatform;
}

/** The endpoint dev mode uses for this browser; dev mode never asks the browser. */
const DEV_ENDPOINT = 'dev:this-browser';

const PUSH_LOADING: PushState = { status: 'loading', devices: [], busy: false, error: null };

export function createPushStore(options: PushStoreOptions = {}): PushStore {
  const fetchImpl = options.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const platform = options.platform ?? browserPush();
  let state: PushState = PUSH_LOADING;
  let started = false;
  let inflight: Promise<void> | null = null;
  /** undefined: not asked yet; null: local dev; a key: production. Missing → `unsupported`. */
  let key: Uint8Array | null | undefined;
  let missing = false;
  /** Dev mode: whether this browser is "on" (it never asks the browser). */
  let devOn = false;
  const listeners = new Set<() => void>();
  const set = (next: Partial<PushState>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };

  const post = async (action: 'on' | 'off' | 'status', body: unknown) => {
    const res = await fetchImpl(`${PUSH_PATH}/${action}`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new PushError(res.status, err?.error ?? (res.status === 404 ? 'not_found' : 'unavailable'));
    }
    return res;
  };

  const loadKey = async () => {
    if (key !== undefined || missing) return;
    const res = await fetchImpl(`${PUSH_PATH}/key`, { credentials: 'same-origin' });
    if (res.status === 404) {
      missing = true;
      return;
    }
    if (!res.ok) throw new PushError(res.status, 'unavailable');
    const body = (await res.json()) as { key?: string | null };
    key = typeof body.key === 'string' && body.key ? fromBase64Url(body.key) : null;
  };

  const dev = () => key === null;

  /** This browser's subscription, if it has one (dev mode: the pretend one). */
  const local = async (): Promise<PushSubscriptionLike | null> => {
    if (dev()) return devOn ? { endpoint: DEV_ENDPOINT, toJSON: () => ({}), unsubscribe: async () => ((devOn = false), true) } : null;
    if (!platform.mode()) return null;
    try {
      return await platform.getSubscription();
    } catch {
      return null;
    }
  };

  const load = async () => {
    await loadKey();
    if (missing) {
      set({ status: 'unsupported', devices: [] });
      return;
    }
    const sub = await local();
    let answer: { on?: boolean; devices?: PushDevice[] };
    try {
      answer = (await (await post('status', sub ? { endpoint: sub.endpoint } : {})).json()) as typeof answer;
    } catch (err) {
      if (err instanceof PushError && err.code === 'login_required') {
        set({ status: 'signed-out', devices: [] });
        return;
      }
      throw err;
    }
    const devices = Array.isArray(answer.devices) ? answer.devices : [];
    // The platform doesn't know this subscription (turned off on Account, or the device
    // now belongs to someone else): drop the browser's copy.
    if (sub && !answer.on) await sub.unsubscribe().catch(() => false);
    let status: PushStatus;
    if (dev()) status = devOn && answer.on ? 'on' : 'off';
    else if (platform.needsInstall()) status = 'install-first';
    else if (!platform.mode()) status = 'unsupported';
    else if (sub && answer.on) status = 'on';
    else if (platform.permission() === 'denied') status = 'blocked';
    else status = 'off';
    set({ status, devices });
  };

  const refresh = (): Promise<void> => {
    started = true;
    inflight ??= (async () => {
      try {
        await load();
      } catch {
        set({ status: 'unavailable' });
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  };

  /** Runs an action with `busy` set, records its error, then asks again. */
  const act = async (fn: () => Promise<void>) => {
    set({ busy: true, error: null });
    try {
      await fn();
    } catch (err) {
      set({ error: err instanceof Error ? err : new Error(String(err)) });
    } finally {
      // A refresh that started during the action may have read the old state: ask afresh.
      if (inflight) await inflight;
      await refresh();
      set({ busy: false });
    }
  };

  const turnOn = () =>
    act(async () => {
      await loadKey();
      if (missing) throw new PushError(404, 'not_set_up');
      if (dev()) {
        await post('on', { endpoint: DEV_ENDPOINT, keys: { p256dh: 'dev', auth: 'dev' } });
        devOn = true;
        return;
      }
      if (platform.needsInstall() || !platform.mode()) throw new PushError(0, 'unsupported');
      let sub = await local();
      // Made with an older key: it can't receive anything any more.
      if (sub && !sameKey(sub, key!)) {
        await sub.unsubscribe().catch(() => false);
        sub = null;
      }
      sub ??= await platform.subscribe(key!);
      const json = sub.toJSON();
      await post('on', { endpoint: sub.endpoint, keys: json.keys ?? {} });
    });

  const turnOff = () =>
    act(async () => {
      await loadKey();
      if (missing) return;
      const sub = await local();
      if (!sub) return;
      await post('off', { endpoint: sub.endpoint });
      await sub.unsubscribe().catch(() => false);
    });

  const turnOffEverywhere = () =>
    act(async () => {
      await loadKey();
      if (missing) return;
      await post('off', { all: true });
      const sub = await local();
      if (sub) await sub.unsubscribe().catch(() => false);
    });

  const onVisible = () => {
    if (document.visibilityState === 'visible' && !state.busy) void refresh();
  };
  const onOnline = () => {
    if (!state.busy) void refresh();
  };

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      if (!started) {
        void refresh();
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
        if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
      }
      return () => listeners.delete(listener);
    },
    refresh,
    turnOn,
    turnOff,
    turnOffEverywhere,
  };
}

let defaultPushStore: PushStore | null = null;
function pushStore(): PushStore {
  defaultPushStore ??= createPushStore();
  return defaultPushStore;
}

export interface UsePush extends PushState {
  /** Turn notifications on for this device. Call it from a tap or click: Safari asks for permission only then. */
  turnOn(): Promise<void>;
  /** Turn them off for this device. */
  turnOff(): Promise<void>;
  /** Turn them off on all the person's devices for this app. */
  turnOffEverywhere(): Promise<void>;
  refresh(): Promise<void>;
}

/**
 * The signed-in person's notifications for this app: whether this device gets them
 * (`status`), on which devices they're on (`devices`), and buttons to change that. The
 * app needs `"notify": true` in app.json. Every component using it shares one store.
 *
 *   const push = usePush();
 *   if (push.status === 'off') <Button onClick={push.turnOn} disabled={push.busy}>Turn on notifications</Button>
 */
export function usePush(store: PushStore = pushStore()): UsePush {
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return { ...state, turnOn: store.turnOn, turnOff: store.turnOff, turnOffEverywhere: store.turnOffEverywhere, refresh: store.refresh };
}

/**
 * Turns notifications off on this device before signing out, so a shared device doesn't
 * keep getting the last person's. Uses the page's store if it has one (it knows dev
 * mode); otherwise asks the browser for this app's subscription, and only if there is
 * one tells the platform. Gives up after `ms` so signing out never hangs.
 */
async function turnOffBeforeLogout(platform: PushPlatform | null, ms: number): Promise<void> {
  const turnOff = async () => {
    if (defaultPushStore) return defaultPushStore.turnOff();
    const sub = await platform?.getSubscription().catch(() => null);
    if (!sub) return;
    await fetch(`${PUSH_PATH}/off`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => null);
    await sub.unsubscribe().catch(() => false);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([turnOff().catch(() => {}), new Promise((r) => (timer = setTimeout(r, ms)))]);
  clearTimeout(timer);
}
