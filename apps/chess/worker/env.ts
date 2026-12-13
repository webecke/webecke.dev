import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { ChessGame } from './live';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-<slug>. */
  DB: D1Database;
  /** The built page (dist/). */
  ASSETS: Fetcher;
  /** One object per game, for live play (worker/live.ts). */
  GAMES: DurableObjectNamespace<ChessGame>;
}
