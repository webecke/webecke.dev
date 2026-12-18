/**
 * What the person behind a connection may read now, from Account (devAccess). Asked before
 * a connection's calls and kept for at most a minute, like the gate's pass re-check, so
 * signing out of Account, or leaving `dev` or an app's group, reaches the reader that fast.
 */
import type { DevAccess } from '@webecke/account/rpc';
import type { Env, Props } from './env';

export const ACCESS_RECHECK_MS = 60_000;

const cache = new Map<string, { at: number; access: DevAccess | null }>();

/** For tests. */
export function clearAccessCache(): void {
  cache.clear();
}

/**
 * The person's current access, or null if the connection must stop (their sign-in ended, or
 * they may no longer use the reader). Throws if Account can't answer.
 */
export async function currentAccess(env: Pick<Env, 'ACCOUNT'>, props: Props, now = Date.now()): Promise<DevAccess | null> {
  const key = `${props.userId}\n${props.sessionId}`;
  const hit = cache.get(key);
  if (hit && now - hit.at < ACCESS_RECHECK_MS && now >= hit.at) return hit.access;
  const access = await env.ACCOUNT.devAccess(props.sessionId, props.userId);
  // Only trust an answer about this person and this sign-in.
  const ok = access && access.userId === props.userId && access.sessionId === props.sessionId ? access : null;
  if (cache.size > 1000) cache.clear();
  cache.set(key, { at: now, access: ok });
  return ok;
}

/** The databases a person may read, by the name tools take: app slugs, and "account" for admins. */
export function readableDatabases(access: DevAccess): string[] {
  return access.accountDb ? [...access.apps, ACCOUNT_DB] : [...access.apps];
}

/** The tool name for Account's own database. Not a valid app slug (it's reserved), so it can't clash. */
export const ACCOUNT_DB = 'account';

/**
 * Account's tables no one reads through the reader: sign-ins (Better Auth's session,
 * account and verification tables hold session tokens and Google's tokens) and one-time
 * login codes.
 */
export const BLOCKED_ACCOUNT_TABLES = ['session', 'account', 'verification', 'auth_tickets'] as const;

/** The D1 database behind a name the tools take. */
export function d1Name(database: string): string {
  return database === ACCOUNT_DB ? 'webecke-account' : `webecke-app-${database}`;
}
