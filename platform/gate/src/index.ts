/**
 * webecke-gate: in front of every <app>.webecke.dev. Signs people in through
 * account.webecke.dev, blocks people without access, and forwards to the app's
 * Worker over a service binding with the user token attached.
 */
import type { AccountRpcApi } from '@webecke/account/rpc';
import { checkIssuer, remoteKeys } from '@webecke/sdk/token';
import { appBinding } from './bindings';
import { handleGate, type GateEnv, type Registry } from './gate';
import data from '../../registry.json';

const registry = data as Registry;

interface Env extends GateEnv {
  ACCOUNT: Service<AccountRpcApi & Rpc.WorkerEntrypointBranded>;
  ACCOUNT_WEB: Fetcher;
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
        createLogoutTicket: (app, returnPath) => env.ACCOUNT.createLogoutTicket(app, returnPath),
      },
      keys: remoteKeys(issuer, {
        waitUntil: (p) => ctx.waitUntil(p),
        fetch: (url, init) => env.ACCOUNT_WEB.fetch(url, init),
      }),
      app: (slug) => env[appBinding(slug) as `SVC_${string}`] ?? null,
    });
  },
} satisfies ExportedHandler<Env>;
