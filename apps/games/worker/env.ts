import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles' leaderboards. */
  DB: D1Database;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
