import type { JWK } from 'jose';
import { generateSigningKey, localKeys, signUserToken, type SignOptions } from '../src/token';
import type { WebeckeUser } from '../src/types';

export const ISSUER = 'https://account.webecke.test';

export const mom: WebeckeUser = {
  id: 'usr_mom',
  email: 'mom@example.com',
  name: 'Mom',
  picture: 'https://example.com/mom.png',
  groups: ['family'],
  role: 'member',
};

export async function setupKeys(kid = 'k1') {
  const { privateJwk, publicJwk } = await generateSigningKey(kid);
  const jwks = { keys: [publicJwk] };
  return {
    privateJwk,
    publicJwk,
    jwks,
    keys: localKeys(jwks),
    sign: (user: WebeckeUser = mom, opts: Partial<SignOptions> = {}) =>
      signUserToken(user, { issuer: ISSUER, audience: 'recipes', privateKey: privateJwk, ...opts }),
  };
}

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** Build a token by hand (for forgeries: alg none, wrong alg, tampering). */
export function rawToken(header: object, payload: object, signature = ''): string {
  return `${enc(header)}.${enc(payload)}.${signature}`;
}

export function basePayload(overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: ISSUER, aud: 'recipes', sub: mom.id, iat: now, exp: now + 600,
    email: mom.email, name: mom.name, picture: mom.picture, groups: mom.groups, role: mom.role,
    ...overrides,
  };
}

export type { JWK };
