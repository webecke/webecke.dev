/**
 * What the gate and the database reader can ask the account service over their service
 * bindings (entrypoint "AccountRPC"). These methods are not reachable from the internet.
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
  /** The Account sign-in the token came from (its `sid`). */
  sessionId: string | null;
  /**
   * What the gate shows `renewPass` to get the next token. For the gate only: it must
   * never reach the app. Null if the token names no sign-in.
   */
  renewal: { token: string; expiresAt: number } | null;
}

/**
 * Who is using the database reader (db.webecke.dev) and what they may read, from the
 * Account sign-in (`sessionId`) behind their connection. See src/dbreader.ts.
 */
export interface DevAccess {
  userId: string;
  sessionId: string;
  /** The name everyone sees (never an email). */
  name: string;
  isAdmin: boolean;
  /** Slugs of the apps whose databases they may read: the apps they can open. */
  apps: string[];
  /** Whether they may read Account's own database (admins only). */
  accountDb: boolean;
}

export interface AccountRpcApi {
  /**
   * Swap a one-time login code (from /authorize's redirect to the app's
   * /_webecke/callback) for a user token. Null if the code is unknown, used,
   * expired, for another app, or the person no longer has access.
   */
  exchangeCode(code: string, app: string): Promise<ExchangeResult | null>;
  /**
   * A fresh token (and renewal) for a renewal the gate holds, with the person's current
   * groups, whether or not the token before it has expired. Null if the renewal is
   * expired, forged or another app's, the sign-in behind it has ended (signed out or
   * expired), or they no longer have access to the app: the gate then drops both.
   * Throws if Account can't answer; the gate keeps what it has then.
   */
  renewPass(renewal: string, app: string): Promise<ExchangeResult | null>;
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
  /**
   * The database reader: swap a one-time code from /authorize?app=db for who signed in
   * and what they may read. Null if the code is unknown, used, expired, not the reader's,
   * or the person may not use the reader.
   */
  exchangeDevCode(code: string): Promise<DevAccess | null>;
  /**
   * The database reader: what this person may read now. Null once the sign-in behind the
   * connection has ended, isn't theirs, or they may no longer use the reader.
   */
  devAccess(sessionId: string, userId: string): Promise<DevAccess | null>;
}
