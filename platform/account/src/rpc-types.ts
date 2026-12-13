/**
 * What the gate can ask the account service over its service binding
 * (entrypoint "AccountRPC"). These methods are not reachable from the internet.
 */
import type { WebeckePerson, WebeckeUser } from '@webecke/sdk';

/** An app's people search (by name, or an exact email) or lookup (by id). */
export type PeopleRequest = { query: string } | { ids: string[] };

export type FindPeopleResult =
  | { ok: true; people: WebeckePerson[] }
  /**
   * signed_out: the sign-in behind the pass has ended, or they can't open the app.
   * bad_request: not a search or lookup Account takes (too short, too many ids, …).
   * rate_limited: too many searches; try again in a minute.
   */
  | { ok: false; error: 'signed_out' | 'bad_request' | 'rate_limited' };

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
   * A fresh token for one the gate holds, with the person's current groups. Null if
   * the sign-in behind it (`sid`) has ended (signed out or expired), isn't this
   * person's, or they no longer have access to the app: the gate then drops the pass.
   * Throws if Account can't answer; the gate keeps the current pass then.
   */
  refreshPass(sessionId: string, userId: string, app: string): Promise<ExchangeResult | null>;
  /**
   * A single-use ticket that lets the browser end its account session at
   * account.webecke.dev/logout?ticket=…, then return to `returnPath` on the app.
   * The gate calls this only for a same-site POST to /_webecke/logout.
   */
  createLogoutTicket(app: string, returnPath: string): Promise<string | null>;
  /**
   * People this person may see from this app (see src/people.ts): a search or a lookup.
   * The gate calls it for GET /_webecke/people, with the pass's sign-in and person.
   * Throws if Account can't answer.
   */
  findPeople(sessionId: string, userId: string, app: string, request: PeopleRequest): Promise<FindPeopleResult>;
}
