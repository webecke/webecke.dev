/**
 * The app's Worker. The gate has already signed the person in and checked they may use
 * this app; webeckeApp() checks the gate's pass and hands over `user`.
 *
 * - /api/*: the app's API (worker/api.ts)
 * - everything else: the built page from dist/ (the React app in src/)
 *
 * It's a public app: anyone can look at the brackets and standings; picking needs a
 * sign-in. A schedule (wrangler.jsonc "triggers") checks ESPN for scores (worker/sync.ts).
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import { handleApi } from './api';
import { syncScores } from './sync';
import type { Env } from './env';

/**
 * Where pages may load things from. Widen it when the app needs another source (and
 * add https://challenges.cloudflare.com to script-src and frame-src for useHumanCheck).
 */
const CSP = [
  "default-src 'self'",
  // Sherryl and profile goats come from account.webecke.dev; team logos from ESPN.
  "img-src 'self' data: https://account.webecke.dev https://a.espncdn.com",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  // Sign out posts a form to the gate, which redirects to Account; browsers check that
  // redirect against form-action too, so Account must be allowed or Sign out does nothing.
  "form-action 'self' https://account.webecke.dev",
].join('; ');

const app = webeckeApp<Env>({
  // JSON imports widen "public" to string; webeckeApp checks the config when it starts.
  app: appJson as AppConfig,
  async fetch(request, env, { user }) {
    const url = new URL(request.url);
    const res = url.pathname.startsWith('/api/') ? await handleApi(request, env, user) : await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('content-security-policy', CSP);
    out.headers.set('x-content-type-options', 'nosniff');
    out.headers.set('referrer-policy', 'same-origin');
    return out;
  },
});

export default {
  ...app,
  /** Every few minutes: scores from ESPN. Nothing to do (no games soon) costs no requests. */
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      syncScores(env.DB, (url) => fetch(url, { headers: { accept: 'application/json' } })).then((r) => {
        if (r.errors.length) console.error('score sync:', r.errors.join('; '));
      }),
    );
  },
} satisfies ExportedHandler<Env>;
