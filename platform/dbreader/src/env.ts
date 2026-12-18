import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import type { AccountRpcApi } from '@webecke/account/rpc';

/** The reader's public address. Also its OAuth issuer; the MCP endpoint is `${READER_ORIGIN}/mcp`. */
export const READER_ORIGIN = 'https://db.webecke.dev';
export const MCP_RESOURCE = `${READER_ORIGIN}/mcp`;
/** The one scope there is: read the databases you may read. */
export const SCOPE = 'db:read';

export interface Env {
  /** Account's RPC entrypoint (service binding). Only the reader's methods and people lookups are used. */
  ACCOUNT: Pick<AccountRpcApi, 'exchangeDevCode' | 'devAccess' | 'findPeople'>;
  /** The OAuth library's storage. */
  OAUTH_KV: KVNamespace;
  /** Put in env by the OAuth library for the sign-in pages. */
  OAUTH_PROVIDER: OAuthHelpers;
  /** Queries and lookups, per person (wrangler.jsonc "ratelimits"). */
  QUERY_LIMIT: RateLimit;
  /** Where people sign in, e.g. https://account.webecke.dev */
  ACCOUNT_ORIGIN: string;
  /** Secrets: a Cloudflare API token with only "D1 Read", and the account it reads. */
  D1_READ_TOKEN?: string;
  CLOUDFLARE_ACCOUNT_ID?: string;
}

/** What the reader keeps with each connection (encrypted by the OAuth library). */
export interface Props {
  userId: string;
  /** The Account sign-in the connection came from; it ends when that sign-in does. */
  sessionId: string;
}

export function isProps(value: unknown): value is Props {
  const p = value as Props | null;
  return !!p && typeof p.userId === 'string' && p.userId !== '' && typeof p.sessionId === 'string' && p.sessionId !== '';
}
