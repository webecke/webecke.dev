import type { WebeckeEnv } from '@webecke/sdk/worker';
import type { NotifyEnv } from '@webecke/sdk/notify';

export interface Env extends WebeckeEnv, NotifyEnv {
  /** This app's own database, webecke-app-<slug>. */
  DB: D1Database;
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
