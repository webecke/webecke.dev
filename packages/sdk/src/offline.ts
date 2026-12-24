/**
 * Working with no signal, in the browser:
 *
 *   import { registerOffline, knownUser, whoAmI, slotKey } from '@webecke/sdk/offline';
 *
 * - `registerOffline()`: registers the service worker `webeckeOffline()` builds
 *   (@webecke/sdk/vite), so the app opens with no signal.
 * - `knownUser()`: the last person the gate said was signed in on this browser, kept
 *   while there's no signal. Signing out forgets them. Use it to say whose something
 *   saved on the phone is; never to decide what the server lets someone do.
 * - `whoAmI()`: asks the gate who's signed in now ('offline' if it can't).
 * - `slotKey()`: a storage key for one person's copy of something, so people sharing a
 *   phone each keep their own. See README.md, "Working offline".
 */
import type { Role, WebeckeUser } from './types';

/** A key-value store, such as localStorage. Tests pass their own. */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** localStorage, or null where there's none (private modes, tests). */
export function browserStorage(): KV | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// ---------- who was signed in last ----------

/**
 * What's kept about the last person signed in: enough to show them and to act as them
 * with no signal (`useUser()` gives them then), nothing private: no email.
 */
export interface KnownUser {
  id: string;
  name: string;
  picture: string | null;
  /** Their groups and their role in this app, as the gate last said. */
  groups: string[];
  role: Role;
}

export const KNOWN_USER_KEY = 'webecke:known-user:v1';

const listeners = new Set<(user: KnownUser | null) => void>();

/** The last person the gate said was signed in here, or null. */
export function knownUser(kv: KV | null = browserStorage()): KnownUser | null {
  try {
    const u = JSON.parse(kv?.getItem(KNOWN_USER_KEY) ?? 'null') as Partial<KnownUser> | null;
    if (!u || typeof u.id !== 'string' || !u.id) return null;
    return {
      id: u.id,
      name: typeof u.name === 'string' ? u.name : '',
      picture: typeof u.picture === 'string' ? u.picture : null,
      groups: Array.isArray(u.groups) ? u.groups.filter((g): g is string => typeof g === 'string') : [],
      role: u.role === 'admin' ? 'admin' : 'member',
    };
  } catch {
    return null;
  }
}

/**
 * Remembers who uses this phone: a person, or nobody (forgotten). `useUser()` and
 * `whoAmI()` call it with the person the gate says is signed in, and `logout()` with
 * nobody. When the gate says nobody (a pass that ran out, say), they don't forget: most
 * phones have one person, whose things should stay theirs until they sign out, or
 * someone else signs in.
 */
export function noteSignedIn(user: (Pick<WebeckeUser, 'id' | 'name' | 'picture'> & Partial<Pick<WebeckeUser, 'groups' | 'role'>>) | null, kv: KV | null = browserStorage()): void {
  const before = knownUser(kv);
  const next: KnownUser | null = user ? { id: user.id, name: user.name, picture: user.picture ?? null, groups: [...(user.groups ?? [])], role: user.role === 'admin' ? 'admin' : 'member' } : null;
  if (JSON.stringify(before) === JSON.stringify(next)) return;
  try {
    if (next) kv?.setItem(KNOWN_USER_KEY, JSON.stringify(next));
    else kv?.removeItem(KNOWN_USER_KEY);
  } catch {
    // No storage: nothing is kept for later anyway.
  }
  if (before?.id !== next?.id) for (const listener of [...listeners]) listener(next);
}

/**
 * Calls `listener` when the person signed in here changes (signing in, signing out, or
 * someone else), in this tab or another one. Returns a function that stops it.
 */
export function onKnownUserChange(listener: (user: KnownUser | null) => void): () => void {
  listeners.add(listener);
  let last = knownUser()?.id ?? null;
  const fromOtherTab = (e: Event) => {
    const key = (e as Event & { key?: string | null }).key;
    if (key !== KNOWN_USER_KEY && key !== null && key !== undefined) return;
    const now = knownUser();
    if ((now?.id ?? null) === last) return;
    last = now?.id ?? null;
    listener(now);
  };
  const own = (user: KnownUser | null) => {
    last = user?.id ?? null;
  };
  listeners.add(own);
  // Another tab's change to localStorage. Typed loosely: this also compiles for Workers.
  const target = globalThis as unknown as { addEventListener?: (type: string, fn: (e: Event) => void) => void; removeEventListener?: (type: string, fn: (e: Event) => void) => void };
  target.addEventListener?.('storage', fromOtherTab);
  return () => {
    listeners.delete(listener);
    listeners.delete(own);
    target.removeEventListener?.('storage', fromOtherTab);
  };
}

