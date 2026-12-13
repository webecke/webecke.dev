export interface Env {
  DB: D1Database;
  /** This service's origin and the token issuer, e.g. https://account.webecke.dev */
  ACCOUNT_ORIGIN: string;
  /** Where an app lives, with {slug}: e.g. https://{slug}.webecke.dev */
  APP_URL_TEMPLATE: string;
  /** Domain for the signed-in hint cookie, e.g. webecke.dev ("" = don't set one). */
  HINT_COOKIE_DOMAIN: string;
  /** Comma-separated emails that become admins (and join "family") on first sign-in. */
  ADMIN_EMAILS?: string;
  /** Secrets (wrangler secret put …). */
  BETTER_AUTH_SECRET: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** Private Ed25519 JWK (JSON, with kid) that signs user tokens. `npm run keygen` makes one. */
  SIGNING_KEY: string;
  /** Optional JSON array of old *public* JWKs to keep publishing during a key rotation. */
  OLD_PUBLIC_KEYS?: string;
  /** Rate limit on apps' people searches and lookups, per person (wrangler.jsonc "ratelimits"). */
  PEOPLE_LIMIT: RateLimit;
}

const REQUIRED: (keyof Env)[] = [
  'DB', 'ACCOUNT_ORIGIN', 'APP_URL_TEMPLATE', 'BETTER_AUTH_SECRET',
  'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'SIGNING_KEY', 'PEOPLE_LIMIT',
];

/** Throws a clear error naming any missing configuration. */
export function checkEnv(env: Env): void {
  const missing = REQUIRED.filter((k) => !env[k]);
  if (missing.length) throw new Error(`account: missing configuration: ${missing.join(', ')}`);
  if (!env.APP_URL_TEMPLATE.includes('{slug}')) throw new Error('account: APP_URL_TEMPLATE must contain {slug}');
  if (env.BETTER_AUTH_SECRET.length < 32) throw new Error('account: BETTER_AUTH_SECRET must be at least 32 characters');
}

export function adminEmails(env: Env): Set<string> {
  return new Set(
    (env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** The URL of an app, from its slug. */
export function appUrl(env: Env, slug: string): string {
  return env.APP_URL_TEMPLATE.replace('{slug}', slug).replace(/\/+$/, '');
}
