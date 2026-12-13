/** Durable Objects for the SDK's tests: one class per expiry, and ones the SDK refuses. */
import { RpcTarget } from 'cloudflare:workers';
import { WebeckeObject } from '../../src/durable';

declare global {
  /** The fake time the test objects read (ms since 1970). */
  var __now: number | undefined;
  /** Configurable's expireAfter. */
  var __expireAfter: unknown;
}

export interface Env {
  THING: DurableObjectNamespace<Thing>;
  ONE_DAY: DurableObjectNamespace<OneDay>;
  YEAR: DurableObjectNamespace<Year>;
  FOREVER: DurableObjectNamespace<Forever>;
  CONFIGURABLE: DurableObjectNamespace<Configurable>;
  BOOTING: DurableObjectNamespace<Booting>;
  OWN_ALARM: DurableObjectNamespace;
  KV_BACKED: DurableObjectNamespace<KvBacked>;
  GETTER: DurableObjectNamespace<Getter>;
  TARGET: DurableObjectNamespace<Target>;
  SLOW_START: DurableObjectNamespace<SlowStart>;
  REMEMBERS: DurableObjectNamespace<Remembers>;
  SAYS_BYE: DurableObjectNamespace<SaysBye>;
  COUNTS_LEAVERS: DurableObjectNamespace<CountsLeavers>;
  ALARM_FIELD: DurableObjectNamespace<AlarmField>;
  RESETS: DurableObjectNamespace<Resets>;
  HOT: DurableObjectNamespace<Hot>;
  FIELD_HANDLERS: DurableObjectNamespace<FieldHandlers>;
}

class Base extends WebeckeObject<Env> {
  static override now(): number {
    return globalThis.__now ?? Date.now();
  }

  async put(key: string, value: unknown): Promise<void> {
    this.ctx.storage.kv.put(key, value);
  }

  async get(key: string): Promise<unknown> {
    return this.ctx.storage.kv.get(key);
  }

  async schedule(at: number): Promise<void> {
    this.setAlarm(at);
  }

  async unschedule(): Promise<void> {
    this.deleteAlarm();
  }

  async alarmAt(): Promise<number | null> {
    return this.getAlarm();
  }

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade') === 'websocket') {
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('ok');
  }

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    ws.send(`echo:${String(message)}`);
  }

  protected override async onAlarm(): Promise<void> {
    const kv = this.ctx.storage.kv;
    kv.put('alarms', (kv.get<number>('alarms') ?? 0) + 1);
    if (kv.get('failAlways')) throw new Error('onAlarm failed again');
    if (kv.get('failNext')) {
      kv.delete('failNext');
      throw new Error('onAlarm failed');
    }
  }
}

export class Thing extends Base {}
export class OneDay extends Base {
  static expireAfter = 1;
}
export class Year extends Base {
  static expireAfter = 365;
}
export class Forever extends Base {
  static expireAfter = 'never';
}
export class Configurable extends Base {
  static get expireAfter(): unknown {
    return globalThis.__expireAfter;
  }
}
/** Calls its own methods while it starts; those calls mustn't count as use. */
export class Booting extends Base {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void this.get('in-constructor');
  }

  protected override async onStart(): Promise<void> {
    await this.get('in-onStart');
    await this.put('started', true);
  }
}
/** Refused: the SDK owns the alarm. */
export class OwnAlarm extends WebeckeObject<Env> {
  override async alarm(): Promise<void> {}
  override async fetch(): Promise<Response> {
    return new Response('ok');
  }
}
/** Refused: key-value-backed (new_classes), not SQLite. */
export class KvBacked extends Base {}

// Ordinary Durable Object code the SDK once missed (from the review of the first version).

/** Read over RPC through a getter. onStart() stores something the first time. */
export class Getter extends Base {
  protected override onStart(): void {
    if (this.ctx.storage.kv.get('seeded') === undefined) this.ctx.storage.kv.put('seeded', true);
  }
  get count(): number {
    return this.ctx.storage.kv.get<number>('count') ?? 0;
  }
}

class Session extends RpcTarget {
  constructor(
    private kv: SyncKvStorage,
    private used: () => void,
  ) {
    super();
  }
  say(text: string): void {
    this.used();
    this.kv.put('said', text);
  }
}
/** Returns an RpcTarget, whose methods call markUsed(). */
export class Target extends Base {
  async join(): Promise<Session> {
    return new Session(this.ctx.storage.kv, () => this.markUsed());
  }
}

/** Loads in blockConcurrencyWhile() in its constructor, as Cloudflare's docs show. */
export class SlowStart extends Base {
  loaded: unknown;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      this.loaded = await this.get('a');
    });
  }
}

/** Keeps a counter in memory, loaded in onStart() and written back on each bump. */
export class Remembers extends Base {
  counter = 0;
  protected override onStart(): void {
    this.counter = this.ctx.storage.kv.get<number>('counter') ?? 0;
  }
  async bump(): Promise<number> {
    this.counter++;
    this.ctx.storage.kv.put('counter', this.counter);
    return this.counter;
  }
}

/** Tells the others when someone leaves, through its own method. */
export class SaysBye extends Base {
  broadcast(text: string): void {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(text);
      } catch {
        // closing
      }
    }
  }
  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    this.broadcast('someone left');
    ws.close(code);
  }
}

/** Counts who left, straight into storage. */
export class CountsLeavers extends Base {
  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const kv = this.ctx.storage.kv;
    kv.put('left', (kv.get<number>('left') ?? 0) + 1);
    ws.close(code);
  }
}

/** Refused: alarm as a class field, not a method. */
export class AlarmField extends Base {
  alarm = async (): Promise<void> => {};
}

/** Starts over with deleteAll(), and sets alarms the wrong way. */
export class Resets extends Base {
  async newGame(): Promise<void> {
    await this.ctx.storage.deleteAll();
    this.ctx.storage.kv.put('board', 'fresh');
  }
  async setOwnAlarm(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + 1000);
  }
  async deleteOwnAlarm(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
  }
}

/** Calls a small method of its own many times. */
export class Hot extends Base {
  cell(i: number): number {
    return i & 7;
  }
  /** ms for `times` calls from inside another method. */
  async nested(times: number): Promise<number> {
    const start = performance.now();
    let sum = 0;
    for (let i = 0; i < times; i++) sum += this.cell(i);
    return sum >= 0 ? performance.now() - start : -1;
  }
  /** ms for `times` calls after an await, where each is outermost. */
  async outermost(times: number): Promise<number> {
    await Promise.resolve();
    const start = performance.now();
    let sum = 0;
    for (let i = 0; i < times; i++) sum += this.cell(i);
    return sum >= 0 ? performance.now() - start : -1;
  }
}

/** fetch and webSocketMessage as class fields. */
export class FieldHandlers extends WebeckeObject<Env> {
  static override now(): number {
    return globalThis.__now ?? Date.now();
  }
  fetch = async (request: Request): Promise<Response> => {
    if (request.headers.get('upgrade') === 'websocket') {
      const [client, server] = Object.values(new WebSocketPair());
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('field');
  };
  webSocketMessage = async (ws: WebSocket, message: string | ArrayBuffer): Promise<void> => {
    ws.send(`echo:${String(message)}`);
  };
}

export default {
  fetch: () => new Response('test worker'),
} satisfies ExportedHandler<Env>;