/** Who's signed in right now: their id, null for nobody, or 'offline' if the gate couldn't be asked. */
export type WhoAmI = { id: string } | null | 'offline';

/** Asks the gate who's signed in, and remembers the answer (see `knownUser()`). */
export async function whoAmI(fetchImpl: (url: string, init: { credentials: 'same-origin'; cache: 'no-store' }) => Promise<Response> = (url, init) => fetch(url, init), kv: KV | null = browserStorage()): Promise<WhoAmI> {
  let user: WebeckeUser | null;
  try {
    const res = await fetchImpl('/_webecke/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) return 'offline';
    user = ((await res.json()) as { user?: WebeckeUser | null }).user ?? null;
  } catch {
    return 'offline';
  }
  if (user) noteSignedIn(user, kv);
  return user ? { id: user.id } : null;
}

// ---------- each person's own copy ----------

/**
 * The storage key for `owner`'s copy of something kept under `base`. Nobody signed in (a
 * guest) uses `base` itself, so what an app kept before it had owners is the guest's.
 */
export const slotKey = (base: string, owner: string | null): string => (owner ? `${base}@${owner}` : base);

/**
 * Hands the guest's copy under `base` to `owner`, who just signed in: `merge` combines
 * the guest's with the owner's own (null if they have none here) and returns what to keep
 * for the owner, or null to keep theirs as it is. The guest's copy is gone afterwards.
 * Returns whether there was one to hand over.
 *
 * `merge` decides what "never go backwards" means for the app: keep the most stars, the
 * best score, the furthest level, and so on.
 */
export function claimGuestSlot(base: string, owner: string, merge: (mine: string | null, guest: string) => string | null, kv: KV | null = browserStorage()): boolean {
  if (!kv) return false;
  try {
    const guest = kv.getItem(slotKey(base, null));
    if (guest === null) return false;
    const mine = kv.getItem(slotKey(base, owner));
    const next = merge(mine, guest);
    if (next !== null) kv.setItem(slotKey(base, owner), next);
    kv.removeItem(slotKey(base, null));
    return true;
  } catch {
    return false;
  }
}

// ---------- the service worker ----------

export interface RegisterOptions {
  /** Where the worker is: the default is the one webeckeOffline() writes. */
  url?: string;
}

/**
 * Registers the app's service worker once the page has loaded, and checks for a new one
 * whenever the app comes back to the front (a home-screen app can stay open for days).
 * Does nothing where there are no service workers. Call it only in a build:
 *
 *   if (import.meta.env.PROD) registerOffline();
 */
export function registerOffline(options: RegisterOptions = {}): void {
  // Typed loosely so this file also compiles for Workers (whose tests use knownUser()).
  interface Registration {
    update(): Promise<unknown>;
  }
  interface Page {
    navigator?: { serviceWorker?: { register(url: string, options: { scope: string; updateViaCache: 'none' }): Promise<Registration> } };
    document: { readyState: string; visibilityState: string; addEventListener(type: string, fn: () => void): void };
    addEventListener(type: string, fn: () => void, options?: { once: boolean }): void;
  }
  const page = globalThis as unknown as Page;
  const sw = page.navigator?.serviceWorker;
  if (!sw) return;
  const register = () => {
    sw.register(options.url ?? '/sw.js', { scope: '/', updateViaCache: 'none' }).then(
      (registration) => {
        page.document.addEventListener('visibilitychange', () => {
          if (page.document.visibilityState === 'visible') registration.update().catch(() => {});
        });
      },
      () => {
        // No signal, or signed out of a group-only app: it tries again on the next visit.
      },
    );
  };
  if (page.document.readyState === 'complete') register();
  else page.addEventListener('load', register, { once: true });
}
