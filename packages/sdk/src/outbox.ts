/**
 * The outbox: things saved on the phone, waiting to be sent to the app's API. A score,
 * a finished game, a solved puzzle: saved here first, online or not, then sent when the
 * person who made it is signed in and there's a signal.
 *
 *   import { createOutbox } from '@webecke/sdk/outbox';
 *
 *   const runs = createOutbox<Run>('runs', { isBody: isRun });
 *   runs.add(run.id, run);   // stamped with whoever is signed in (or the guest)
 *   await runs.send((run, { claimed }) => api('/api/runs', { method: 'POST', body: JSON.stringify({ ...run, claimed }) }));
 *
 * Whose is whose:
 * - Each entry is stamped with `knownUser()` (@webecke/sdk/offline): the person signed
 *   in when it was saved, kept while there's no signal. It's only ever sent while that
 *   same person is signed in, so a phone that changes hands never files one person's
 *   things under someone else. Other people's entries wait on the phone, unseen.
 * - Saved with nobody signed in, an entry is the guest's. The next person to sign in on
 *   this browser claims it: it's theirs from then on, and goes with `claimed: true` so
 *   the API can make sure it doesn't set them back (a worse score than they had, say).
 * - The stamp only decides what this phone sends, and when. The API never trusts it:
 *   it saves under whoever the gate signed in.
 *
 * Sending stops at the first sign of no signal, a sign-in that ended, or a server
 * problem, so what's left keeps its order. One the API turns down for good (another 4xx)
 * is dropped. Send the same entry twice and the API should keep it once: give it an id.
 */
import { browserStorage, knownUser, whoAmI as askGate, type KV, type WhoAmI } from './offline';

export interface OutboxEntry<T> {
  /** The app's own id for it. Adding the same id again for the same person replaces it. */
  id: string;
  /** Whose it is: a user id, or null for the guest's. */
  owner: string | null;
  /** When it was saved (ms). Entries go in this order. */
  at: number;
  /** Set when a guest's entry was claimed by the person who signed in next. */
  claimed?: true;
  body: T;
  /** Changes on every add, so an entry replaced while it was being sent isn't dropped. */
  rev: string;
}

export type SendResult =
  /** Nothing waiting for whoever is signed in (or nobody is, and nothing to claim). */
  | { state: 'idle' }
  | { state: 'offline' }
  /** The gate says nobody's signed in, or the API said 401. */
  | { state: 'signed-out' }
  /** The server had trouble (408, 429, 5xx): try again later. */
  | { state: 'retry' }
  | { state: 'done'; userId: string; sent: number; refused: number };

export interface SendInfo {
  id: string;
  /** A guest's entry, claimed by the person signed in now. */
  claimed: boolean;
}

export interface SendOptions<T> {
  /** Who's signed in. The default asks the gate (and keeps `knownUser()` up to date). */
  who?: () => Promise<WhoAmI>;
  /** Send only these (say, one round's), leaving the rest for later. */
  only?: (entry: OutboxEntry<T>) => boolean;
  /** Told about each entry the API turned down for good, before it's dropped. */
  onRefused?: (entry: OutboxEntry<T>, error: unknown) => void;
}

export interface Outbox<T> {
  /**
   * Saves `body` to send, for whoever is signed in (`knownUser()`), or the guest. One
   * already waiting with the same id for the same person is replaced, or, with
   * `combine`, combined with it (to keep only the better of two, say).
   */
  add(id: string, body: T, options?: { owner?: string | null; at?: number; combine?: (waiting: T, next: T) => T }): void;
  /** Everything waiting on this browser, everyone's, oldest first. */
  entries(): OutboxEntry<T>[];
  /** What would go for `userId`: theirs, and the guest's they'd claim. Null: the guest's. */
  waitingFor(userId: string | null): OutboxEntry<T>[];
  /** Drops an entry without sending it. */
  remove(id: string, owner: string | null): void;
  /**
   * Sends what the signed-in person has waiting, oldest first, claiming the guest's
   * first. `deliver` throws to say it didn't go: an error with a `status` of 401 means
   * signed out, 408, 429 or 5xx means try later, any other 4xx means turned down for
   * good (dropped), and anything else (no status, or 0) means no signal.
   */
  send(deliver: (body: T, info: SendInfo) => Promise<unknown>, options?: SendOptions<T>): Promise<SendResult>;
}

export interface OutboxOptions<T> {
  /** Where it's kept: localStorage by default. */
  storage?: KV | null;
  /** Checks a body read back; entries that fail are dropped. */
  isBody?: (value: unknown) => value is T;
  /** The most entries kept, everyone's together; the oldest beyond it are dropped. Default 500. */
  max?: number;
  /** For tests: the clock. */
  now?: () => number;
}

export const outboxKey = (name: string) => `webecke:outbox:v1:${name}`;

const newRev = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

type Status = 'offline' | 'signed-out' | 'retry' | 'refused';

/** What a failed delivery means, from the error's `status`. */
export function failureOf(error: unknown): Status {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status !== 'number' || status === 0) return 'offline';
  if (status === 401) return 'signed-out';
  if (status === 408 || status === 429 || status >= 500) return 'retry';
  if (status >= 400) return 'refused';
  return 'offline';
}

