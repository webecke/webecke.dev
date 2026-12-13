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
 * "Use" is a request from outside: fetch, an RPC method or getter, a WebSocket message,
 * or one of the app's alarms going off. The SDK sees these by wrapping the class's own
 * methods and getters; only the outermost call counts, so the object calling itself
 * costs next to nothing. These aren't use: the object starting (its constructor,
 * onStart() and any blockConcurrencyWhile()), WebSockets closing, and the SDK's own
 * alarm waking the object to check on it, so an unused object can't keep itself alive.
 * Calls on an RpcTarget or function an RPC method returns aren't seen: those call
 * this.markUsed().
 *
 * The SDK owns the object's one alarm: it keeps it at whichever comes first, the app's
 * next alarm or the expiry. Apps schedule theirs with this.setAlarm();
 * ctx.storage.setAlarm() and deleteAlarm() throw. ctx.storage.deleteAll() works and
 * counts as use, so the expiry stays set for whatever is written next.
 *
 * Whatever happens, an object holding anything has an alarm set: the SDK checks when
 * the object starts, after blockConcurrencyWhile() and after WebSockets close, and an
 * onAlarm() that keeps failing is given up on rather than losing the alarm.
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
/** How many times onAlarm() runs for one alarm before the SDK gives up on it. */
export const ALARM_TRIES = 6;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The SDK's own keys in the object's key-value storage (ctx.storage.kv). */
export const STORAGE_KEYS = {
  /** When the object was last used (ms since 1970), saved at most hourly. */
  lastUse: '__webecke:lastUse',
  /** When the app's alarm should go off, or absent. */
  appAlarm: '__webecke:appAlarm',
  /** How many times onAlarm() has failed for the app's current alarm, or absent. */
  alarmFailures: '__webecke:alarmFailures',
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

/** Methods that are never use. */
const NOT_USE = new Set(['constructor', 'onStart', 'onAlarm']);
/** Handlers the runtime calls when a WebSocket goes away: not use. */
const CLOSING = new Set(['webSocketClose', 'webSocketError']);
/** Prototypes whose methods already record use. */
const wrapped = new WeakSet<object>();

type ObjectClass = { name: string; prototype: object; expireAfter?: unknown; now?: () => number };
type Fn = (...args: unknown[]) => unknown;
/** The storage and state methods the SDK keeps for itself. */
type Own = {
  setAlarm: (at: number) => Promise<void>;
  deleteAlarm: () => Promise<void>;
  getAlarm: () => Promise<number | null>;
  deleteAll: (options?: DurableObjectPutOptions) => Promise<void>;
  blockConcurrencyWhile: <T>(callback: () => Promise<T>) => Promise<T>;
};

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
  readonly #own: Own;
  /** Startup and blockConcurrencyWhile() still running: no request can arrive, so calls aren't use. */
  #blocking = 1;
  /** How deep the current call is in the class's own methods: only the outermost counts. */
  #depth = 0;
  /** Inside webSocketClose() or webSocketError(). */
  #closing = 0;
  /** The storage was deleted; this instance's memory is out of date. */
  #expired = false;
  // The SDK is the only writer of these, so it keeps them in memory too.
  #lastUse: number | undefined;
  #appAt: number | undefined;
  /** When the one real alarm is set for, or null. Read from storage when the object starts. */
  #alarmAt: number | null = null;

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

    const storage = ctx.storage;
    this.#own = {
      setAlarm: storage.setAlarm.bind(storage),
      deleteAlarm: storage.deleteAlarm.bind(storage),
      getAlarm: storage.getAlarm.bind(storage),
      deleteAll: storage.deleteAll.bind(storage),
      blockConcurrencyWhile: ctx.blockConcurrencyWhile.bind(ctx),
    };
    const refuse = (what: string, instead: string) => () => {
      throw new Error(`${cls.name}: ${what} isn't allowed: the SDK owns the alarm to expire the object. Use ${instead}.`);
    };
    storage.setAlarm = refuse('ctx.storage.setAlarm()', 'this.setAlarm()');
    storage.deleteAlarm = refuse('ctx.storage.deleteAlarm()', 'this.deleteAlarm()');
    storage.deleteAll = (options?: DurableObjectPutOptions) => this.#deleteAll(options);
    ctx.blockConcurrencyWhile = <T>(callback: () => Promise<T>) => this.#block(callback);

    this.#lastUse = this.#kv.get<number>(STORAGE_KEYS.lastUse);
    this.#appAt = this.#kv.get<number>(STORAGE_KEYS.appAlarm);

    // Runs once the subclass's constructor is done: its fields are set, so onStart() can use them.
    void this.#own.blockConcurrencyWhile(async () => {
      try {
        await Promise.resolve();
        this.#checkFields();
        this.#alarmAt = await this.#own.getAlarm();
        await this.onStart();
      } finally {
        this.#blocking--;
      }
      this.#settle();
    });
  }

  /** Wraps the class's own methods and getters, once per class, so each call from outside counts as use. */
  static #recordUse(cls: ObjectClass): void {
    const protos: object[] = [];
    for (let p: object | null = cls.prototype; p && p !== WebeckeObject.prototype; p = Object.getPrototypeOf(p) as object | null) protos.push(p);
    for (const proto of protos) {
      if (Object.prototype.hasOwnProperty.call(proto, 'alarm')) throw WebeckeObject.#ownAlarm(cls);
    }
    for (const proto of protos) {
      if (wrapped.has(proto)) continue;
      wrapped.add(proto);
      for (const name of Object.getOwnPropertyNames(proto)) {
        if (NOT_USE.has(name)) continue;
        const d = Object.getOwnPropertyDescriptor(proto, name)!;
        if (typeof d.value === 'function') {
          const wrap = CLOSING.has(name) ? WebeckeObject.#closingHandler : WebeckeObject.#entry;
          Object.defineProperty(proto, name, { ...d, value: wrap(d.value as Fn) });
        } else if (typeof d.get === 'function') {
          Object.defineProperty(proto, name, { ...d, get: WebeckeObject.#entry(d.get as Fn) });
        }
      }
    }
  }

  static #ownAlarm(cls: ObjectClass): Error {
    return new Error(`${cls.name} must not define alarm(): the SDK owns the alarm to expire the object. Use onAlarm() and this.setAlarm().`);
  }

  /** A method or getter whose outermost call counts as use. */
  static #entry(method: Fn): Fn {
    return function (this: unknown, ...args: unknown[]) {
      if (!(this instanceof Object && #depth in this)) return method.apply(this, args);
      const self = this as WebeckeObject<unknown>;
      if (self.#depth === 0) self.#enter();
      self.#depth++;
      try {
        return method.apply(this, args);
      } finally {
        self.#depth--;
      }
    };
  }

  /** webSocketClose / webSocketError: not use, and anything they write still gets an expiry. */
  static #closingHandler(method: Fn): Fn {
    return function (this: unknown, ...args: unknown[]) {
      if (!(this instanceof Object && #depth in this)) return method.apply(this, args);
      const self = this as WebeckeObject<unknown>;
      // Sockets the expiry closed: the storage is gone, so there's nothing for the app to tidy.
      if (self.#expired) return undefined;
      self.#closing++;
      let result: unknown;
      try {
        result = method.apply(this, args);
      } catch (error) {
        self.#closing--;
        self.#settle();
        throw error;
      }
      self.#closing--;
      if (result instanceof Promise) return result.finally(() => self.#settle());
      self.#settle();
      return result;
    };
  }

  /** fetch, webSocketMessage and friends written as class fields (`fetch = async () => …`) aren't on the prototype. */
  #checkFields(): void {
    const own = (name: string) => Object.prototype.hasOwnProperty.call(this, name) && typeof (this as Record<string, unknown>)[name] === 'function';
    if (own('alarm')) throw WebeckeObject.#ownAlarm(this.#class);
    const fields = this as unknown as Record<string, Fn>;
    for (const name of ['fetch', 'webSocketMessage']) if (own(name)) fields[name] = WebeckeObject.#entry(fields[name]!).bind(this);
    for (const name of CLOSING) if (own(name)) fields[name] = WebeckeObject.#closingHandler(fields[name]!).bind(this);
  }

  /** Runs once each time the object starts, before any request. Calls made here aren't use. */
  protected onStart(): void | Promise<void> {}

  /**
   * The app's alarm, set with this.setAlarm(). It going off counts as use. If it throws,
   * it runs again (after 2, 4, 8, 16 and 32 seconds); after 6 failures that alarm is
   * dropped and the error logged.
   */
  protected onAlarm(_info?: AlarmInvocationInfo): void | Promise<void> {}

  /** Sets the app's alarm (replacing any earlier one). onAlarm() runs then. */
  protected setAlarm(when: number | Date): void {
    const at = typeof when === 'number' ? when : when.getTime();
    if (!Number.isFinite(at)) throw new Error('setAlarm needs a time');
    this.#setAppAt(at);
    this.#kv.delete(STORAGE_KEYS.alarmFailures);
    if (this.#expireMs !== null && this.#lastUse === undefined) this.#saveLastUse(this.#now());
    this.#arm(false);
  }

  /** Cancels the app's alarm. */
  protected deleteAlarm(): void {
    this.#setAppAt(undefined);
    this.#kv.delete(STORAGE_KEYS.alarmFailures);
    this.#arm(false);
  }

  /** When the app's alarm will go off (ms since 1970), or null. */
  protected getAlarm(): number | null {
    return this.#appAt ?? null;
  }

  /**
   * Counts as use. For calls the SDK can't see: methods of an RpcTarget (or a function)
   * that one of the object's RPC methods returned. Call it at the start of each.
   */
  markUsed(): void {
    this.#enter();
  }

  /** The SDK's alarm: runs the app's alarm when it's due, and expires the object when it's unused. */
  async alarm(info?: AlarmInvocationInfo): Promise<void> {
    if (this.#expired) return;
    this.#alarmAt = null; // the alarm going off now is used up
    const now = this.#now();
    const appAt = this.#appAt;
    if (appAt !== undefined && appAt <= now) {
      // Taken off first, so requests while onAlarm() runs don't set it again.
      this.#setAppAt(undefined);
      this.#used();
      try {
        await this.onAlarm(info);
        this.#kv.delete(STORAGE_KEYS.alarmFailures);
      } catch (error) {
        this.#alarmFailed(appAt, now, error);
      }
    } else if (this.#expireMs !== null) {
      if (this.#lastUse === undefined) {
        // Nothing saved a last use, yet something is stored: start counting now.
        if (this.#hasData()) this.#saveLastUse(now);
      } else if (now >= this.#lastUse + this.#expireMs) {
        await this.#expire();
        return;
      }
    }
    this.#arm(true);
  }

  /** onAlarm() threw: try again with a growing wait, up to ALARM_TRIES runs, unless the app has set a new alarm. */
  #alarmFailed(appAt: number, now: number, error: unknown): void {
    const failures = (this.#kv.get<number>(STORAGE_KEYS.alarmFailures) ?? 0) + 1;
    const name = this.#class.name;
    if (this.#appAt !== undefined) {
      this.#kv.delete(STORAGE_KEYS.alarmFailures);
      console.error(`${name}.onAlarm() failed; it set a new alarm, so that one stands`, error);
    } else if (failures < ALARM_TRIES) {
      this.#kv.put(STORAGE_KEYS.alarmFailures, failures);
      this.#setAppAt(now + 1000 * 2 ** failures);
      console.error(`${name}.onAlarm() failed (try ${failures} of ${ALARM_TRIES}); trying again`, error);
    } else {
      this.#kv.delete(STORAGE_KEYS.alarmFailures);
      console.error(`${name}.onAlarm() failed ${ALARM_TRIES} times; giving up on the alarm set for ${new Date(appAt).toISOString()}`, error);
    }
  }

  /** Deletes everything: storage and alarm. Open WebSockets are closed. */
  async #expire(): Promise<void> {
    this.#expired = true;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1001, 'expired');
      } catch {
        // already closing
      }
    }
    await this.#own.deleteAlarm();
    await this.#own.deleteAll();
    this.#lastUse = undefined;
    this.#appAt = undefined;
    this.#alarmAt = null;
  }

  /** ctx.storage.deleteAll(): deletes everything, then counts as use so what's written next expires too. */
  async #deleteAll(options?: DurableObjectPutOptions): Promise<void> {
    await this.#own.deleteAll(options);
    await this.#own.deleteAlarm();
    this.#lastUse = undefined;
    this.#appAt = undefined;
    this.#alarmAt = null;
    if (this.#expireMs !== null) this.#saveLastUse(this.#now());
    this.#arm(true);
  }

  /** ctx.blockConcurrencyWhile(): no request can arrive while it runs, so calls in it aren't use. */
  async #block<T>(callback: () => Promise<T>): Promise<T> {
    this.#blocking++;
    return this.#own.blockConcurrencyWhile(async () => {
      try {
        return await callback();
      } finally {
        this.#blocking--;
        this.#settle();
      }
    });
  }

  get #kv(): SyncKvStorage {
    return this.ctx.storage.kv;
  }

  #now(): number {
    return this.#class.now ? this.#class.now() : Date.now();
  }

  #setAppAt(at: number | undefined): void {
    this.#appAt = at;
    if (at === undefined) this.#kv.delete(STORAGE_KEYS.appAlarm);
    else this.#kv.put(STORAGE_KEYS.appAlarm, at);
  }

  #saveLastUse(now: number): void {
    this.#lastUse = now;
    this.#kv.put(STORAGE_KEYS.lastUse, now);
  }

  /** Is anything stored: a key, or a SQL table? (Tables named sqlite_… and _cf_… are SQLite's and Cloudflare's own.) */
  #hasData(): boolean {
    for (const _ of this.#kv.list({ limit: 1 })) return true;
    const tables = this.ctx.storage.sql.exec(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' LIMIT 1",
    );
    return tables.toArray().length > 0;
  }

  /** A call from outside: the instance must be current, and it counts as use. */
  #enter(): void {
    // The storage was deleted under this instance: reset it, so nothing in memory is written back.
    if (this.#expired) this.ctx.abort('This object went unused and its storage was deleted. Try again.');
    this.#used();
  }

  /** Records a use: saves the time if the saved one is over an hour old, and makes sure an alarm is set. */
  #used(): void {
    if (this.#blocking > 0 || this.#closing > 0) return;
    if (this.#expireMs !== null) {
      const now = this.#now();
      if (this.#lastUse === undefined || now - this.#lastUse >= LAST_USE_SAVE_MS) this.#saveLastUse(now);
    }
    this.#arm(false);
  }

  /** After work that isn't use: anything stored without a last use starts counting now, and an alarm is set. */
  #settle(): void {
    if (this.#expired || this.#blocking > 0) return;
    if (this.#expireMs !== null && this.#lastUse === undefined && this.#hasData()) this.#saveLastUse(this.#now());
    this.#arm(false);
  }

  /**
   * Keeps the one real alarm at the app's alarm or the expiry, whichever is first. Away
   * from the alarm handler (`exact` false) an alarm already set earlier is left alone:
   * when it goes off, alarm() checks again and sets the next one. So a busy object
   * doesn't move its alarm on every use.
   */
  #arm(exact: boolean): void {
    const expiresAt = this.#expireMs === null || this.#lastUse === undefined ? undefined : this.#lastUse + this.#expireMs;
    const want = this.#appAt === undefined ? expiresAt : expiresAt === undefined ? this.#appAt : Math.min(this.#appAt, expiresAt);
    // An alarm time that has passed has gone off already, or is about to.
    const current = this.#alarmAt !== null && this.#alarmAt >= this.#now() ? this.#alarmAt : null;
    if (want === undefined) {
      if (this.#alarmAt !== null) {
        void this.#own.deleteAlarm();
        this.#alarmAt = null;
      }
      return;
    }
    if (current === want || (!exact && current !== null && current < want)) return;
    void this.#own.setAlarm(want);
    this.#alarmAt = want;
  }
}
