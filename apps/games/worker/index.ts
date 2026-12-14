/**
 * The app's Worker. The gate has already signed the person in and checked they may use
 * this app (Games is public, so `user` is null for anyone not signed in);
 * webeckeApp() checks the gate's pass and hands over `user`.
 *
 * - /api/chess/*: Chess's games (worker/chess.ts)
 * - /api/birdle/*: Birdle's leaderboards (worker/birdle.ts)
 * - /api/tack/*: Tack's lobby, records, and WebSockets to its online games (worker/tack/)
 * - /api/arcade/*: the arcade games' leaderboards (worker/arcade.ts)
 * - /api/mafia/*: Mafia's games and records, and WebSockets to its games (worker/mafia/)
 * - /api/*: Waddles' leaderboards (worker/api.ts)
 * - everything else: the built page from dist/ (the React app in src/). The other
 *   games run in the browser.
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import { handleApi } from './api';
import { handleArcade } from './arcade';
import { handleBirdle } from './birdle';
import { handleChess } from './chess';
import type { Env } from './env';
import { handleMafia } from './mafia/api';
import { handleTack } from './tack/api';

// Tack's online games, one Durable Object each.
export { TackGame } from './tack/object';
// Mafia's games, one Durable Object each.
export { MafiaGame } from './mafia/object';

/**
 * Where pages may load things from. Widen it when the app needs another source (and
 * add https://challenges.cloudflare.com to script-src and frame-src for useHumanCheck).
 */
const CSP = [
  "default-src 'self'",
  // Sherryl and profile goats come from account.webecke.dev.
  "img-src 'self' data: https://account.webecke.dev",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  // Sign out posts a form to the gate, which redirects to Account; browsers check that
  // redirect against form-action too, so Account must be allowed or Sign out does nothing.
  "form-action 'self' https://account.webecke.dev",
].join('; ');

export default webeckeApp<Env>({
  // JSON imports widen "public" to string; webeckeApp checks the config when it starts.
  app: appJson as AppConfig,
  async fetch(request, env, { user }) {
    const url = new URL(request.url);
    const res = url.pathname.startsWith('/api/chess/')
      ? await handleChess(request, env, user)
      : url.pathname.startsWith('/api/tack/')
        ? await handleTack(request, env, user)
      : url.pathname.startsWith('/api/birdle/')
        ? await handleBirdle(request, env, user)
        : url.pathname.startsWith('/api/arcade/')
          ? await handleArcade(request, env, user)
        : url.pathname.startsWith('/api/mafia/')
          ? await handleMafia(request, env, user)
        : url.pathname.startsWith('/api/')
          ? await handleApi(request, env, user)
          : await env.ASSETS.fetch(request);
    // A WebSocket goes back as it came: its headers can't be changed.
    if (res.webSocket) return res;
    const out = new Response(res.body, res);
    out.headers.set('content-security-policy', CSP);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'same-origin');
    return out;
  },
});
