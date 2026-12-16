import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  /** This app's own database, webecke-app-build. */
  DB: D1Database;
  /** The built page (dist/). */
  ASSETS: Fetcher;
  /**
   * Secrets, set by a person with `wrangler secret put` (never in wrangler.jsonc):
   * - BOT_TOKEN: what the bot sends as `Authorization: Bearer …` to /mcp. Without it,
   *   /mcp refuses everyone.
   * - BOT_WEBHOOK_URL: the Grok Bot routine's webhook (https). Called when a request
   *   needs the bot. Without it, the bot finds work with list_pending instead.
   * - BOT_WEBHOOK_TOKEN: optional; sent to the webhook as `Authorization: Bearer …`.
   */
  BOT_TOKEN?: string;
  BOT_WEBHOOK_URL?: string;
  BOT_WEBHOOK_TOKEN?: string;
}
