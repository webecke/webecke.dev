/**
 * Durable Objects for apps: a base class that deletes an object's storage after it goes
 * unused, so objects clean up after themselves (app code can't list a class's objects
 * to clean them up later).
 *
 *   import { WebeckeObject } from '@webecke/sdk/durable';
 *
 *   export class Room extends WebeckeObject<Env> {
 *     static expireAfter = 30; // days without use; the default. 1–365, or 'never'
 *     async fetch(request: Request) { ... }      // ordinary Durable Object code:
 *     async webSocketMessage(ws, message) { ... } // fetch, WebSockets, RPC methods
 *     async onAlarm() { ... }                    // your alarm, set with this.setAlarm()
 *   }
 *
 * "Use" is any call from outside to one of the class's own methods (fetch, an RPC
 * method, webSocketMessage) or one of the app's alarms going off. Calls made while the
 * object starts (its constructor and onStart()) aren't use, so the SDK's own alarm waking
 * the object to check on it can't keep it alive.
 *
 * The SDK owns the object's one alarm: it keeps it at whichever comes first, the app's
 * next alarm or the expiry. Apps schedule theirs with this.setAlarm() and never call
 * ctx.storage.setAlarm(), deleteAlarm() or deleteAll().
 *
 * See "Durable Objects" in docs/platform-spec.md.
 */
import { DurableObject } from 'cloudflare:workers';

/** Days an object may go unused before its storage is deleted, or 'never'. */
export type ExpireAfter = number | 'never';

export const DEFAULT_EXPIRE_AFTER_DAYS = 30;
export const MAX_EXPIRE_AFTER_DAYS = 365;
/** The last-use time is saved only when the saved one is older than this. */
export const LAST_USE_SAVE_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The SDK's own keys in the object's key-value storage (ctx.storage.kv). */
export const STORAGE_KEYS = {
  /** When the object was last used (ms since 1970), saved at most hourly. */
  lastUse: '__webecke:lastUse',
  /** When the app's alarm should go off, or absent. */
  appAlarm: '__webecke:appAlarm',
  /** When the object's one real alarm is set for, or absent. */
  alarm: '__webecke:alarm',
} as const;

/**
 * A class's `expireAfter` as milliseconds, or null for 'never'. Throws on anything but
 * a whole number of days from 1 to 365, 'never', or nothing (the default, 30 days).
 */
export function expireAfterMs(value: unknown, className = 'WebeckeObject'): number | null {
  if (value === undefined) return DEFAULT_EXPIRE_AFTER_DAYS * DAY_MS;
  if (value === 'never') return null;
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_EXPIRE_AFTER_DAYS) return value * DAY_MS;
  const shown = typeof value === 'string' ? `"${value}"` : String(value);
  throw new Error(
    `${className}.expireAfter must be a whole number of days from 1 to ${MAX_EXPIRE_AFTER_DAYS}, or 'never' (got ${shown}). ` +
      `Leave it out for ${DEFAULT_EXPIRE_AFTER_DAYS} days.`,
  );
}

/** Methods the runtime calls that aren't use. */
const NOT_USE = new Set(['constructor', 'webSocketClose', 'webSocketError', 'onStart', 'onAlarm']);
/** Prototypes whose methods already record use. */
const wrapped = new WeakSet<object>();

type ObjectClass = { name: string; prototype: object; expireAfter?: unknown; now?: () => number };

export abstract class WebeckeObject<Env = unknown> extends DurableObject<Env> {
  /**
   * Where the SDK reads the time. Tests replace it on their own class to make objects
   * expire without waiting.
   */
  static now(): number {
    return Date.now();
  }

