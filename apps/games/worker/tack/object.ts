/**
 * One online Tack game: a Durable Object per game, named by the game's id. It holds the
 * game (in its own storage, under "room") and every page connected to it over a
 * WebSocket, players and watchers alike. TackHost (host.ts) does the work; this plugs in
 * Cloudflare's storage, sockets and alarm.
 *
 * Only this app's Worker reaches it (worker/tack/api.ts), which checks who's signed in
 * and passes that along in PLAYER_HEADER. Sockets use the hibernation API, so an idle
 * game costs nothing; "ping" is answered without waking it. A game nobody opens for 30
 * days deletes itself (WebeckeObject); the lobby stops showing it well before that.
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { TackHost, type Socket } from './host';
import { sendTurnNotices } from '../turns';
import type { GameData, Seat } from './game';
import type { Variant } from '../../shared/tack/rules';

/** The signed-in person, as JSON ({ id, name, picture }), from the Worker. Absent for someone not signed in. */
export const PLAYER_HEADER = 'x-tack-player';
/** Still "room": Tack's games were saved under it before the rename. */
const GAME_KEY = 'room';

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

export class TackGame extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #host: TackHost;
  /** One Socket per WebSocket, so TackHost can tell them apart. */
  readonly #sockets = new WeakMap<WebSocket, Socket>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#host = new TackHost({
      load: () => ctx.storage.kv.get<GameData>(GAME_KEY) ?? null,
      save: (data) => ctx.storage.kv.put(GAME_KEY, data),
      sockets: () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => this.#socket(ws)),
      db: env.DB,
      retryAt: (when) => this.setAlarm(when),
      now: () => new Date(),
      notify: (n) => sendTurnNotices(env, n),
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

  /** Starts the game (from the Worker). False if this id is already taken. */
  async create(input: { id: string; variant: Variant; host: Seat; hostPlaysX: boolean; guest?: Seat }): Promise<boolean> {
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
    await this.#host.report();
  }
}
