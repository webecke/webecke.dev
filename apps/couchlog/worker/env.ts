import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-<slug>. */
  DB: D1Database;
  /** The built page (dist/). */
  ASSETS: Fetcher;
  /**
   * TMDB's "API Read Access Token", for looking up movies. A secret, set by a person with
   * `npx wrangler secret put TMDB_TOKEN` (locally: in .dev.vars). Without it, movies can
   * still be typed in by hand.
   */
  TMDB_TOKEN?: string;
}
