import type { PushTarget } from '@webecke/account/rpc';
import { describe, expect, it, vi } from 'vitest';
import { send, type SendDeps } from '../src/send';
import { fromBase64Url, importVapidKey, toBase64Url } from '../src/webpush';

const b64 = (b: ArrayBuffer | Uint8Array) => toBase64Url(b instanceof Uint8Array ? b : new Uint8Array(b));

async function vapidKey() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
  return importVapidKey(JSON.stringify({ kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y }));
}

let n = 0;
async function device(userId: string, host = 'web.push.apple.com'): Promise<PushTarget> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  return {
    id: `sub-${++n}`,
    userId,
    endpoint: `https://${host}/device-${n}`,
    p256dh: b64((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer),
    auth: b64(crypto.getRandomValues(new Uint8Array(16))),
  };
}

/** A rate limit that allows `limit` calls per key. */
function limiter(limit = Infinity) {
  const counts = new Map<string, number>();
  return {
    keys: counts,
    limit: vi.fn(async ({ key }: { key: string }) => {
      counts.set(key, (counts.get(key) ?? 0) + 1);
      return { success: counts.get(key)! <= limit };
    }),
  };
}

async function setup(targets: PushTarget[] | null, answer: (url: string) => number | Promise<number> = () => 201, over: Partial<SendDeps> = {}) {
  const account = {
    pushTargets: vi.fn(async (_app: string, _to: string[] | 'all') => targets),
    dropSubscriptions: vi.fn(async (_app: string, _ids: string[]) => {}),
  };
  const requests: { url: string; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    requests.push({ url: String(url), init: init! });
    return new Response(null, { status: await answer(String(url)) });
  });
  const logs: string[] = [];
  const deps: SendDeps = {
    account,
    appLimit: limiter(),
    personLimit: limiter(),
    key: await vapidKey(),
    appOrigin: (slug) => `https://${slug}.webecke.dev`,
    fetch: fetchMock as unknown as typeof fetch,
    log: (m) => logs.push(m),
    ...over,
  };
  return { deps, account, requests, logs };
}

const msg = { to: ['mom', 'kid'], title: 'Chores', body: 'Dishes are yours tonight', path: '/today', tag: 'today' };

