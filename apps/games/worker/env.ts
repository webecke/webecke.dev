import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { TackGame } from './tack/object';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles', Birdle's and the arcade games' leaderboards, Chess's games, and Tack's lobby and records. */
  DB: D1Database;
  /** Tack's online games: one Durable Object per game (worker/tack/object.ts). */
  TACK_GAMES: DurableObjectNamespace<TackGame>;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
