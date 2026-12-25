/**
 * The gate's /_webecke/push/* (see docs/platform-spec.md, "Notifications"): the public
 * push key, the SDK's push-only service worker, and turning notifications on, off and
 * asking about them, always for the signed-in person (the pass's, never the request's).
 * Account stores the subscriptions and decides; the gate only adds who and which app.
 */
import type { AccountRpcApi } from '@webecke/account/rpc';
import { PUSH_BODY_LIMIT, PUSH_PATH, PUSH_SW_PATH, type AppConfig, type WebeckeUser } from '@webecke/sdk';
import { PUSH_SW_SOURCE } from '@webecke/sdk/push-sw';

export interface PushContext {
  request: Request;
  path: string;
  app: AppConfig;
  /** This app's origin, e.g. https://recipes.webecke.dev */
  origin: string;
  user: WebeckeUser | null;
  sessionId: string | null;
  /** Account couldn't be reached, so who this is isn't known. */
  unavailable: boolean;
  account: Pick<AccountRpcApi, 'pushOn' | 'pushOff' | 'pushStatus'>;
  /** The public push key (wrangler.base.jsonc), or empty until it's set. */
  publicKey: string | undefined;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

const plain = (text: string, status: number, headers: Record<string, string> = {}) =>
  new Response(text, { status, headers: { 'cache-control': 'no-store', ...headers } });

/** Whether `path` is one of the gate's notification paths. */
export function isPushPath(path: string): boolean {
  return path === PUSH_PATH || path.startsWith(`${PUSH_PATH}/`);
}

/** Only this app's own pages: other sites (sibling apps included) can't act as the person. */
function fromOwnPages(request: Request, origin: string): boolean {
  const site = request.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const o = request.headers.get('origin');
  return o === origin;
}

/** The JSON body, read no further than PUSH_BODY_LIMIT bytes; null if it isn't a JSON object. */
async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return null;
  const declared = Number(request.headers.get('content-length') ?? '0');
  if (declared > PUSH_BODY_LIMIT || !request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > PUSH_BODY_LIMIT) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  try {
    const body = JSON.parse(new TextDecoder().decode(bytes)) as unknown;
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function handlePush(c: PushContext): Promise<Response> {
  // An app without "notify": true has none of these.
  if (c.app.notify !== true) return plain('Not found', 404);
  const method = c.request.method;

  if (c.path === `${PUSH_PATH}/key` || c.path === PUSH_SW_PATH) {
    if (method !== 'GET' && method !== 'HEAD') return plain('Method not allowed', 405, { allow: 'GET' });
    if (c.path === PUSH_SW_PATH) {
      return new Response(PUSH_SW_SOURCE, {
        headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' },
      });
    }
    // No key yet: the app can't have notifications, and usePush() says unsupported.
    return c.publicKey ? json({ key: c.publicKey }) : json({ error: 'not_set_up' }, 404);
  }

  const action = c.path.slice(PUSH_PATH.length + 1);
  if (action !== 'on' && action !== 'off' && action !== 'status') return plain('Not found', 404);
  if (method !== 'POST') return plain('Method not allowed', 405, { allow: 'POST' });
  if (!fromOwnPages(c.request, c.origin)) return json({ error: 'forbidden' }, 403);
  if (c.unavailable) return json({ error: 'unavailable' }, 503);
  if (!c.user || !c.sessionId) return json({ error: 'login_required', login: '/_webecke/login' }, 401);
  const body = await readBody(c.request);
  if (!body) return json({ error: 'bad_request' }, 400);

  let result: Awaited<ReturnType<AccountRpcApi['pushStatus']>> | Awaited<ReturnType<AccountRpcApi['pushOn']>>;
  try {
    if (action === 'on') result = await c.account.pushOn(c.sessionId, c.user.id, c.app.slug, body as never);
    else if (action === 'off') result = await c.account.pushOff(c.sessionId, c.user.id, c.app.slug, body as never);
    else result = await c.account.pushStatus(c.sessionId, c.user.id, c.app.slug, body as { endpoint?: string });
  } catch (err) {
    console.error(`gate: push ${action} failed`, err);
    return json({ error: 'unavailable' }, 503);
  }
  if (!result.ok) {
    return result.error === 'signed_out' ? json({ error: 'login_required', login: '/_webecke/login' }, 401) : json({ error: 'bad_request' }, 400);
  }
  if ('on' in result) return json({ on: result.on, devices: result.devices });
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
