/**
 * Notifications: Account keeps each person's push subscriptions (one per device and
 * app) and decides who gets a notification. See docs/platform-spec.md, "Notifications".
 *
 * - The gate calls pushOn / pushOff / pushStatus (AccountRPC) for /_webecke/push/*, with
 *   the pass's sign-in and person: someone only ever changes or sees their own.
 * - Notify calls pushTargets / dropSubscriptions (NotifyRPC) when an app sends.
 * - /notifications (src/app.ts) lists them and turns an app's off.
 *
 * Only apps with `"notify": true` in the registry count, everywhere.
 */
import type { PushDevice, PushDeviceKind } from '@webecke/sdk';
import { canAccess } from '@webecke/sdk/access';
import { MAX_PUSH_ENDPOINT as MAX_ENDPOINT, pushServiceKind } from '@webecke/sdk/notify';
import { loadSubject, loadUser, sessionIsLive } from './data';
import { canOpen } from './people';
import { findApp, type Registry, type RegistryApp } from './registry';
import type { PushOffRequest, PushOnRequest, PushResult, PushStatusResult, PushTarget } from './rpc-types';

/** Devices a person can have notifications on for one app; the oldest goes past this. */
export const MAX_DEVICES_PER_APP = 20;
/** People in one pushTargets call (notify() splits longer lists). */
export const MAX_TARGET_PEOPLE = 50;

