import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { MafiaGame } from './mafia/object';
import type { TackGame } from './tack/object';
import type { UndertowGame } from './undertow/object';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles', Birdle's and the arcade games' leaderboards, Chess's games, Tack's lobby and records, Mafia's and Undertow's codes and records. */
  DB: D1Database;
  /** Tack's online games: one Durable Object per game (worker/tack/object.ts). */
  TACK_GAMES: DurableObjectNamespace<TackGame>;
  /** Mafia's games: one Durable Object per game, named by its join code (worker/mafia/object.ts). */
  MAFIA_GAMES: DurableObjectNamespace<MafiaGame>;
  /** Undertow's games: one Durable Object per game, named by its join code (worker/undertow/object.ts). */
  UNDERTOW_GAMES: DurableObjectNamespace<UndertowGame>;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
