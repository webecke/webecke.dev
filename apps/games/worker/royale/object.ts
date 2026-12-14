/**
 * One Goat Royale room: a Durable Object per room, named by its join code. It keeps who's
 * in which slot and what the TV last showed (in its own storage, under "room"), and every
 * page connected to it over a WebSocket: the TV and the phones.
 *
 * Only this app's Worker reaches it (worker/royale/api.ts), which checks who's signed in
 * and passes that along in PERSON_HEADER, with ROLE_HEADER (tv or pad) and PAD_HEADER (a
 * phone's own id). Sockets use the hibernation API; "ping" is answered without waking it.
 * A room lives a day (WebeckeObject deletes it after that without use).
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import { isPadId } from '../../shared/royale-online';
import type { Env } from '../env';
import { RoyaleHost, type Person, type RoomData, type Socket } from './host';

export const PERSON_HEADER = 'x-royale-person';
export const ROLE_HEADER = 'x-royale-role';
export const PAD_HEADER = 'x-royale-pad';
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

interface Attachment {
  role: 'tv' | 'pad';
  pad: string | null;
  person: Person | null;
}

export class RoyaleRoom extends WebeckeObject<Env> {
  static expireAfter = 1;

  readonly #host: RoyaleHost;
  readonly #sockets = new WeakMap<WebSocket, Socket>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#host = new RoyaleHost({
      load: () => ctx.storage.kv.get<RoomData>(ROOM_KEY) ?? null,
      save: (data) => ctx.storage.kv.put(ROOM_KEY, data),
      sockets: () => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map((ws) => this.#socket(ws)),
      now: () => Date.now(),
    });
  }

  #socket(ws: WebSocket): Socket {
    let s = this.#sockets.get(ws);
    if (!s) {
      const a = (ws.deserializeAttachment() ?? { role: 'pad', pad: null, person: null }) as Attachment;
      s = { ...a, send: (m) => ws.send(m) };
      this.#sockets.set(ws, s);
    }
    return s;
  }

  /** Opens a room under this code (from the Worker). False if the code is in use. */
  async create(input: { code: string; hostId: string }): Promise<boolean> {
    return this.#host.create(input);
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const person = readPerson(request.headers.get(PERSON_HEADER));
    const role = request.headers.get(ROLE_HEADER) === 'tv' ? 'tv' : 'pad';
    const padHeader = request.headers.get(PAD_HEADER);
    const pad = role === 'pad' && isPadId(padHeader) ? padHeader : null;
    if (!this.#host.allows(role, person)) return new Response('Not allowed', { status: 403 });
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role, pad, person } satisfies Attachment);
    this.#host.welcome(this.#socket(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    this.#host.message(this.#socket(ws), message);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // Already closed.
    }
    this.#host.left();
  }
}
