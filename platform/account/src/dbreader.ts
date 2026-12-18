/**
 * Account's side of the database reader (db.webecke.dev), the Claude connector that
 * lets developers read app databases. See docs/platform-spec.md ("Database reader").
 *
 * - Who may use it: admins, and people in the `dev` group.
 * - What they may read: the databases of the apps they can open (the usual access rule:
 *   public apps, their groups' apps, grants); admins read every app and Account's own.
 * - Sign-in: the reader sends people through /authorize?app=db like an app's gate does,
 *   then swaps the one-time code here (exchangeDevCode). Every later call is re-checked
 *   against the same Account sign-in (devAccess), so signing out, or leaving `dev`,
 *   cuts the reader off.
 */
import type { AppConfig } from '@webecke/sdk';
import { canAccess } from '@webecke/sdk/access';
import type { Deps } from './app';
import { consumeTicket, loadSubject, loadUser, sessionIsLive, type Subject } from './data';
import type { DevAccess } from './rpc-types';

/** The reader's name at /authorize, and its subdomain. Reserved, so no app can take it. */
export const DB_READER_SLUG = 'db';
/** The group that may use the reader (admins may too). */
export const DEV_GROUP = 'dev';

/** What /authorize signs people in to for the reader. Not an app: never on "your apps" or behind the gate. */
export const DB_READER: AppConfig = { slug: DB_READER_SLUG, name: 'the database reader', access: [DEV_GROUP] };

/** May this person use the database reader at all? */
export function canUseDbReader(subject: Pick<Subject, 'isAdmin' | 'groups'>): boolean {
  return subject.isAdmin || subject.groups.includes(DEV_GROUP);
}

const nowOf = (deps: Deps) => (deps.now ?? Date.now)();

function isId(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= 128;
}

/** What this person may read now, or null if they may not use the reader. */
async function accessFor(deps: Deps, userId: string, sessionId: string): Promise<DevAccess | null> {
  const user = await loadUser(deps.env.DB, userId);
  if (!user) return null;
  const subject = await loadSubject(deps.env.DB, user);
  if (!canUseDbReader(subject)) return null;
  return {
    userId: user.id,
    sessionId,
    name: (user.name || 'Someone').slice(0, 100),
    isAdmin: subject.isAdmin,
    // Admins can open every app, so they read every app's database.
    apps: deps.registry.apps.filter((app) => canAccess(subject, app)).map((app) => app.slug).sort(),
    accountDb: subject.isAdmin,
  };
}

/**
 * Swaps a one-time code from /authorize?app=db for who signed in and what they may
 * read. Once only, within a minute, and only a code made for the reader: an app's code
 * doesn't work here, and the reader's code doesn't work at exchangeCode.
 */
export async function exchangeDevCode(deps: Deps, code: unknown): Promise<DevAccess | null> {
  if (typeof code !== 'string') return null;
  const now = nowOf(deps);
  const ticket = await consumeTicket(deps.env.DB, 'code', code, DB_READER_SLUG, now);
  if (!ticket?.userId || !ticket.sessionId) return null;
  if (!(await sessionIsLive(deps.env.DB, ticket.sessionId, ticket.userId, now))) return null;
  return accessFor(deps, ticket.userId, ticket.sessionId);
}

/**
 * What the person behind a reader connection may read now: null once the Account sign-in
 * it came from has ended (signed out or expired), isn't theirs, or they've left `dev`.
 * The reader asks before its calls (caching the answer for at most a minute).
 */
export async function devAccess(deps: Deps, sessionId: unknown, userId: unknown): Promise<DevAccess | null> {
  if (!isId(sessionId) || !isId(userId)) return null;
  if (!(await sessionIsLive(deps.env.DB, sessionId, userId, nowOf(deps)))) return null;
  return accessFor(deps, userId, sessionId);
}
