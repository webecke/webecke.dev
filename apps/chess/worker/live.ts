/**
 * One object per game (env.GAMES.idFromName(gameId)), for live play only: the WebSockets
 * of everyone watching, and an alarm at the running clock's zero. The database keeps the
 * game itself (worker/api.ts).
 *
 * - The Worker checks the request (webeckeApp, then worker/api.ts), then forwards the
 *   WebSocket upgrade here. Sockets hibernate between messages (ctx.acceptWebSocket), and
 *   the page's "ping" is answered without waking the object.
 * - After every change the Worker calls update(game), which pushes the game to every
 *   socket. The page sends nothing else.
 * - With a clock, the alarm asks the database (loadGame) when the side to move runs out,
 *   which ends the game on time, and pushes the result.
 *
 * WebeckeObject deletes the object's storage after 30 days without use.
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Game } from '../shared/games';
import { loadGame } from './api';
import type { Env } from './env';

/** What a socket gets: the game as anyone watching sees it (`you` is null). */
export interface LiveMessage {
  type: 'game';
  game: Game;
}

/** How long past a clock's zero the alarm waits, so it doesn't ask a moment too soon. */
export const FLAG_SLACK_MS = 100;

const GAME_ID = 'gameId';
/** The newest [ply, updatedAt] pushed, since updates can arrive out of order. */
const PUSHED = 'pushed';

export class ChessGame extends WebeckeObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by the runtime without waking the object: the page checks its socket with it.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  override async fetch(request: Request): Promise<Response> {
    if ((request.headers.get('upgrade') ?? '').toLowerCase() !== 'websocket') return new Response('Open this as a WebSocket.', { status: 426 });
    const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** The game changed: push it to everyone watching and keep the alarm at its clock. */
  async update(game: Game): Promise<void> {
    const kv = this.ctx.storage.kv;
    if (kv.get(GAME_ID) !== game.id) kv.put(GAME_ID, game.id);
    const pushed = kv.get<[number, string]>(PUSHED);
    if (pushed && (pushed[0] > game.ply || (pushed[0] === game.ply && pushed[1] >= game.updatedAt))) return;
    kv.put(PUSHED, [game.ply, game.updatedAt]);
    this.#push(game);
    this.#watchClock(game);
  }

  /** How many sockets are open (for tests). */
  async watchers(): Promise<number> {
    return this.ctx.getWebSockets().length;
  }

  /** The side to move ran out of time, or nearly: the database ends the game, and everyone hears. */
  protected override async onAlarm(): Promise<void> {
    const id = this.ctx.storage.kv.get<string>(GAME_ID);
    const game = id ? await loadGame(this.env, id) : null;
    if (!game) return;
    await this.update(game);
    this.#watchClock(game); // early, a move since, or the same game: set it again
  }

  override async webSocketMessage(): Promise<void> {
    // The page sends only "ping", which the runtime answers. Anything else is ignored.
  }

  override async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      // already closed
    }
  }

  #push(game: Game): void {
    const message = JSON.stringify({ type: 'game', game } satisfies LiveMessage);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(message);
      } catch {
        // closing; the runtime drops it
      }
    }
  }

  #watchClock(game: Game): void {
    const clock = game.clock;
    if (game.status === 'active' && clock?.running) {
      this.setAlarm(Date.now() + clock[clock.running === 'w' ? 'white' : 'black'] + FLAG_SLACK_MS);
    } else if (this.getAlarm() !== null) {
      this.deleteAlarm();
    }
  }
}
