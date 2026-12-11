import { publicJwkOf } from '@webecke/sdk/token';
import type { JWK } from 'jose';
import type { Env } from './env';

let cached: { raw: string; key: JWK } | null = null;

/** The private signing key from SIGNING_KEY, checked once per isolate. */
export function signingKey(env: Env): JWK {
  if (cached && cached.raw === env.SIGNING_KEY) return cached.key;
  let key: JWK;
  try {
    key = JSON.parse(env.SIGNING_KEY) as JWK;
  } catch {
    throw new Error('account: SIGNING_KEY is not valid JSON');
  }
  if (key.kty !== 'OKP' || key.crv !== 'Ed25519' || !key.d || !key.x || !key.kid) {
    throw new Error('account: SIGNING_KEY must be a private Ed25519 JWK with a kid (run `npm run keygen`)');
  }
  cached = { raw: env.SIGNING_KEY, key };
  return key;
}

/** The public keys apps and the gate verify against. Never includes a private part. */
export function publicJwks(env: Env): { keys: JWK[] } {
  const current = publicJwkOf(signingKey(env));
  let old: JWK[] = [];
  if (env.OLD_PUBLIC_KEYS) {
    try {
      old = (JSON.parse(env.OLD_PUBLIC_KEYS) as JWK[]).map(publicJwkOf);
    } catch {
      throw new Error('account: OLD_PUBLIC_KEYS is not a JSON array of JWKs');
    }
  }
  const keys = [current, ...old.filter((k) => k.kid && k.kid !== current.kid)];
  return { keys: keys.map((k) => ({ ...k, use: 'sig', alg: 'Ed25519' })) };
}
