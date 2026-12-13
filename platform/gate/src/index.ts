/**
 * webecke-gate: in front of every <app>.webecke.dev. Signs people in through
 * account.webecke.dev, blocks people without access, and forwards to the app's
 * Worker over a service binding with the user token attached.
 */
import type { AccountRpcApi } from '@webecke/account/rpc';
import { checkIssuer, remoteKeys } from '@webecke/sdk/token';
import { appBinding } from './bindings';
import { handleGate, type GateEnv, type Registry } from './gate';
import { turnstileVerifier } from './human';
import data from '../../registry.json';

const registry = data as Registry;

/**
 * A page load sends many requests at once; once a pass is due for its re-check, they'd
 * all ask Account. Share one answer per pass for a few seconds (per isolate).
 */
const RECHECK_SHARE_MS = 5_000;
const rechecks = new Map<string, { at: number; answer: ReturnType<AccountRpcApi['refreshPass']> }>();
function sharedRecheck(key: string, ask: () => ReturnType<AccountRpcApi['refreshPass']>): ReturnType<AccountRpcApi['refreshPass']> {
  const now = Date.now();
  const hit = rechecks.get(key);
  if (hit && now - hit.at < RECHECK_SHARE_MS) return hit.answer;
  if (rechecks.size > 1000) for (const [k, v] of rechecks) if (now - v.at >= RECHECK_SHARE_MS) rechecks.delete(k);
  const answer = ask();
  rechecks.set(key, { at: now, answer });
  return answer;
}

interface Env extends GateEnv {
  ACCOUNT: Service<AccountRpcApi & Rpc.WorkerEntrypointBranded>;
  ACCOUNT_WEB: Fetcher;
  /** Secret (wrangler secret put): the Turnstile widget's secret key, for the human check. */
  TURNSTILE_SECRET_KEY?: string;
  /** Rate limit on human-checked writes (wrangler.base.jsonc "ratelimits"). */
  HUMAN_LIMIT?: RateLimit;
  [binding: `SVC_${string}`]: Fetcher | undefined;
}

export default {
  async fetch(request, env, ctx) {
    const issuer = checkIssuer(env.ACCOUNT_ORIGIN);
    return handleGate(request, {
      env,
      registry,
      account: {
        exchangeCode: (code, app) => env.ACCOUNT.exchangeCode(code, app),
        refreshPass: (sessionId, userId, app) =>
          sharedRecheck(JSON.stringify([sessionId, userId, app]), () => env.ACCOUNT.refreshPass(sessionId, userId, app)),
        createLogoutTicket: (app, returnPath) => env.ACCOUNT.createLogoutTicket(app, returnPath),
        findPeople: (sessionId, userId, app, request) => env.ACCOUNT.findPeople(sessionId, userId, app, request),
      },
      keys: remoteKeys(issuer, {
        waitUntil: (p) => ctx.waitUntil(p),
        fetch: (url, init) => env.ACCOUNT_WEB.fetch(url, init),
      }),
      human: env.TURNSTILE_SECRET_KEY ? turnstileVerifier(env.TURNSTILE_SECRET_KEY) : null,
      humanLimit: env.HUMAN_LIMIT ?? null,
      app: (slug) => env[appBinding(slug) as `SVC_${string}`] ?? null,
    });
  },
} satisfies ExportedHandler<Env>;
