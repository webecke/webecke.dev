/**
 * The app's Worker. The gate has already signed the person in and checked they may use
 * this app (Games is public, so `user` is null for anyone not signed in);
 * webeckeApp() checks the gate's pass and hands over `user`.
 *
 * - /api/<game>/*: that game's API, from the list in worker/games.ts (each game's own file,
 *   and the arcade games' shared one)
 * - everything else: the built page from dist/ (the React app in src/). The other
 *   games run in the browser.
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import type { Env } from './env';
import { routeApi } from './games';

// Tack's online games, one Durable Object each.
export { TackGame } from './tack/object';
// Mafia's games, one Durable Object each.
export { MafiaGame } from './mafia/object';
// Table games' tables (Rune Duel and the rest), one Durable Object each.
export { TableGame } from './table/object';
// Goat Royale's rooms, one Durable Object each.
export { RoyaleRoom } from './royale/object';
// Undertow's games, one Durable Object each.
export { UndertowGame } from './undertow/object';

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
    const res = url.pathname.startsWith('/api/') ? await routeApi(request, env, user) : await env.ASSETS.fetch(request);
    // A WebSocket goes back as it came: its headers can't be changed.
    if (res.webSocket) return res;
    const out = new Response(res.body, res);
    out.headers.set('content-security-policy', CSP);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'same-origin');
    return out;
  },
});
