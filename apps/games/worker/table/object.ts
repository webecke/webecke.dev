/**
 * One table, for any table game: a Durable Object per table, named by its join code. It
 * holds the table (in its own storage, under "room") and every page connected to it over a
 * WebSocket, players and watchers alike. TableHost (host.ts) does the work; this plugs in
 * Cloudflare's storage, sockets and alarm.
 *
 * Only this app's Worker reaches it (worker/table/api.ts), which checks who's signed in and
 * passes that along in PLAYER_HEADER. Sockets use the hibernation API, so a quiet table
 * costs nothing; "ping" is answered without waking it. A table nobody opens for 30 days
 * deletes itself (WebeckeObject).
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { TableHost, type Socket } from './host';
import type { Person, RoomData } from '../../shared/table/room';
import type { TableGameId } from '../../shared/table/games';

/** The signed-in person, as JSON ({ id, name, picture }), from the Worker. Absent for someone not signed in. */
export const PLAYER_HEADER = 'x-table-player';
const ROOM_KEY = 'room';

export function readPerson(header: string | null): Person | null {
  if (!header) return null;
  try {
    const v = JSON.parse(header) as Partial<Person>;
    if (typeof v.id !== 'string' || typeof v.name !== 'string') return null;
    return { id: v.id, name: v.name, picture: typeof v.picture === 'string' ? v.picture : null };
  } catch {
    return null;
  }
}

/** A number from 0 up to 1, from the platform's secure randomness: games are dealt fairly. */
function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

export class TableGame extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #host: TableHost;
  readonly #sockets = new WeakMap<WebSocket, Socket>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#host = new TableHost({
      load: () => ctx.storage.kv.get<RoomData>(ROOM_KEY) ?? null,
      save: (data) => ctx.storage.kv.put(ROOM_KEY, data),
      sockets: () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => this.#socket(ws)),
      db: env.DB,
      alarmAt: (when) => (when === null ? this.deleteAlarm() : this.setAlarm(when)),
      now: () => new Date(),
      rand: secureRandom,
    });
  }

  #socket(ws: WebSocket): Socket {
    let s = this.#sockets.get(ws);
    if (!s) {
      const { user } = (ws.deserializeAttachment() ?? { user: null }) as { user: Person | null };
      s = { user, send: (m) => ws.send(m) };
      this.#sockets.set(ws, s);
    }
    return s;
  }

  /** Opens a table under this code (from the Worker). False if the code is in use. */
  async create(input: { code: string; game: TableGameId; host: Person; reuseAfterMs: number }): Promise<boolean> {
    return this.#host.create(input);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const user = readPerson(request.headers.get(PLAYER_HEADER));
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
    await this.#host.tick();
  }
}
