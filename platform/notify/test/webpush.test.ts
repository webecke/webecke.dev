import { describe, expect, it } from 'vitest';
import { encryptPayload, fromBase64Url, importVapidKey, MAX_PLAINTEXT, toBase64Url, VAPID_LIFETIME_SECONDS, vapidAuthorization } from '../src/webpush';

/**
 * A fixed example, made with this code and checked by decrypting it with `http_ece`
 * (the reference implementation by one of RFC 8291's authors): the browser's keys, our
 * salt and our one-off key pair, and the body that must come out. The keys are made up
 * for this test.
 */
const VECTOR = {
  text: '{"web_push":8030,"notification":{"title":"New recipe","body":"Lemon Bars","navigate":"https://recipes.example.com/r/42"}}',
  p256dh: 'BFazzJ-wXMS4l17e80OU-z5YaocqzgWjqr10Ccqo3CBqxNsxCvkm2n5NrmsKjIjoe2sTICX7P5c3aHZBPYzjVZg',
  auth: 'tyzYxFhOXVqCh5ltcjp9ng',
  salt: 'QuhwBpmYNIUdDlf3gJ7Whw',
  sender: { d: '3fFWkrzr8l3ImNmQX0e3oz5A_JklFUe95TCal6tiZko', x: 'o9zlDSWrc0h3SNaoBwAsF-L8SaSa5bobu-Mu-5LZHzg', y: 'X9AYks4e_RRjLBBMZ4bm0PzpW4ARuQ0eN_zG_veLxf0' },
  body:
    'QuhwBpmYNIUdDlf3gJ7WhwAAEABBBKPc5Q0lq3NId0jWqAcALBfi_EmkmuW6G7vjLvuS2R84X9AYks4e_RRjLBBMZ4bm0PzpW4ARuQ0eN_zG_veLxf3QR90oK81DDEn4wuq4WisntrWHkpZ2M30rqGhJBcxRh2dPjyphB_VckU-plsSxmsNMu3e7cty14_kb5PICk1KHHWgTQKJni50cdSvaZQm0Cvq7y3cPHEKsjxzhIXz--Ejhvqd9fiApKZ2E8wPfJRXg7oQ5CE788clE0dJGROAS5ZO-Uu-RFXClzN0',
};

async function senderKeys(): Promise<CryptoKeyPair> {
  const { d, x, y } = VECTOR.sender;
  const privateKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d, x, y }, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y }, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  return { privateKey, publicKey };
}

/** The receiving browser's side (RFC 8291 3.4 and RFC 8188), to check round trips. */
async function decrypt(body: Uint8Array, receiver: CryptoKeyPair, auth: Uint8Array): Promise<string> {
  const hmac = async (key: Uint8Array, data: Uint8Array) =>
    new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), data));
  const enc = new TextEncoder();
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const senderPublic = body.slice(21, 21 + idlen);
  const uaPublic = new Uint8Array((await crypto.subtle.exportKey('raw', receiver.publicKey)) as ArrayBuffer);
  const sender = await crypto.subtle.importKey('raw', senderPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: sender } as unknown as SubtleCryptoDeriveKeyAlgorithm, receiver.privateKey, 256));
  const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...uaPublic, ...senderPublic, 1]);
  const ikm = await hmac(await hmac(auth, ecdh), info);
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, enc.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0, 16);
  const nonce = (await hmac(prk, enc.encode('Content-Encoding: nonce\0\x01'))).slice(0, 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, body.slice(21 + idlen)));
  expect(plain.at(-1)).toBe(2); // the last (and only) record
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe('encryptPayload (RFC 8291)', () => {
  it('matches the example the reference implementation decrypts', async () => {
    const body = await encryptPayload(new TextEncoder().encode(VECTOR.text), fromBase64Url(VECTOR.p256dh), fromBase64Url(VECTOR.auth), {
      salt: fromBase64Url(VECTOR.salt),
      senderKeys: await senderKeys(),
    });
    expect(toBase64Url(body)).toBe(VECTOR.body);
  });

  it('writes the header: salt, a 4096-byte record size, our public key', async () => {
    const receiver = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const p256dh = new Uint8Array((await crypto.subtle.exportKey('raw', receiver.publicKey)) as ArrayBuffer);
    const body = await encryptPayload(new TextEncoder().encode('hi'), p256dh, auth);
    expect(new DataView(body.buffer).getUint32(16)).toBe(4096);
    expect(body[20]).toBe(65);
    expect(body[21]).toBe(4);
    expect(body.length).toBe(86 + 2 + 1 + 16);
    expect(await decrypt(body, receiver, auth)).toBe('hi');
  });

  it('uses a fresh salt and key for every message', async () => {
    const receiver = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const p256dh = new Uint8Array((await crypto.subtle.exportKey('raw', receiver.publicKey)) as ArrayBuffer);
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const a = await encryptPayload(new TextEncoder().encode('same'), p256dh, auth);
    const b = await encryptPayload(new TextEncoder().encode('same'), p256dh, auth);
    expect(toBase64Url(a.slice(0, 16))).not.toBe(toBase64Url(b.slice(0, 16)));
    expect(toBase64Url(a.slice(21, 86))).not.toBe(toBase64Url(b.slice(21, 86)));
  });

  it('refuses bad keys and messages too long for one record', async () => {
    const receiver = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const p256dh = new Uint8Array((await crypto.subtle.exportKey('raw', receiver.publicKey)) as ArrayBuffer);
    const auth = new Uint8Array(16);
    await expect(encryptPayload(new Uint8Array(1), p256dh.slice(1), auth)).rejects.toThrow('p256dh');
    await expect(encryptPayload(new Uint8Array(1), p256dh, new Uint8Array(15))).rejects.toThrow('auth');
    await expect(encryptPayload(new Uint8Array(MAX_PLAINTEXT + 1), p256dh, auth)).rejects.toThrow('too long');
    const body = await encryptPayload(new Uint8Array(MAX_PLAINTEXT), p256dh, auth);
    expect(body.length).toBe(4096);
  });
});

describe('VAPID (RFC 8292)', () => {
  async function newKey() {
    const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey;
    return { pair, text: JSON.stringify({ kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y }) };
  }

  it('signs a 12-hour ES256 token for the push service’s origin, as webecke.dev (never an email)', async () => {
    const { pair, text } = await newKey();
    const key = await importVapidKey(text);
    const header = await vapidAuthorization('https://web.push.apple.com/QGuQyavXut', key, 1_700_000_000);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=([A-Za-z0-9_-]+)$/.exec(header)!;
    expect(m).not.toBeNull();
    const [, h, c, sig, k] = m;
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(h)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(c)))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: 1_700_000_000 + VAPID_LIFETIME_SECONDS,
      sub: 'https://webecke.dev',
    });
    expect(VAPID_LIFETIME_SECONDS).toBeLessThanOrEqual(24 * 60 * 60);
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, fromBase64Url(sig), new TextEncoder().encode(`${h}.${c}`));
    expect(ok).toBe(true);
    // k is the uncompressed public key browsers subscribed with.
    expect(toBase64Url((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)).toBe(k);
    expect(key.publicKey).toBe(k);
  });

  it('refuses a key that isn’t a P-256 private JWK', async () => {
    await expect(importVapidKey('{"kty":"OKP","crv":"Ed25519","d":"x","x":"y"}')).rejects.toThrow('P-256');
    await expect(importVapidKey('{"kty":"EC","crv":"P-256","x":"a","y":"b"}')).rejects.toThrow('P-256');
    await expect(importVapidKey('not json')).rejects.toThrow();
  });
});
