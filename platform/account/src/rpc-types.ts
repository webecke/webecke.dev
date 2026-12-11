/**
 * What the gate can ask the account service over its service binding
 * (entrypoint "AccountRPC"). These methods are not reachable from the internet.
 */
import type { WebeckeUser } from '@webecke/sdk';

export interface ExchangeResult {
  /** Signed user token for this app (aud = slug). */
  token: string;
  /** Token expiry, seconds since the epoch. */
  expiresAt: number;
  user: WebeckeUser;
}

export interface AccountRpcApi {
  /**
   * Swap a one-time login code (from /authorize's redirect to the app's
   * /_webecke/callback) for a user token. Null if the code is unknown, used,
   * expired, for another app, or the person no longer has access.
   */
  exchangeCode(code: string, app: string): Promise<ExchangeResult | null>;
  /**
   * A single-use ticket that lets the browser end its account session at
   * account.webecke.dev/logout?ticket=…, then return to `returnPath` on the app.
   * The gate calls this only for a same-site POST to /_webecke/logout.
   */
  createLogoutTicket(app: string, returnPath: string): Promise<string | null>;
}
