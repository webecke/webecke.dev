/**
 * One Undertow game: a Durable Object per game, named by its join code. It holds the game
 * (in its own storage, under "room", and in memory while awake) and every page connected
 * to it over a WebSocket, players and watchers alike. UndertowHost (host.ts) does the
 * work; this plugs in Cloudflare's storage, sockets, timers and alarm.
 *
 * Only this app's Worker reaches it (worker/undertow/api.ts), which checks who's signed
 * in and passes that along in PLAYER_HEADER. Sockets use the hibernation API, and the
 * game's clock only runs while a game is on, so a quiet game costs nothing; "ping" is
 * answered without waking it. A game nobody opens for 30 days deletes itself.
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { UndertowHost, type Socket } from './host';
import type { RoomData, Seat } from '../../shared/undertow/room';

/** The signed-in person, as JSON ({ id, name, picture }), from the Worker. Absent for someone not signed in. */
export const PLAYER_HEADER = 'x-undertow-player';
const ROOM_KEY = 'room';

/** The person in PLAYER_HEADER, or null. */
export function readSeat(header: string | null): Seat | null {
  if (!header) return null;
  try {
    const v = JSON.parse(header) as Partial<Seat>;
    if (typeof v.id !== 'string' || typeof v.name !== 'string') return null;
    return { id: v.id, name: v.name, picture: typeof v.picture === 'string' ? v.picture : null };
  } catch {
    return null;
  }
}

/** A number from 0 up to 1, from the platform's secure randomness: roles must be dealt fairly. */
function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

export class UndertowGame extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #host: UndertowHost;
  /** One Socket per WebSocket, so UndertowHost can tell them apart. */
  readonly #sockets = new WeakMap<WebSocket, Socket>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#host = new UndertowHost({
      load: () => ctx.storage.kv.get<RoomData>(ROOM_KEY) ?? null,
      save: (data) => ctx.storage.kv.put(ROOM_KEY, data),
      sockets: () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => this.#socket(ws)),
      db: env.DB,
      alarmAt: (when) => void (when === null ? this.deleteAlarm() : this.setAlarm(when)),
      now: () => Date.now(),
      rand: secureRandom,
      every: (ms, fn) => {
        const t = setInterval(fn, ms);
        return () => clearInterval(t);
      },
    });
  }

  #socket(ws: WebSocket): Socket {
    let s = this.#sockets.get(ws);
    if (!s) {
      const { user } = (ws.deserializeAttachment() ?? { user: null }) as { user: Seat | null };
      s = { user, send: (m) => ws.send(m) };
      this.#sockets.set(ws, s);
    }
    return s;
  }

  /** Starts a game under this code (from the Worker). False if the code is in use. */
  async create(input: { code: string; host: Seat }): Promise<boolean> {
    return this.#host.create(input);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const user = readSeat(request.headers.get(PLAYER_HEADER));
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ user });
    this.#host.welcome(this.#socket(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.#host.message(this.#socket(ws), message);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // Already closed.
    }
    this.#host.left();
  }

  protected async onAlarm(): Promise<void> {
    await this.#host.alarm();
  }
}