  readonly #expireMs: number | null;
  readonly #class: ObjectClass;
  #starting = true;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const cls = new.target as unknown as ObjectClass;
    this.#class = cls;
    this.#expireMs = expireAfterMs(cls.expireAfter, cls.name);
    try {
      void ctx.storage.sql.databaseSize;
    } catch {
      throw new Error(`${cls.name} must be a SQLite-backed Durable Object: list it under new_sqlite_classes in the migrations in wrangler.jsonc`);
    }
    WebeckeObject.#recordUse(cls);
    // After the subclass's constructor has run: its fields are set, so onStart() can use them.
    void ctx.blockConcurrencyWhile(async () => {
      await Promise.resolve();
      try {
        await this.onStart();
      } finally {
        this.#starting = false;
      }
    });
  }

  /** Wraps the class's own methods, once per class, so each call from outside counts as use. */
  static #recordUse(cls: ObjectClass): void {
    const protos: object[] = [];
    for (let p: object | null = cls.prototype; p && p !== WebeckeObject.prototype; p = Object.getPrototypeOf(p) as object | null) protos.push(p);
    for (const proto of protos) {
      if (Object.prototype.hasOwnProperty.call(proto, 'alarm')) {
        throw new Error(`${cls.name} must not define alarm(): the SDK owns the alarm to expire the object. Use onAlarm() and this.setAlarm().`);
      }
    }
    for (const proto of protos) {
      if (wrapped.has(proto)) continue;
      wrapped.add(proto);
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (NOT_USE.has(name)) continue;
        const d = Object.getOwnPropertyDescriptor(proto, name)!;
        if (typeof d.value !== 'function') continue;
        const method = d.value as (...args: unknown[]) => unknown;
        Object.defineProperty(proto, name, {
          ...d,
          value: function (this: WebeckeObject<unknown>, ...args: unknown[]) {
            if (this && typeof this === 'object' && #starting in this) this.#used();
            return method.apply(this, args);
          },
        });
      }
    }
  }

  /** Runs once each time the object starts, before any request. Calls made here aren't use. */
  protected onStart(): void | Promise<void> {}

  /** The app's alarm, set with this.setAlarm(). It going off counts as use. */
  protected onAlarm(_info?: AlarmInvocationInfo): void | Promise<void> {}

  /** Sets the app's alarm (replacing any earlier one). onAlarm() runs then. */
  protected setAlarm(when: number | Date): void {
    const at = typeof when === 'number' ? when : when.getTime();
    if (!Number.isFinite(at)) throw new Error('setAlarm needs a time');
    this.#kv.put(STORAGE_KEYS.appAlarm, at);
    if (this.#kv.get(STORAGE_KEYS.lastUse) === undefined) this.#kv.put(STORAGE_KEYS.lastUse, this.#now());
    this.#schedule(false);
  }

  /** Cancels the app's alarm. */
  protected deleteAlarm(): void {
    this.#kv.delete(STORAGE_KEYS.appAlarm);
    this.#schedule(false);
  }

  /** When the app's alarm will go off (ms since 1970), or null. */
  protected getAlarm(): number | null {
    return this.#kv.get<number>(STORAGE_KEYS.appAlarm) ?? null;
  }

  /** The SDK's alarm: runs the app's alarm when it's due, and expires the object when it's unused. */
  async alarm(info?: AlarmInvocationInfo): Promise<void> {
    const now = this.#now();
    this.#kv.delete(STORAGE_KEYS.alarm); // the alarm going off now is used up
    const appAt = this.#kv.get<number>(STORAGE_KEYS.appAlarm);
    if (appAt !== undefined && appAt <= now) {
      this.#used();
      await this.onAlarm(info); // if it throws, the runtime retries the alarm and onAlarm with it
      if (this.#kv.get(STORAGE_KEYS.appAlarm) === appAt) this.#kv.delete(STORAGE_KEYS.appAlarm);
    } else if (this.#expireMs !== null) {
      const last = this.#kv.get<number>(STORAGE_KEYS.lastUse);
      if (last === undefined) {
        // Storage was wiped without the SDK (ctx.storage.deleteAll()): start counting now.
        this.#kv.put(STORAGE_KEYS.lastUse, now);
      } else if (now >= last + this.#expireMs) {
        await this.#expire();
        return;
      }
    }
    this.#schedule(true);
  }

  /** Deletes everything: storage and alarm. Open WebSockets are closed. */
  async #expire(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1001, 'expired');
      } catch {
        // already closing
      }
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  get #kv(): SyncKvStorage {
    return this.ctx.storage.kv;
  }

  #now(): number {
    return this.#class.now ? this.#class.now() : Date.now();
  }

  /** Records a use: saves the time if the saved one is over an hour old, and makes sure an alarm is set. */
  #used(): void {
    if (this.#starting) return;
    const now = this.#now();
    const last = this.#kv.get<number>(STORAGE_KEYS.lastUse);
    if (last === undefined || now - last >= LAST_USE_SAVE_MS) this.#kv.put(STORAGE_KEYS.lastUse, now);
    this.#schedule(false);
  }

  /**
   * Keeps the one real alarm at the app's alarm or the expiry, whichever is first. Away
   * from the alarm handler (`exact` false) an alarm already set earlier is left alone:
   * when it goes off, alarm() checks again and sets the next one. So a busy object
   * doesn't move its alarm on every use.
   */
  #schedule(exact: boolean): void {
    const appAt = this.#kv.get<number>(STORAGE_KEYS.appAlarm);
    const last = this.#kv.get<number>(STORAGE_KEYS.lastUse);
    const expiresAt = this.#expireMs === null || last === undefined ? undefined : last + this.#expireMs;
    const times = [appAt, expiresAt].filter((t): t is number => t !== undefined);
    const want = times.length ? Math.min(...times) : undefined;
    let current = this.#kv.get<number>(STORAGE_KEYS.alarm);
    // A saved alarm time that has passed is stale (its alarm already went off).
    if (current !== undefined && current < this.#now()) current = undefined;
    if (want === undefined) {
      if (current !== undefined) {
        void this.ctx.storage.deleteAlarm();
        this.#kv.delete(STORAGE_KEYS.alarm);
      }
      return;
    }
    if (current === want || (!exact && current !== undefined && current < want)) return;
    void this.ctx.storage.setAlarm(want);
    this.#kv.put(STORAGE_KEYS.alarm, want);
  }
}
