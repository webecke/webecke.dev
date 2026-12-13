/**
 * The app's Worker. The gate has already signed the person in and checked they may use
 * this app; webeckeApp() checks the gate's pass and hands over `user`.
 *
 * Tack has no API or database: the game runs in the browser. The Worker serves the
 * built page from dist/ (the React app in src/) with its security headers.
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import type { Env } from './env';

/**
 * Where pages may load things from. Widen it when the app needs another source (and
 * add https://challenges.cloudflare.com to script-src and frame-src for useHumanCheck).
 */
const CSP = [
  "default-src 'self'",
  // Sherryl, profile goats and the icon come from account.webecke.dev.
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
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('content-security-policy', CSP);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'same-origin');
    return out;
  },
});
