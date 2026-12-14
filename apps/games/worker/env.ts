import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { MafiaGame } from './mafia/object';
import type { RoyaleRoom } from './royale/object';
import type { TableGame } from './table/object';
import type { TackGame } from './tack/object';
import type { UndertowGame } from './undertow/object';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles', Birdle's and the arcade games' leaderboards, Chess's games, Tack's lobby and records, Mafia's and Undertow's codes and records. */
  DB: D1Database;
  /** Tack's online games: one Durable Object per game (worker/tack/object.ts). */
  TACK_GAMES: DurableObjectNamespace<TackGame>;
  /** Mafia's games: one Durable Object per game, named by its join code (worker/mafia/object.ts). */
  MAFIA_GAMES: DurableObjectNamespace<MafiaGame>;
  /** Table games' tables (Rune Duel and the rest): one Durable Object per table, named by its join code (worker/table/object.ts). */
  TABLES: DurableObjectNamespace<TableGame>;
  /** Goat Royale's rooms: one Durable Object per room, named by its join code (worker/royale/object.ts). */
  ROYALE_ROOMS: DurableObjectNamespace<RoyaleRoom>;
  /** Undertow's games: one Durable Object per game, named by its join code (worker/undertow/object.ts). */
  UNDERTOW_GAMES: DurableObjectNamespace<UndertowGame>;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
