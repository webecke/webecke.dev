/**
 * One Mafia game: a Durable Object per game, named by its join code, in a venue
 * (worker/venue/object.ts): the venue holds the game and its sockets, and MafiaHost
 * (host.ts) has the game's rules and rows. A game nobody opens for 30 days deletes itself
 * (WebeckeObject).
 */
import { WebeckeObject } from '@webecke/sdk/durable';
import type { Env } from '../env';
import { MafiaHost, type StartGame } from './host';
import { Venue } from '../venue/object';
import type { RoomData } from '../../shared/mafia/room';

export { PLAYER_HEADER, readPerson as readSeat } from '../venue/object';

export class MafiaGame extends WebeckeObject<Env> {
  static expireAfter = 30;

  readonly #venue: Venue<MafiaHost, RoomData>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#venue = new Venue(ctx, env.DB, (when) => (when === null ? this.deleteAlarm() : this.setAlarm(when)), (deps) => new MafiaHost(deps));
  }

  /** Starts a game under this code (from the Worker). False if the code is in use. */
  async create(input: StartGame): Promise<boolean> {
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