describe('send', () => {
  it('asks Account who gets it, then posts an encrypted message to each device', async () => {
    const targets = [await device('mom'), await device('mom', 'fcm.googleapis.com'), await device('kid')];
    const { deps, account, requests } = await setup(targets);
    expect(await send(deps, 'chores', msg)).toEqual({ ok: true, sent: 3 });
    expect(account.pushTargets).toHaveBeenCalledWith('chores', ['mom', 'kid']);
    expect(requests.map((r) => r.url).sort()).toEqual(targets.map((t) => t.endpoint).sort());
    for (const { init, url } of requests) {
      const h = init.headers as Record<string, string>;
      expect(init.method).toBe('POST');
      expect(init.redirect).toBe('manual');
      expect(h['content-encoding']).toBe('aes128gcm');
      expect(h.ttl).toBe('86400');
      expect(h.urgency).toBe('normal');
      expect(h.authorization).toMatch(/^vapid t=[^.]+\.[^.]+\.[^,]+, k=/);
      const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(h.authorization.split('t=')[1].split('.')[1])));
      expect(claims.aud).toBe(new URL(url).origin);
      // The message can't be read on the way: no part of it is in the clear.
      const body = new TextDecoder().decode(init.body as Uint8Array);
      expect(body).not.toContain('Dishes');
    }
  });

  it('checks the message again and sends nothing if it’s bad', async () => {
    const { deps, account } = await setup([await device('mom')]);
    expect(await send(deps, 'chores', { ...msg, title: '' })).toEqual({ ok: false, error: 'bad_request' });
    expect(await send(deps, 'chores', { ...msg, path: 'https://example.com/' })).toEqual({ ok: false, error: 'bad_request' });
    expect(await send(deps, 'chores', null)).toEqual({ ok: false, error: 'bad_request' });
    expect(account.pushTargets).not.toHaveBeenCalled();
  });

  it('needs the app from the binding’s props', async () => {
    const { deps, account } = await setup([await device('mom')]);
    for (const app of [undefined, '', 'Chores!', 42, 'account']) {
      expect(await send(deps, app, msg)).toEqual({ ok: false, error: 'unavailable' });
    }
    expect(account.pushTargets).not.toHaveBeenCalled();
  });

  it('is unavailable without the push key, or when Account can’t answer or says no', async () => {
    const a = await setup([await device('mom')], () => 201, { key: null });
    expect(await send(a.deps, 'chores', msg)).toEqual({ ok: false, error: 'unavailable' });
    expect(a.logs.join()).toContain('PUSH_PRIVATE_KEY');
    const b = await setup(null);
    expect(await send(b.deps, 'chores', msg)).toEqual({ ok: false, error: 'unavailable' });
    const c = await setup([]);
    c.account.pushTargets.mockRejectedValueOnce(new Error('down'));
    expect(await send(c.deps, 'chores', msg)).toEqual({ ok: false, error: 'unavailable' });
  });

  it('limits sends per app (30 a minute)', async () => {
    const { deps, account } = await setup([await device('mom')], () => 201, { appLimit: limiter(1) });
    expect(await send(deps, 'chores', msg)).toEqual({ ok: true, sent: 1 });
    expect(await send(deps, 'chores', msg)).toEqual({ ok: false, error: 'rate_limited' });
    expect(account.pushTargets).toHaveBeenCalledTimes(1);
  });

  it('skips people over their own limit, per app', async () => {
    const personLimit = limiter(1);
    const { deps } = await setup([await device('mom'), await device('mom'), await device('kid')], () => 201, { personLimit });
    expect(await send(deps, 'chores', msg)).toEqual({ ok: true, sent: 3 }); // both of mom's devices count once
    expect(await send(deps, 'chores', msg)).toEqual({ ok: true, sent: 0 });
    expect([...personLimit.keys.keys()]).toEqual(['chores\nmom', 'chores\nkid']);
  });

  it('drops devices the push service says are gone, and counts only accepted ones', async () => {
    const gone = await device('mom');
    const expired = await device('mom', 'fcm.googleapis.com');
    const busy = await device('kid', 'updates.push.services.mozilla.com');
    const fine = await device('kid');
    const status: Record<string, number> = { [gone.endpoint]: 410, [expired.endpoint]: 404, [busy.endpoint]: 429, [fine.endpoint]: 201 };
    const { deps, account, logs } = await setup([gone, expired, busy, fine], (url) => status[url]);
    expect(await send(deps, 'chores', msg)).toEqual({ ok: true, sent: 1 });
    expect(account.dropSubscriptions).toHaveBeenCalledWith('chores', expect.arrayContaining([gone.id, expired.id]));
    expect(account.dropSubscriptions.mock.calls[0][1]).toHaveLength(2);
    expect(logs.join()).toContain('answered 429');
  });

  it('never sends to a stored endpoint that isn’t a push service', async () => {
    const bad = { ...(await device('mom')), endpoint: 'https://example.com/internal' };
    const { deps, requests } = await setup([bad, await device('mom')]);
    expect(await send(deps, 'chores', msg)).toEqual({ ok: true, sent: 1 });
    expect(requests.map((r) => r.url)).not.toContain(bad.endpoint);
  });

  it('carries on past a device that fails, and sends at most 6 at a time', async () => {
    const targets = await Promise.all(Array.from({ length: 15 }, (_, i) => device(`p${i}`)));
    targets[3] = { ...targets[3], p256dh: 'AAAA' }; // a broken key: can't be encrypted for
    let open = 0;
    let most = 0;
    const { deps, logs } = await setup(targets, async () => {
      open++;
      most = Math.max(most, open);
      await new Promise((r) => setTimeout(r, 5));
      open--;
      return 201;
    });
    expect(await send(deps, 'chores', { ...msg, to: 'all' })).toEqual({ ok: true, sent: 14 });
    expect(most).toBe(6);
    expect(logs.join()).toContain('couldn’t send');
  });

  it('sends the declarative JSON, with the link on the app’s own site', async () => {
    // Decrypt what was sent with the device's private key.
    const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const target: PushTarget = { id: 's', userId: 'mom', endpoint: 'https://web.push.apple.com/x', p256dh: b64((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer), auth: b64(auth) };
    const { deps, requests } = await setup([target]);
    await send(deps, 'chores', msg);
    const text = await openBody(requests[0].init.body as Uint8Array, pair, auth);
    expect(JSON.parse(text)).toEqual({
      web_push: 8030,
      notification: { title: 'Chores', body: 'Dishes are yours tonight', navigate: 'https://chores.webecke.dev/today', tag: 'today' },
    });
  });
});

async function openBody(body: Uint8Array, receiver: CryptoKeyPair, auth: Uint8Array): Promise<string> {
  const hmac = async (key: Uint8Array, data: Uint8Array) =>
    new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data));
  const enc = new TextEncoder();
  const senderPublic = body.slice(21, 86);
  const ua = new Uint8Array((await crypto.subtle.exportKey('raw', receiver.publicKey)) as ArrayBuffer);
  const sender = await crypto.subtle.importKey('raw', senderPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: sender } as unknown as SubtleCryptoDeriveKeyAlgorithm, receiver.privateKey, 256));
  const ikm = await hmac(await hmac(auth, ecdh), new Uint8Array([...enc.encode('WebPush: info\0'), ...ua, ...senderPublic, 1]));
  const prk = await hmac(body.slice(0, 16), ikm);
  const cek = (await hmac(prk, enc.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0, 16);
  const nonce = (await hmac(prk, enc.encode('Content-Encoding: nonce\0\x01'))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(86)));
  return new TextDecoder().decode(plain.slice(0, -1));
}