function base64UrlBytes(text: unknown): Uint8Array | null {
  if (typeof text !== 'string' || text.length > 200 || !/^[A-Za-z0-9_-]+=*$/.test(text)) return null;
  try {
    const t = text.replace(/=+$/, '');
    const raw = atob(t.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(t.length / 4) * 4, '='));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** A subscription as the browser gives it, checked: a known push service and real keys. */
export function parseSubscription(body: unknown): { endpoint: string; p256dh: string; auth: string } | null {
  if (!body || typeof body !== 'object') return null;
  const { endpoint, keys } = body as { endpoint?: unknown; keys?: unknown };
  if (!pushServiceKind(endpoint) || !keys || typeof keys !== 'object') return null;
  const { p256dh, auth } = keys as { p256dh?: unknown; auth?: unknown };
  const key = base64UrlBytes(p256dh);
  const secret = base64UrlBytes(auth);
  // An uncompressed P-256 point, and a 16-byte secret (RFC 8291).
  if (!key || key.length !== 65 || key[0] !== 4 || !secret || secret.length !== 16) return null;
  return { endpoint: endpoint as string, p256dh: (p256dh as string).replace(/=+$/, ''), auth: (auth as string).replace(/=+$/, '') };
}

/** Whether the browser's key is a real P-256 public key (Notify couldn't encrypt for it otherwise). */
async function isP256Point(p256dh: string): Promise<boolean> {
  try {
    await crypto.subtle.importKey('raw', base64UrlBytes(p256dh)! as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    return true;
  } catch {
    return false;
  }
}

export interface PushDeps {
  db: D1Database;
  registry: Registry;
  now: number;
}

/** An app that sends notifications, or null. */
export function notifyApp(registry: Registry, slug: unknown): RegistryApp | null {
  const app = typeof slug === 'string' ? findApp(registry, slug) : null;
  return app?.notify === true ? app : null;
}

const isId = (v: unknown): v is string => typeof v === 'string' && v !== '' && v.length <= 128;

/**
 * Who's asking, from the gate: the pass's sign-in must still be on. `needAccess`: they
 * must still be able to open the app (to turn on, or to see their status). Turning off
 * needs only the sign-in.
 */
async function caller(deps: PushDeps, sessionId: unknown, userId: unknown, slug: unknown, needAccess: boolean): Promise<{ app: RegistryApp; userId: string } | PushResult & { ok: false }> {
  if (!isId(sessionId) || !isId(userId)) return { ok: false, error: 'bad_request' };
  const app = notifyApp(deps.registry, slug);
  if (!app) return { ok: false, error: 'bad_request' };
  if (!(await sessionIsLive(deps.db, sessionId, userId, deps.now))) return { ok: false, error: 'signed_out' };
  const user = await loadUser(deps.db, userId);
  if (!user) return { ok: false, error: 'signed_out' };
  if (needAccess && !canAccess(await loadSubject(deps.db, user), app)) return { ok: false, error: 'signed_out' };
  return { app, userId: user.id };
}

/**
 * Turn on this device for this person and app. An endpoint someone else had for this
 * app moves to this person (one device, one person); one stored for another app stays
 * that app's (endpoints are per site, so that can't be the same device). Past
 * MAX_DEVICES_PER_APP, their oldest goes.
 */
export async function pushOn(deps: PushDeps, sessionId: unknown, userId: unknown, slug: unknown, request: PushOnRequest | unknown): Promise<PushResult> {
  const who = await caller(deps, sessionId, userId, slug, true);
  if ('ok' in who) return who;
  const sub = parseSubscription(request);
  if (!sub || !(await isP256Point(sub.p256dh))) return { ok: false, error: 'bad_request' };
  const { results } = await deps.db
    .prepare(
      `insert into "push_subscriptions" ("id", "userId", "app", "endpoint", "p256dh", "auth", "createdAt")
       values (?, ?, ?, ?, ?, ?, ?)
       on conflict ("endpoint") do update set "userId" = excluded."userId", "p256dh" = excluded."p256dh",
         "auth" = excluded."auth", "createdAt" = excluded."createdAt"
       where "push_subscriptions"."app" = excluded."app"
       returning "id"`,
    )
    .bind(crypto.randomUUID(), who.userId, who.app.slug, sub.endpoint, sub.p256dh, sub.auth, deps.now)
    .all<{ id: string }>();
  // Nothing written: the endpoint belongs to another app's subscription.
  if (!results?.length) return { ok: false, error: 'bad_request' };
  await deps.db
    .prepare(
      `delete from "push_subscriptions" where "id" in (
         select "id" from "push_subscriptions" where "userId" = ? and "app" = ?
         order by "createdAt" desc, "id" desc limit -1 offset ?)`,
    )
    .bind(who.userId, who.app.slug, MAX_DEVICES_PER_APP)
    .run();
  return { ok: true };
}

/** Turn off one device (`{ endpoint }`, if it's this person's) or all of theirs for this app. */
export async function pushOff(deps: PushDeps, sessionId: unknown, userId: unknown, slug: unknown, request: PushOffRequest | unknown): Promise<PushResult> {
  const who = await caller(deps, sessionId, userId, slug, false);
  if ('ok' in who) return who;
  const r = (request ?? {}) as { endpoint?: unknown; all?: unknown };
  if (r.all === true) {
    await turnOffApp(deps.db, who.userId, who.app.slug);
    return { ok: true };
  }
  if (typeof r.endpoint !== 'string' || r.endpoint === '' || r.endpoint.length > MAX_ENDPOINT) return { ok: false, error: 'bad_request' };
  await deps.db
    .prepare('delete from "push_subscriptions" where "endpoint" = ? and "userId" = ? and "app" = ?')
    .bind(r.endpoint, who.userId, who.app.slug)
    .run();
  return { ok: true };
}

/** Every device of this person's for one app: Account's Notifications page, and `{ all: true }`. */
export async function turnOffApp(db: D1Database, userId: string, slug: string): Promise<void> {
  await db.prepare('delete from "push_subscriptions" where "userId" = ? and "app" = ?').bind(userId, slug).run();
}

/**
 * This person's notifications for this app: whether `endpoint` (this device) is one of
 * theirs, and the kinds of all their devices. Never anyone else's, and never endpoints.
 *
 * If this device's endpoint is someone else's for this app, it's dropped: the device is
 * this person's now (they're signed in on it), and they didn't turn notifications on.
 */
export async function pushStatus(deps: PushDeps, sessionId: unknown, userId: unknown, slug: unknown, request: { endpoint?: unknown } | unknown): Promise<PushStatusResult> {
  const who = await caller(deps, sessionId, userId, slug, true);
  if ('ok' in who) return who;
  const raw = (request ?? {}) as { endpoint?: unknown };
  const endpoint = raw.endpoint === undefined ? null : raw.endpoint;
  if (endpoint !== null && (typeof endpoint !== 'string' || endpoint === '' || endpoint.length > MAX_ENDPOINT)) return { ok: false, error: 'bad_request' };
  if (endpoint) {
    await deps.db
      .prepare('delete from "push_subscriptions" where "endpoint" = ? and "app" = ? and "userId" <> ?')
      .bind(endpoint, who.app.slug, who.userId)
      .run();
  }
  const { results } = await deps.db
    .prepare('select "endpoint" from "push_subscriptions" where "userId" = ? and "app" = ? order by "createdAt", "id"')
    .bind(who.userId, who.app.slug)
    .all<{ endpoint: string }>();
  const devices: PushDevice[] = (results ?? []).map((r) => ({ kind: pushServiceKind(r.endpoint) ?? 'other', thisDevice: r.endpoint === endpoint }));
  return { ok: true, on: devices.some((d) => d.thisDevice), devices };
}

/** For /notifications: each app (with notifications) this person has devices on, and their kinds. */
export async function notificationsOf(db: D1Database, registry: Registry, userId: string): Promise<{ app: RegistryApp; devices: PushDeviceKind[] }[]> {
  const { results } = await db
    .prepare('select "app", "endpoint" from "push_subscriptions" where "userId" = ? order by "createdAt", "id"')
    .bind(userId)
    .all<{ app: string; endpoint: string }>();
  const byApp = new Map<string, PushDeviceKind[]>();
  for (const r of results ?? []) {
    if (!notifyApp(registry, r.app)) continue;
    byApp.set(r.app, [...(byApp.get(r.app) ?? []), pushServiceKind(r.endpoint) ?? 'other']);
  }
  return [...byApp].map(([slug, devices]) => ({ app: notifyApp(registry, slug)!, devices }));
}

// ---------- Notify (NotifyRPC) ----------

/**
 * The subscriptions to send this app's notification to: people in `to` (or everyone,
 * for 'all') who turned it on for this app and can open it right now. Null if the app
 * doesn't send notifications, or `to` isn't a list of ids.
 */
export async function pushTargets(db: D1Database, registry: Registry, slug: unknown, to: unknown): Promise<PushTarget[] | null> {
  const app = notifyApp(registry, slug);
  if (!app) return null;
  let people: string[] | null = null;
  if (to !== 'all') {
    if (!Array.isArray(to) || to.length > MAX_TARGET_PEOPLE || !to.every(isId)) return null;
    people = [...new Set(to)];
    if (!people.length) return [];
  }
  const open = canOpen(app);
  const { results } = await db
    .prepare(
      `select s."id", s."userId", s."endpoint", s."p256dh", s."auth"
       from "push_subscriptions" s join "user" u on u."id" = s."userId"
       where s."app" = ? and ${open.sql}${people ? ` and s."userId" in (${people.map(() => '?').join(', ')})` : ''}
       order by s."userId", s."createdAt"`,
    )
    .bind(app.slug, ...open.params, ...(people ?? []))
    .all<PushTarget>();
  // Checked again on the way out: only push services, whatever is stored.
  return (results ?? []).filter((t) => pushServiceKind(t.endpoint));
}

/** Devices the push service says are gone, for this app only. */
export async function dropSubscriptions(db: D1Database, slug: unknown, ids: unknown): Promise<void> {
  if (typeof slug !== 'string' || !Array.isArray(ids)) return;
  const valid = [...new Set(ids.filter(isId))];
  for (let i = 0; i < valid.length; i += 50) {
    const chunk = valid.slice(i, i + 50);
    await db
      .prepare(`delete from "push_subscriptions" where "app" = ? and "id" in (${chunk.map(() => '?').join(', ')})`)
      .bind(slug, ...chunk)
      .run();
  }
}
