import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  /** The built page (dist/). */
  ASSETS: Fetcher;
}
