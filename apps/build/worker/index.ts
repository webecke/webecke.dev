/**
 * The app's Worker. The gate has already signed the person in and checked they're in
 * the builders group (or a webecke admin); webeckeApp() checks the gate's pass and
 * hands over `user`.
 *
 * - /api/*: the builders' API (worker/api.ts)
 * - /mcp: the bot's door, with its own token (worker/mcp.ts); public in app.json
 * - everything else: the built page from dist/ (the React app in src/)
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import { handleApi } from './api';
import type { Env } from './env';
import { handleMcp, MCP_PATH } from './mcp';

/**
 * Where pages may load things from. Screenshots come from this app's own API.
 */
const CSP = [
  "default-src 'self'",
  // Profile goats come from account.webecke.dev; blob: is for previews of screenshots a builder is about to send.
  "img-src 'self' data: blob: https://account.webecke.dev",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  // Sign out posts a form to the gate, which redirects to Account; browsers check that
  // redirect against form-action too, so Account must be allowed or Sign out does nothing.
  "form-action 'self' https://account.webecke.dev",
].join('; ');

export default webeckeApp<Env>({
  // JSON imports widen "public" to string; webeckeApp checks the config when it starts.
  app: appJson as AppConfig,
  async fetch(request, env, { user, ctx }) {
    const url = new URL(request.url);
    let res: Response;
    if (url.pathname === MCP_PATH) res = await handleMcp(request, env);
    else if (url.pathname.startsWith(`${MCP_PATH}/`)) res = new Response('Not found', { status: 404 });
    else if (url.pathname.startsWith('/api/')) res = user ? await handleApi(request, env, user, ctx) : new Response('Sign in required', { status: 401 });
    else res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('content-security-policy', CSP);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'same-origin');
    return out;
  },
});
