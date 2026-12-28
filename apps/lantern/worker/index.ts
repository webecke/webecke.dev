/**
 * The app's Worker. The gate has already signed the person in and checked they may use
 * this app; webeckeApp() checks the gate's pass and hands over `user`.
 *
 * - /api/*: the app's API (worker/api.ts)
 * - everything else: the built page from dist/ (the React app in src/)
 * - every hour: the weekly check-in reminders that are due (worker/reminders.ts)
 */
import type { AppConfig } from '@webecke/sdk';
import { webeckeApp } from '@webecke/sdk/worker';
import appJson from '../app.json';
import { handleApi } from './api';
import type { Env } from './env';
import { sendReminders } from './reminders';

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
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(sendReminders(env, new Date(controller.scheduledTime)));
  },
} satisfies ExportedHandler<Env>;
