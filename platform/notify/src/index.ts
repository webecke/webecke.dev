/**
 * webecke-notify: sends apps' notifications (web push). See docs/platform-spec.md,
 * "Notifications".
 *
 * - AppNotify: the entrypoint apps call, through the WEBECKE_NOTIFY binding the deploy
 *   writes for apps with "notify": true. Which app is calling comes from the binding's
 *   props, which only the deploy sets (apps can't declare service bindings).
 * - No routes and no public URL: the default fetch answers 404.
 */
import { WorkerEntrypoint } from 'cloudflare:workers';
import type { NotifyRpcApi } from '@webecke/account/rpc';
import type { SendResult } from '@webecke/sdk/notify';
import { send } from './send';
import { importVapidKey, type VapidKey } from './webpush';

export interface Env {
  /** Account's NotifyRPC entrypoint: who to send to, and dropping gone devices. */
  ACCOUNT: Service & NotifyRpcApi;
  APP_LIMIT: RateLimit;
  PERSON_LIMIT: RateLimit;
  /** A P-256 private JWK (`npm run -s keygen`); a secret. */
  PUSH_PRIVATE_KEY?: string;
  /** https://{slug}.webecke.dev */
  APP_URL_TEMPLATE: string;
}

let cached: { text: string; key: Promise<VapidKey | null> } | null = null;

/** The push key, imported once per isolate; null (logged) if it's missing or broken. */
function pushKey(env: Env): Promise<VapidKey | null> {
  const text = env.PUSH_PRIVATE_KEY ?? '';
  if (cached?.text !== text) {
    cached = {
      text,
      key: text
        ? importVapidKey(text).catch((err: unknown) => {
            console.error(`notify: PUSH_PRIVATE_KEY isn’t a P-256 private JWK: ${String(err)}`);
            return null;
          })
        : Promise.resolve(null),
    };
  }
  return cached.key;
}

export class AppNotify extends WorkerEntrypoint<Env> {
  async send(message: unknown): Promise<SendResult> {
    const props = this.ctx.props as { app?: unknown } | undefined;
    return send(
      {
        account: this.env.ACCOUNT,
        appLimit: this.env.APP_LIMIT,
        personLimit: this.env.PERSON_LIMIT,
        key: await pushKey(this.env),
        appOrigin: (slug) => this.env.APP_URL_TEMPLATE.replace('{slug}', slug),
        fetch: (...a) => fetch(...a),
      },
      props?.app,
      message,
    );
  }
}

export default {
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
} satisfies ExportedHandler<Env>;
