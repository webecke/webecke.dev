/**
 * Sending one app's notification: check the message, ask Account who gets it, then
 * encrypt and post it to each of their devices' push services. See docs/platform-spec.md,
 * "Notifications" ("Notify").
 */
import type { NotifyRpcApi, PushTarget } from '@webecke/account/rpc';
import { isValidSlug } from '@webecke/sdk/access';
import { checkMessage, pushPayload, pushServiceKind, type SendResult } from '@webecke/sdk/notify';
import { encryptPayload, fromBase64Url, vapidAuthorization, type VapidKey } from './webpush';

/** Requests to push services at once. */
export const AT_ONCE = 6;
/** How long a push service keeps a message for a device that's off: a day. */
export const TTL_SECONDS = 86_400;

export interface SendDeps {
  account: Pick<NotifyRpcApi, 'pushTargets' | 'dropSubscriptions'>;
  /** 30 sends a minute per app. */
  appLimit: RateLimit;
  /** 10 notifications a minute per app and person. */
  personLimit: RateLimit;
  /** The push key; null if the secret isn't set (nothing can be sent). */
  key: VapidKey | null;
  /** The app's own site, for the message's link: https://<slug>.webecke.dev */
  appOrigin: (slug: string) => string;
  fetch: typeof fetch;
  log?: (message: string) => void;
}

/**
 * Sends `message` for `app` (from the binding's props, which only the deploy sets).
 * Returns how many devices the push services took it for.
 */
export async function send(deps: SendDeps, app: unknown, message: unknown): Promise<SendResult> {
  const log = deps.log ?? ((m: string) => console.error(m));
  if (typeof app !== 'string' || !isValidSlug(app)) {
    log('notify: a binding without an app; the deploy sets props.app');
    return { ok: false, error: 'unavailable' };
  }
  // The SDK checked it, but anything can call the binding: check again.
  const checked = checkMessage(message);
  if (!checked.ok) return { ok: false, error: 'bad_request' };
  const msg = checked.message;
  if (!deps.key) {
    log('notify: PUSH_PRIVATE_KEY isn’t set, so nothing can be sent');
    return { ok: false, error: 'unavailable' };
  }
  if (!(await deps.appLimit.limit({ key: app })).success) return { ok: false, error: 'rate_limited' };

  let targets: PushTarget[] | null;
  try {
    targets = await deps.account.pushTargets(app, msg.to);
  } catch (err) {
    log(`notify: Account couldn’t answer: ${String(err)}`);
    return { ok: false, error: 'unavailable' };
  }
  if (!targets) {
    log(`notify: Account says ${app} doesn’t send notifications`);
    return { ok: false, error: 'unavailable' };
  }

  // People over their own limit are skipped this time.
  const allowed = new Map<string, boolean>();
  for (const t of targets) {
    if (!allowed.has(t.userId)) allowed.set(t.userId, (await deps.personLimit.limit({ key: `${app}\n${t.userId}` })).success);
  }
  const queue = targets.filter((t) => allowed.get(t.userId) && pushServiceKind(t.endpoint));

  const payload = new TextEncoder().encode(JSON.stringify(pushPayload(msg, deps.appOrigin(app))));
  const vapid = new Map<string, Promise<string>>();
  const authFor = (endpoint: string) => {
    const origin = new URL(endpoint).origin;
    if (!vapid.has(origin)) vapid.set(origin, vapidAuthorization(endpoint, deps.key!));
    return vapid.get(origin)!;
  };

  let sent = 0;
  const gone: string[] = [];
  const deliver = async (t: PushTarget) => {
    const host = new URL(t.endpoint).hostname;
    try {
      const body = await encryptPayload(payload, fromBase64Url(t.p256dh), fromBase64Url(t.auth));
      const res = await deps.fetch(t.endpoint, {
        method: 'POST',
        headers: {
          authorization: await authFor(t.endpoint),
          'content-encoding': 'aes128gcm',
          'content-type': 'application/octet-stream',
          ttl: String(TTL_SECONDS),
          urgency: 'normal',
        },
        body,
        // A push service never redirects; following one could lead anywhere.
        redirect: 'manual',
      });
      await res.body?.cancel();
      if (res.status >= 200 && res.status < 300) sent++;
      else if (res.status === 404 || res.status === 410) gone.push(t.id);
      else log(`notify: ${host} answered ${res.status}`);
    } catch (err) {
      log(`notify: couldn’t send to ${host}: ${String(err)}`);
    }
  };

  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, queue.length) }, async () => {
      while (next < queue.length) await deliver(queue[next++]);
    }),
  );

  if (gone.length) {
    await deps.account.dropSubscriptions(app, gone).catch((err: unknown) => log(`notify: couldn’t drop gone devices: ${String(err)}`));
  }
  return { ok: true, sent };
}
