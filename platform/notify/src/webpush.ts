/**
 * Web Push with WebCrypto only: the message encryption (RFC 8291, `aes128gcm` from
 * RFC 8188) and the VAPID header that says the message comes from us (RFC 8292).
 *
 * A subscription is the browser's: an `endpoint` URL at its push service, and two keys,
 * `p256dh` (its P-256 public key) and `auth` (a 16-byte secret). The push service can't
 * read what we send: it's encrypted for the browser alone.
 */

const enc = new TextEncoder();

export function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('not base64url');
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const raw = atob(b64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function toBase64Url(bytes: Uint8Array | ArrayBuffer): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const byte of b) s += String.fromCharCode(byte);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource));
}

/** The record size we declare. One record holds the whole message. */
export const RECORD_SIZE = 4096;
/** Push services take at most 4096 bytes of body; ours is one record: header + text + 17. */
export const MAX_PLAINTEXT = RECORD_SIZE - 86 - 17;

export interface EncryptOptions {
  /** For tests: a fixed salt (16 bytes). Random otherwise. */
  salt?: Uint8Array;
  /** For tests: a fixed sender key pair. A fresh one for every message otherwise. */
  senderKeys?: CryptoKeyPair;
}

/**
 * Encrypts `plaintext` for one browser (RFC 8291 section 3, RFC 8188 with one record):
 * a fresh ECDH key pair, a shared secret with the browser's `p256dh` key, mixed with
 * its `auth` secret, gives the content key and nonce. Returns the whole request body:
 * salt, record size, our public key, then the ciphertext.
 */
export async function encryptPayload(plaintext: Uint8Array, p256dh: Uint8Array, auth: Uint8Array, options: EncryptOptions = {}): Promise<Uint8Array> {
  if (p256dh.length !== 65 || p256dh[0] !== 0x04) throw new Error('p256dh must be an uncompressed P-256 public key');
  if (auth.length !== 16) throw new Error('auth must be 16 bytes');
  if (plaintext.length > MAX_PLAINTEXT) throw new Error('message too long to send');
  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  if (salt.length !== 16) throw new Error('salt must be 16 bytes');
  const sender = options.senderKeys ?? ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair);
  const senderPublic = new Uint8Array((await crypto.subtle.exportKey('raw', sender.publicKey)) as ArrayBuffer);

  const browserKey = await crypto.subtle.importKey('raw', p256dh as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  // `public`, as WebCrypto and workerd take it; Cloudflare's types call it `$public`.
  const ecdh = { name: 'ECDH', public: browserKey } as unknown as SubtleCryptoDeriveKeyAlgorithm;
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits(ecdh, sender.privateKey, 256));

  // RFC 8291 3.3/3.4: IKM = HKDF(auth, ecdh_secret, "WebPush: info" || 0 || ua_public || as_public, 32)
  const prkKey = await hmac(auth, ecdhSecret);
  const keyInfo = concat(enc.encode('WebPush: info\0'), p256dh, senderPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, new Uint8Array([1])));
  // RFC 8188 2.2/2.3: CEK and NONCE from HKDF(salt, IKM, …)
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, enc.encode('Content-Encoding: aes128gcm\0\x01'))).slice(0, 16);
  const nonce = (await hmac(prk, enc.encode('Content-Encoding: nonce\0\x01'))).slice(0, 12);

  // One record, so it's the last: the text, then the 0x02 delimiter (no padding).
  const record = concat(plaintext, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aesKey, record as BufferSource));

  const header = new Uint8Array(16 + 4 + 1 + senderPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = senderPublic.length;
  header.set(senderPublic, 21);
  return concat(header, ciphertext);
}

/** The push key: a P-256 private JWK (`d`, `x`, `y`), from the `PUSH_PRIVATE_KEY` secret. */
export interface VapidKey {
  privateKey: CryptoKey;
  /** The public key, uncompressed and base64url: what browsers subscribe with. */
  publicKey: string;
}

export async function importVapidKey(jwkText: string): Promise<VapidKey> {
  const jwk = JSON.parse(jwkText) as JsonWebKey;
  if (jwk.kty !== 'EC' || jwk.crv !== 'P-256' || !jwk.d || !jwk.x || !jwk.y) throw new Error('PUSH_PRIVATE_KEY must be a P-256 private JWK');
  const privateKey = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', d: jwk.d, x: jwk.x, y: jwk.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const publicKey = toBase64Url(concat(new Uint8Array([4]), fromBase64Url(jwk.x), fromBase64Url(jwk.y)));
  return { privateKey, publicKey };
}

/** Who we say we are to push services. Never a person's email. */
export const VAPID_SUBJECT = 'https://webecke.dev';
/** How long a VAPID token lasts. Push services refuse more than 24 hours. */
export const VAPID_LIFETIME_SECONDS = 12 * 60 * 60;

/**
 * The `Authorization` header for one push service (RFC 8292): an ES256 JWT for the
 * endpoint's origin, and our public key.
 */
export async function vapidAuthorization(endpoint: string, key: VapidKey, nowSeconds: number = Math.floor(Date.now() / 1000)): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = toBase64Url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = toBase64Url(enc.encode(JSON.stringify({ aud, exp: nowSeconds + VAPID_LIFETIME_SECONDS, sub: VAPID_SUBJECT })));
  const signingInput = `${header}.${claims}`;
  // WebCrypto's ECDSA signature is r || s, which is what JWS wants.
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.privateKey, enc.encode(signingInput) as BufferSource);
  return `vapid t=${signingInput}.${toBase64Url(signature)}, k=${key.publicKey}`;
}
