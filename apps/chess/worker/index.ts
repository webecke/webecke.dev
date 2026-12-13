/**
 * The app's Worker. The gate has already signed the person in and checked they may use
 * this app; webeckeApp() checks the gate's pass and hands over `user`.
 *
 * - /api/*: the app's API (worker/api.ts), including each game's live WebSocket
 * - everything else: the built page from dist/ (the React app in src/)
 *
 * ChessGame (worker/live.ts) is the Durable Object behind each game's live play; it's
 * exported here so wrangler.jsonc can bind it.
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import type { Game } from '../shared/games';
import { handleApi, type Live } from './api';
import type { Env } from './env';

export { ChessGame } from './live';

/**
 * Where pages may load things from. Widen it when the app needs another source (and
 * add https://challenges.cloudflare.com to script-src and frame-src for useHumanCheck).
 */
const csp = (url: URL) => [
  "default-src 'self'",
  // The game's live WebSocket (older Safari doesn't count wss: as 'self').
  `connect-src 'self' ${url.protocol === 'https:' ? 'wss' : 'ws'}://${url.host}`,
  // Sherryl and profile goats come from account.webecke.dev.
  "img-src 'self' data: https://account.webecke.dev",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

/** Each game's object: pushes changes to its watchers, and takes their WebSockets. */
function live(env: Env, ctx: ExecutionContext): Live {
  const game = (id: string) => env.GAMES.get(env.GAMES.idFromName(id));
  return {
    changed(g: Game) {
      // Don't hold up the answer; a push that fails is caught up by the page's poll.
      ctx.waitUntil(game(g.id).update(g).catch((err: unknown) => console.error('chess: live update failed', err)));
    },
    connect: (id, request) => game(id).fetch(request),
  };
}

export default webeckeApp<Env>({
  // JSON imports widen "public" to string; webeckeApp checks the config when it starts.
  app: appJson as AppConfig,
  async fetch(request, env, { user, ctx }) {
    const url = new URL(request.url);
    const res = url.pathname.startsWith('/api/') ? await handleApi(request, env, user, live(env, ctx)) : await env.ASSETS.fetch(request);
    if (res.status === 101) return res; // a WebSocket: hand it back as it is
    const out = new Response(res.body, res);
    out.headers.set('content-security-policy', csp(url));
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'same-origin');
    return out;
  },
});
