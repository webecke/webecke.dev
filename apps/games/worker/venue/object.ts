/**
 * The one Durable Object for every game joined by a code: tables, Mafia, Undertow,
 * Goat Royale and Rang Riot on a TV, Bannerfall online, and Sol & Nox rooms. Each venue is named by its join code, so one code is one venue, and
 * two games can never share a code. It holds one game at a time (core.ts) and passes
 * everything to that kind's own code (KINDS below; each kind's venue.ts).
 *
 * Only this app's Worker reaches it: it checks who's signed in and passes that along
 * in PLAYER_HEADER, with the kind of game the page expects in KIND_HEADER, on a fresh
 * request (`connect`, api.ts). Sockets use the hibernation API, so a quiet venue costs
 * nothing; "ping" is answered without waking it. A venue nobody opens for 30 days deletes
 * itself (WebeckeObject).
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { mafiaKind } from '../mafia/venue';
import { tunedKind } from '../tuned/venue';
import { partyKind } from '../party/venue';
import { bannerfallKind } from '../bannerfall/venue';
import { rangriotKind } from '../rangriot/venue';
import { royaleKind } from '../royale/venue';
import { solnoxKind } from '../solnox/venue';
import { tableKind } from '../table/venue';
import { undertowKind } from '../undertow/venue';
import { GAME_KEY, VenueCore, type MakeKind } from './core';
import { KIND_HEADER, secureRandom, type VenueKind, type VenueTools } from './wire';

export { KIND_HEADER, PLAYER_HEADER, readPerson } from './wire';

const KINDS: Record<VenueKind, MakeKind> = { table: tableKind, mafia: mafiaKind, undertow: undertowKind, royale: royaleKind, rangriot: rangriotKind, bannerfall: bannerfallKind, solnox: solnoxKind, tuned: tunedKind, party: partyKind };

export class GameVenue extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #core: VenueCore;
  /** One socket per WebSocket, as the kind of game here knows it. */
  readonly #sockets = new WeakMap<WebSocket, unknown>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    const tools: VenueTools = {
      load: <D>() => ctx.storage.kv.get<D>(GAME_KEY) ?? null,
      save: (data) => ctx.storage.kv.put(GAME_KEY, data),
      sockets: <S>() => this.#open().map((ws) => this.#socket(ws) as S),
      db: env.DB,
      alarmAt: (when) => void (when === null ? this.deleteAlarm() : this.setAlarm(when)),
      rand: secureRandom,
      every: (ms, fn) => {
        const t = setInterval(fn, ms);
        return () => clearInterval(t);
      },
    };
    this.#core = new VenueCore(
      {
        get: (key) => ctx.storage.kv.get(key),
        put: (key, value) => ctx.storage.kv.put(key, value),
        delete: (key) => void ctx.storage.kv.delete(key),
        tools,
        now: () => Date.now(),
        clearAlarm: () => void this.deleteAlarm(),
        closeAll: () => {
          for (const ws of this.#open()) gone(ws);
        },
      },
      KINDS,
    );
  }

  #open(): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
  }

  #socket(ws: WebSocket): unknown {
    if (!this.#sockets.has(ws)) this.#sockets.set(ws, this.#core.plug()!.socket(ws.deserializeAttachment(), (m) => ws.send(m)));
    return this.#sockets.get(ws);
  }

  /** Opens a game of this kind under this venue's code (from the Worker). False if the code is in use. */
  async create(kind: VenueKind, input: unknown): Promise<boolean> {
    return this.#core.create(kind, input);
  }

  /** A page's WebSocket, from the Worker. A page expecting another kind of game hears it's gone. */
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const plug = this.#core.plug();
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    if (!plug || request.headers.get(KIND_HEADER) !== this.#core.kind()) {
      this.ctx.acceptWebSocket(server);
      gone(server);
      return new Response(null, { status: 101, webSocket: client });
    }
    const accepted = plug.accept(request);
    if ('refuse' in accepted) return accepted.refuse;
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(accepted.attachment);
    plug.welcome(this.#socket(server));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const plug = this.#core.plug();
    if (plug) await plug.message(this.#socket(ws), message);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // Already closed.
    }
    this.#core.plug()?.left();
  }

  protected async onAlarm(): Promise<void> {
    await this.#core.plug()?.alarm();
  }
}

/** Tells a page the game it wanted isn't here, and closes it. */
function gone(ws: WebSocket): void {
  try {
    ws.send(JSON.stringify({ t: 'gone' }));
    ws.close(1000, 'gone');
  } catch {
    // Already closed.
  }
}
