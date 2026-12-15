/**
 * A venue's side of a Durable Object: its storage, sockets, alarm and randomness, plugged
 * into a host (host.ts). Each game's object is still its own class extending
 * WebeckeObject (CI checks that), holding a `Venue` and passing each call on to it.
 *
 * The object holds the game in its own storage, under "room", and every page connected
 * to it over a WebSocket, players and watchers alike. Only this app's Worker reaches it:
 * it checks who's signed in and passes that along in PLAYER_HEADER, on a fresh request
 * (`connect`, api.ts). Sockets use the hibernation API, so a quiet venue costs nothing;
 * "ping" is answered without waking it.
 */
import type { Person } from '../../shared/venue';
import type { HostDeps, Socket } from './host';

/** The signed-in person, as JSON ({ id, name, picture }), from the Worker. Absent for someone not signed in. */
export const PLAYER_HEADER = 'x-venue-player';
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
export function secureRandom(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

/** What a venue's host does when the Durable Object hears something. */
export interface VenueHostish {
  welcome(socket: Socket): void;
  message(socket: Socket, raw: string | ArrayBuffer): Promise<void>;
  left(): void;
  tick(): Promise<void>;
}

export class Venue<H extends VenueHostish, D> {
  readonly host: H;
  /** One Socket per WebSocket, so the host can tell them apart. */
  readonly #sockets = new WeakMap<WebSocket, Socket>();

  /**
   * `alarmAt` is the object's own (WebeckeObject's setAlarm and deleteAlarm are its to
   * call); `makeHost` builds the game's host on what the object has.
   */
  constructor(
    private readonly ctx: DurableObjectState,
    db: D1Database,
    alarmAt: (when: number | null) => unknown,
    makeHost: (deps: HostDeps<D>) => H,
  ) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.host = makeHost({
      load: () => ctx.storage.kv.get<D>(ROOM_KEY) ?? null,
      save: (data) => ctx.storage.kv.put(ROOM_KEY, data),
      sockets: () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => this.#socket(ws)),
      db,
      alarmAt: (when) => void alarmAt(when),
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

  /** A page's WebSocket, from the Worker. */
  fetch(request: Request): Response {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const user = readPerson(request.headers.get(PLAYER_HEADER));
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ user });
    this.host.welcome(this.#socket(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async message(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.host.message(this.#socket(ws), message);
  }

  close(ws: WebSocket, code: number): void {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // Already closed.
    }
    this.host.left();
  }

  async alarm(): Promise<void> {
    await this.host.tick();
  }
}
