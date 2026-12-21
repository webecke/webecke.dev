import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { TackGame } from './tack/object';
import type { GameVenue } from './venue/object';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles', Birdle's and the arcade games' leaderboards, Chess's games, Tack's lobby and records, Mafia's and Undertow's codes and records, Kangaroo Court's codes. */
  DB: D1Database;
  /** Tack's online games: one Durable Object per game (worker/tack/object.ts). */
  TACK_GAMES: DurableObjectNamespace<TackGame>;
  /** Every game joined by a code (tables, Mafia, Undertow, Goat Royale on a TV, Kangaroo Court): one Durable Object per code (worker/venue/object.ts). */
  VENUES: DurableObjectNamespace<GameVenue>;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
