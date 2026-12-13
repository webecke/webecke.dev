import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  DB: D1Database;
  /** Public Turnstile key; served to the page by /api/config. */
  TURNSTILE_SITE_KEY?: string;
  /** Secret Turnstile key (a secret on the Worker: `wrangler secret put`). */
  TURNSTILE_SECRET_KEY?: string;
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
