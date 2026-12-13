import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-games: Waddles' and Birdle's leaderboards, and Chess's games. */
  DB: D1Database;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
