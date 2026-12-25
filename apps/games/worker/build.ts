/**
 * GET /api/build: which build of the page is live, as the name of its main script
 * (`/assets/index-<hash>.js`). A page that was loaded before a deploy compares it with its
 * own and reloads itself (src/build.ts), so it never runs old screens against new rules.
 * It reads the page straight from the deployed files: the service worker never keeps
 * /api/, so the answer is always the live build's.
 */
import type { Env } from './env';
import { entryOf } from '../shared/build';
import { bad, json } from './http';

export async function handleBuild(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'GET') return bad('GET only');
  const page = await env.ASSETS.fetch(new Request(new URL('/', request.url)));
  const entry = page.ok ? entryOf(await page.text()) : null;
  return json({ entry });
}
