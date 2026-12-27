/**
 * One Pen Pals book's live connection: a Durable Object per book, named by its id, that
 * passes strokes between the two people's open pages (live.ts has the work). It stores
 * nothing: the book is in the database.
 *
 * Only this app's Worker reaches it (api.ts), which checks the person is in the book and
 * passes their account id in MEMBER_HEADER. Sockets use the hibernation API, so an idle
 * book costs nothing; "ping" is answered without waking it.
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { LiveBook, type LiveSocket } from './live';

/** The account id of the person connecting, from the Worker. */
export const MEMBER_HEADER = 'x-penpals-member';

export class PenPalsLive extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #book: LiveBook;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.#book = new LiveBook(() => ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN).map(socket));
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const userId = request.headers.get(MEMBER_HEADER);
    if (!userId) return new Response('Not found', { status: 404 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    pair[1].serializeAttachment({ userId });
    this.#book.presence();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /** From the Worker, after it saves a change. Returns the account ids of who has the book open. */
  async changed(version: number): Promise<string[]> {
    return this.#book.changed(version);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    this.#book.message(socket(ws), message);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      // Already closed.
    }
    this.#book.presence();
  }
}

const socket = (ws: WebSocket): LiveSocket => ({ userId: (ws.deserializeAttachment() as { userId: string }).userId, send: (m) => ws.send(m) });
