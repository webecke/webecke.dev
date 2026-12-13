/** Durable Objects for the SDK's tests: one class per expiry, and ones the SDK refuses. */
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

export default {
  fetch: () => new Response('test worker'),
} satisfies ExportedHandler<Env>;