/** Runs `fn` with no other tab sending the same outbox at the same time, where browsers can say. */
async function alone<R>(name: string, fn: () => Promise<R>): Promise<R> {
  // Typed loosely, so this compiles with Worker types too (no `navigator.locks` there).
  const nav = (globalThis as { navigator?: { locks?: { request(name: string, cb: () => Promise<R>): Promise<R> } } }).navigator;
  const locks = nav?.locks;
  return locks ? locks.request(`webecke-outbox:${name}`, fn) : fn();
}

export function createOutbox<T>(name: string, options: OutboxOptions<T> = {}): Outbox<T> {
  if (!/^[a-z0-9][a-z0-9:._-]*$/i.test(name)) throw new Error(`createOutbox: "${name}" isn't a good name (letters, digits and : . _ -)`);
  const key = outboxKey(name);
  const max = options.max ?? 500;
  const now = options.now ?? Date.now;
  const kv = () => (options.storage === undefined ? browserStorage() : options.storage);

  const isEntry = (v: unknown): v is OutboxEntry<T> => {
    const e = v as Partial<OutboxEntry<T>> | null;
    return (
      !!e &&
      typeof e.id === 'string' &&
      !!e.id &&
      (e.owner === null || (typeof e.owner === 'string' && !!e.owner)) &&
      typeof e.at === 'number' &&
      typeof e.rev === 'string' &&
      'body' in e &&
      (!options.isBody || options.isBody(e.body))
    );
  };

  const read = (): OutboxEntry<T>[] => {
    try {
      const parsed = JSON.parse(kv()?.getItem(key) ?? '[]') as unknown;
      return Array.isArray(parsed) ? parsed.filter(isEntry).sort((a, b) => a.at - b.at) : [];
    } catch {
      return [];
    }
  };

  const write = (entries: OutboxEntry<T>[]) => {
    const store = kv();
    if (!store) return;
    const kept = entries.slice(-max);
    try {
      if (kept.length) store.setItem(key, JSON.stringify(kept));
      else store.removeItem(key);
    } catch {
      // Full: what's already kept stays; this one isn't.
    }
  };

  const same = (e: OutboxEntry<T>, id: string, owner: string | null) => e.id === id && e.owner === owner;

  const outbox: Outbox<T> = {
    add(id, body, opts = {}) {
      const owner = opts.owner !== undefined ? opts.owner : (knownUser(kv())?.id ?? null);
      const all = read();
      const waiting = all.find((e) => same(e, id, owner));
      const entry: OutboxEntry<T> = {
        id,
        owner,
        at: waiting?.at ?? opts.at ?? now(),
        ...(waiting?.claimed && { claimed: true as const }),
        body: waiting && opts.combine ? opts.combine(waiting.body, body) : body,
        rev: newRev(),
      };
      write([...all.filter((e) => !same(e, id, owner)), entry].sort((a, b) => a.at - b.at));
    },

    entries: read,

    waitingFor(userId) {
      return read().filter((e) => e.owner === null || (userId !== null && e.owner === userId));
    },

    remove(id, owner) {
      write(read().filter((e) => !same(e, id, owner)));
    },

    async send(deliver, opts = {}) {
      return alone(name, async () => {
        if (!read().length) return { state: 'idle' } as const;
        const who = await (opts.who ?? (() => askGate(undefined, kv())))();
        if (who === 'offline') return { state: 'offline' } as const;
        if (!who) return { state: 'signed-out' } as const;

        // The guest's entries are this person's now: they signed in next.
        const all = read();
        if (all.some((e) => e.owner === null)) {
          const theirs = new Set(all.filter((e) => e.owner === who.id).map((e) => e.id));
          const claimed: OutboxEntry<T>[] = [];
          for (const e of all) {
            if (e.owner !== null) claimed.push(e);
            // One of theirs with the same id is newer than the guest's, or as new: it wins.
            else if (!theirs.has(e.id)) claimed.push({ ...e, owner: who.id, claimed: true });
          }
          write(claimed);
        }

        let sent = 0;
        let refused = 0;
        const mine = read().filter((e) => e.owner === who.id && (!opts.only || opts.only(e)));
        if (!mine.length) return { state: 'idle' } as const;
        for (const entry of mine) {
          try {
            await deliver(entry.body, { id: entry.id, claimed: entry.claimed === true });
          } catch (error) {
            const failure = failureOf(error);
            if (failure !== 'refused') return { state: failure } as const;
            opts.onRefused?.(entry, error);
            refused++;
            dropIfUnchanged(entry);
            continue;
          }
          sent++;
          dropIfUnchanged(entry);
        }
        return { state: 'done', userId: who.id, sent, refused } as const;
      });
    },
  };

  /** Drops a sent entry, unless it was replaced while it was on its way. */
  function dropIfUnchanged(entry: OutboxEntry<T>) {
    write(read().filter((e) => !(same(e, entry.id, entry.owner) && e.rev === entry.rev)));
  }

  return outbox;
}
