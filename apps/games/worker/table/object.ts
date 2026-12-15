/**
 * One table, for any table game: a Durable Object per table, named by its join code, in
 * a venue (worker/venue/object.ts): the venue holds the table and its sockets, and
 * TableHost (host.ts) has the table's rules and rows. A table nobody opens for 30 days
 * deletes itself (WebeckeObject).
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { TableHost, type OpenTable } from './host';
import { Venue } from '../venue/object';
import type { RoomData } from '../../shared/table/room';

export { PLAYER_HEADER, readPerson } from '../venue/object';

export class TableGame extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #venue: Venue<TableHost, RoomData>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#venue = new Venue(ctx, env.DB, (when) => (when === null ? this.deleteAlarm() : this.setAlarm(when)), (deps) => new TableHost(deps));
  }

  /** Opens a table under this code (from the Worker). False if the code is in use. */
  async create(input: OpenTable): Promise<boolean> {
    return this.#venue.host.create(input);
  }

  async fetch(request: Request): Promise<Response> {
    return this.#venue.fetch(request);
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.#venue.message(ws, message);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    this.#venue.close(ws, code);
  }

  protected async onAlarm(): Promise<void> {
    await this.#venue.alarm();
  }
}
