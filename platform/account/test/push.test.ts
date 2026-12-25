/** Notifications: subscriptions (pushOn/Off/Status for the gate), targets for Notify, and /notifications. */
import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { dropSubscriptions, MAX_DEVICES_PER_APP, parseSubscription, pushOff, pushOn, pushStatus, pushTargets, type PushDeps } from '../src/push';
import type { Registry } from '../src/registry';
import { call, ORIGIN, signedInUser } from './helpers';

const registry: Registry = {
  apps: [
    { slug: 'chores', name: 'Chores', access: ['family'], notify: true, icon: true },
    { slug: 'news', name: 'News', access: 'public', notify: true },
    { slug: 'quiet', name: 'Quiet', access: ['family'] },
  ],
};

const d = (now = Date.now()): PushDeps => ({ db: env.DB, registry, now });

const b64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A subscription as a browser makes one, with a real P-256 key. */
async function subscription(host = 'web.push.apple.com') {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  return {
    endpoint: `https://${host}/${crypto.randomUUID()}`,
    keys: { p256dh: b64((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer), auth: b64(crypto.getRandomValues(new Uint8Array(16))) },
  };
}

async function family() {
  const p = await signedInUser({ groups: ['family'] });
  return { id: p.user.id, sid: p.session.id, cookie: p.cookie };
}

const on = (who: { id: string; sid: string }, app: string, sub: unknown) => pushOn(d(), who.sid, who.id, app, sub);
const status = (who: { id: string; sid: string }, app: string, endpoint?: string) => pushStatus(d(), who.sid, who.id, app, endpoint === undefined ? {} : { endpoint });
const rows = (userId: string) =>
  env.DB.prepare('select "app", "endpoint" from "push_subscriptions" where "userId" = ? order by "createdAt"').bind(userId).all<{ app: string; endpoint: string }>().then((r) => r.results);

describe('subscriptions', () => {
  it('checks the keys: a 65-byte P-256 point and a 16-byte secret', async () => {
    const sub = await subscription();
    expect(parseSubscription(sub)).toEqual({ endpoint: sub.endpoint, ...sub.keys });
    expect(parseSubscription({ ...sub, keys: { ...sub.keys, auth: b64(new Uint8Array(15)) } })).toBeNull();
    expect(parseSubscription({ ...sub, keys: { ...sub.keys, p256dh: b64(new Uint8Array(64)) } })).toBeNull();
    expect(parseSubscription({ ...sub, keys: { ...sub.keys, p256dh: '!!!' } })).toBeNull();
    expect(parseSubscription({ endpoint: sub.endpoint })).toBeNull();
    expect(parseSubscription({ ...sub, endpoint: 'https://example.com/push' })).toBeNull();
  });
});

describe('pushOn / pushStatus / pushOff', () => {
  it('turns on a device, and shows the person their own devices only', async () => {
    const mom = await family();
    const kid = await family();
    const phone = await subscription();
    const laptop = await subscription('fcm.googleapis.com');
    expect(await on(mom, 'chores', phone)).toEqual({ ok: true });
    expect(await on(mom, 'chores', laptop)).toEqual({ ok: true });
    expect(await status(mom, 'chores', phone.endpoint)).toEqual({
      ok: true,
      on: true,
      devices: [{ kind: 'apple', thisDevice: true }, { kind: 'chrome', thisDevice: false }],
    });
    // Asked from a device without one: off here, but the others still show.
    expect(await status(mom, 'chores')).toEqual({ ok: true, on: false, devices: [{ kind: 'apple', thisDevice: false }, { kind: 'chrome', thisDevice: false }] });
    // Someone else sees nothing of mom's.
    expect(await status(kid, 'chores')).toEqual({ ok: true, on: false, devices: [] });
    // Another app's don't show.
    expect(await status(mom, 'news')).toEqual({ ok: true, on: false, devices: [] });
  });

  it('refuses unknown push services, bad keys and keys off the curve', async () => {
    const mom = await family();
    const sub = await subscription();
    expect(await on(mom, 'chores', { ...sub, endpoint: 'https://example.com/hook' })).toEqual({ ok: false, error: 'bad_request' });
    // 65 bytes starting with 4, but not a point on P-256.
    const notAPoint = new Uint8Array(65);
    notAPoint[0] = 4;
    expect(await on(mom, 'chores', { ...sub, keys: { ...sub.keys, p256dh: b64(notAPoint) } })).toEqual({ ok: false, error: 'bad_request' });
    expect(await on(mom, 'chores', null)).toEqual({ ok: false, error: 'bad_request' });
    expect(await rows(mom.id)).toEqual([]);
  });

  it('only for apps with notifications, signed-in people, and people who can open the app', async () => {
    const mom = await family();
    const stranger = await signedInUser({ groups: [] });
    const sub = await subscription();
    expect(await on(mom, 'quiet', sub)).toEqual({ ok: false, error: 'bad_request' });
    expect(await on(mom, 'nope', sub)).toEqual({ ok: false, error: 'bad_request' });
    expect(await on({ id: stranger.user.id, sid: stranger.session.id }, 'chores', sub)).toEqual({ ok: false, error: 'signed_out' });
    // A public app: anyone signed in.
    expect(await on({ id: stranger.user.id, sid: stranger.session.id }, 'news', sub)).toEqual({ ok: true });
    // Someone else's sign-in, or an ended one.
    expect(await on({ id: mom.id, sid: stranger.session.id }, 'chores', await subscription())).toEqual({ ok: false, error: 'signed_out' });
    await env.DB.prepare('delete from "session" where "id" = ?').bind(mom.sid).run();
    expect(await on(mom, 'chores', await subscription())).toEqual({ ok: false, error: 'signed_out' });
    expect(await status(mom, 'chores')).toEqual({ ok: false, error: 'signed_out' });
  });

  it('moves a device to whoever turned it on last, and drops it when someone else is signed in on it', async () => {
    const mom = await family();
    const kid = await family();
    const ipad = await subscription();
    await on(mom, 'chores', ipad);
    await on(kid, 'chores', ipad);
    expect(await rows(mom.id)).toEqual([]);
    expect((await rows(kid.id)).map((r) => r.endpoint)).toEqual([ipad.endpoint]);

    // Mom turns it on again, then the kid signs in on the iPad without turning it on.
    await on(mom, 'chores', ipad);
    expect(await status(kid, 'chores', ipad.endpoint)).toEqual({ ok: true, on: false, devices: [] });
    expect(await rows(mom.id)).toEqual([]);
  });

  it('never moves another app’s subscription', async () => {
    const mom = await family();
    const kid = await family();
    const sub = await subscription();
    await on(mom, 'news', sub);
    expect(await on(kid, 'chores', sub)).toEqual({ ok: false, error: 'bad_request' });
    expect(await rows(mom.id)).toEqual([{ app: 'news', endpoint: sub.endpoint }]);
    // A status from another app doesn't drop it either.
    await status(kid, 'chores', sub.endpoint);
    expect(await rows(mom.id)).toHaveLength(1);
  });

  it(`keeps at most ${MAX_DEVICES_PER_APP} devices a person per app; the oldest goes`, async () => {
    const mom = await family();
    const subs = [];
    for (let i = 0; i <= MAX_DEVICES_PER_APP; i++) {
      const sub = await subscription();
      subs.push(sub);
      expect(await pushOn(d(1000 + i), mom.sid, mom.id, 'chores', sub)).toEqual({ ok: true });
    }
    const left = (await rows(mom.id)).map((r) => r.endpoint);
    expect(left).toHaveLength(MAX_DEVICES_PER_APP);
    expect(left).not.toContain(subs[0].endpoint);
    expect(left).toContain(subs[MAX_DEVICES_PER_APP].endpoint);
  });

  it('turns off one device (only one of theirs) or all of theirs for the app', async () => {
    const mom = await family();
    const kid = await family();
    const a = await subscription();
    const b = await subscription();
    const kids = await subscription();
    await on(mom, 'chores', a);
    await on(mom, 'chores', b);
    await on(mom, 'news', await subscription());
    await on(kid, 'chores', kids);
    // The kid can't turn off mom's, even with its endpoint.
    expect(await pushOff(d(), kid.sid, kid.id, 'chores', { endpoint: a.endpoint })).toEqual({ ok: true });
    expect(await rows(mom.id)).toHaveLength(3);
    expect(await pushOff(d(), mom.sid, mom.id, 'chores', { endpoint: a.endpoint })).toEqual({ ok: true });
    expect((await rows(mom.id)).map((r) => r.endpoint)).not.toContain(a.endpoint);
    expect(await pushOff(d(), mom.sid, mom.id, 'chores', { all: true })).toEqual({ ok: true });
    expect((await rows(mom.id)).map((r) => r.app)).toEqual(['news']);
    expect(await rows(kid.id)).toHaveLength(1);
    expect(await pushOff(d(), mom.sid, mom.id, 'chores', { all: 'yes' })).toEqual({ ok: false, error: 'bad_request' });
  });

  it('lets someone turn off an app they can no longer open', async () => {
    const mom = await family();
    const sub = await subscription();
    await on(mom, 'chores', sub);
    await env.DB.prepare('delete from "user_groups" where "userId" = ?').bind(mom.id).run();
    expect(await pushOff(d(), mom.sid, mom.id, 'chores', { endpoint: sub.endpoint })).toEqual({ ok: true });
    expect(await rows(mom.id)).toEqual([]);
  });

  it('deletes a person’s subscriptions with their account', async () => {
    const mom = await family();
    await on(mom, 'chores', await subscription());
    await env.DB.prepare('delete from "user" where "id" = ?').bind(mom.id).run();
    expect(await rows(mom.id)).toEqual([]);
  });
});

describe('pushTargets / dropSubscriptions (Notify)', () => {
  it('gives the devices of the people asked for, who can open the app now', async () => {
    const mom = await family();
    const kid = await family();
    const left = await family();
    const ms = await subscription();
    const ks = await subscription('fcm.googleapis.com');
    await on(mom, 'chores', ms);
    await on(kid, 'chores', ks);
    await on(left, 'chores', await subscription());
    await env.DB.prepare('delete from "user_groups" where "userId" = ?').bind(left.id).run();

    const to = [mom.id, kid.id, left.id, 'nobody'];
    const targets = await pushTargets(env.DB, registry, 'chores', to);
    expect(targets!.map((t) => t.endpoint).sort()).toEqual([ms.endpoint, ks.endpoint].sort());
    expect(targets!.find((t) => t.userId === mom.id)).toMatchObject({ p256dh: ms.keys.p256dh, auth: ms.keys.auth });

    // They come back once they're back in the group.
    await env.DB.prepare('insert into "user_groups" ("userId", "groupName") values (?, ?)').bind(left.id, 'family').run();
    expect(await pushTargets(env.DB, registry, 'chores', [left.id])).toHaveLength(1);
  });

  it("'all' is everyone with it on for that app, and only that app", async () => {
    const mom = await family();
    await on(mom, 'news', await subscription());
    const all = await pushTargets(env.DB, registry, 'news', 'all');
    expect(all!.every((t) => typeof t.id === 'string')).toBe(true);
    expect(all!.some((t) => t.userId === mom.id)).toBe(true);
    const chores = await pushTargets(env.DB, registry, 'chores', 'all');
    expect(chores!.some((t) => t.userId === mom.id)).toBe(false);
  });

  it('refuses apps without notifications and bad lists', async () => {
    expect(await pushTargets(env.DB, registry, 'quiet', 'all')).toBeNull();
    expect(await pushTargets(env.DB, registry, 'nope', 'all')).toBeNull();
    expect(await pushTargets(env.DB, registry, 'chores', Array.from({ length: 51 }, (_, i) => `u${i}`))).toBeNull();
    expect(await pushTargets(env.DB, registry, 'chores', [42])).toBeNull();
    expect(await pushTargets(env.DB, registry, 'chores', 'everyone')).toBeNull();
    expect(await pushTargets(env.DB, registry, 'chores', [])).toEqual([]);
  });

  it('never hands out a stored endpoint that isn’t a push service', async () => {
    const mom = await family();
    await env.DB.prepare('insert into "push_subscriptions" ("id", "userId", "app", "endpoint", "p256dh", "auth", "createdAt") values (?, ?, ?, ?, ?, ?, 0)')
      .bind(crypto.randomUUID(), mom.id, 'chores', 'https://example.com/internal', 'k', 'a')
      .run();
    expect(await pushTargets(env.DB, registry, 'chores', [mom.id])).toEqual([]);
  });

  it('drops gone devices, for that app only', async () => {
    const mom = await family();
    await on(mom, 'chores', await subscription());
    await on(mom, 'news', await subscription());
    const [chores] = (await pushTargets(env.DB, registry, 'chores', [mom.id]))!;
    const [news] = (await pushTargets(env.DB, registry, 'news', [mom.id]))!;
    await dropSubscriptions(env.DB, 'chores', [news.id]);
    expect(await rows(mom.id)).toHaveLength(2);
    await dropSubscriptions(env.DB, 'chores', [chores.id, 42]);
    expect((await rows(mom.id)).map((r) => r.app)).toEqual(['news']);
  });
});

describe('/notifications', () => {
  const post = (cookie: string, body: string, headers: Record<string, string> = { origin: ORIGIN, 'sec-fetch-site': 'same-origin' }) =>
    call('/notifications', { method: 'POST', cookie, body, headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers } }, { registry });

  it('sends people who aren’t signed in to sign in', async () => {
    const res = await call('/notifications', {}, { registry });
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toContain('/login?return=%2Fnotifications');
  });

  it('shows Sherryl sleeping when nothing is on', async () => {
    const mom = await family();
    const html = await (await call('/notifications', { cookie: mom.cookie }, { registry })).text();
    expect(html).toContain('No notifications');
    expect(html).toContain('sleeping');
  });

  it('lists the apps with notifications on, with device kinds, and turns one off', async () => {
    const mom = await family();
    await on(mom, 'chores', await subscription());
    await on(mom, 'chores', await subscription());
    await on(mom, 'chores', await subscription('fcm.googleapis.com'));
    await on(mom, 'news', await subscription('updates.push.services.mozilla.com'));
    const html = await (await call('/notifications', { cookie: mom.cookie }, { registry })).text();
    expect(html).toContain('data-notify-app="chores"');
    expect(html).toContain('On for Apple (2) and Chrome.');
    expect(html).toContain('On for Firefox.');
    expect(html).toContain('/app-icons/chores.png');

    const res = await post(mom.cookie, 'app=chores');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/notifications?off=chores');
    expect((await rows(mom.id)).map((r) => r.app)).toEqual(['news']);
    const after = await (await call('/notifications?off=chores', { cookie: mom.cookie }, { registry })).text();
    expect(after).toContain('Notifications from Chores are off on all your devices.');
    expect(after).not.toContain('data-notify-app="chores"');
  });

  it('turns off only from its own pages, and only apps with notifications', async () => {
    const mom = await family();
    await on(mom, 'chores', await subscription());
    expect((await post(mom.cookie, 'app=chores', { origin: 'https://evil.example.com', 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect(await rows(mom.id)).toHaveLength(1);
    expect((await post(mom.cookie, 'app=quiet')).status).toBe(400);
    expect((await post(mom.cookie, 'app=')).status).toBe(400);
  });

  it('is linked from your apps only when one of your apps sends notifications', async () => {
    const mom = await family();
    expect(await (await call('/', { cookie: mom.cookie }, { registry })).text()).toContain('data-notifications-link');
    const quietOnly: Registry = { apps: [registry.apps[2]] };
    expect(await (await call('/', { cookie: mom.cookie }, { registry: quietOnly })).text()).not.toContain('data-notifications-link');
  });
});
