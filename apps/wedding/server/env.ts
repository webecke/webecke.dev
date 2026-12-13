import type { WebeckeEnv } from '@webecke/sdk/worker';

export interface Env extends WebeckeEnv {
  DB: D1Database;
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
