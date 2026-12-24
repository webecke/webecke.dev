/**
 * Profiles and people search.
 *
 * Each person picks the name apps show (or keeps their Google name) and whether people
 * outside their groups can find them. Apps search and look people up through the gate
 * (GET /_webecke/people), which asks Account over RPC (`findPeople` in app.ts).
 *
 * Who you can find from an app:
 * - never yourself in a search, and only people who can open that app;
 * - people who are public, or share a group with you (private people).
 * A lookup by id follows the same visibility rule, but not the "can open the app" one,
 * so an app can still show the name of someone who has since lost access.
 * Results carry an id, a name and a goat, never an email.
 */
import type { AppConfig, WebeckePerson } from '@webecke/sdk';
import { PEOPLE_MAX_IDS, PEOPLE_MAX_QUERY, PEOPLE_MAX_RESULTS, PEOPLE_MIN_QUERY } from '@webecke/sdk';
import { appAccess } from '@webecke/sdk/access';
import { avatarOf, avatarUrl } from './avatars';
import type { PeopleRequest } from './rpc-types';

export const VISIBILITIES = ['public', 'private'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/** A stored value as a Visibility. Anything unexpected counts as private. */
export function visibilityOf(stored: unknown): Visibility {
  return stored === 'public' ? 'public' : 'private';
}

export function isVisibility(value: unknown): value is Visibility {
  return value === 'public' || value === 'private';
}

export const MAX_DISPLAY_NAME = 60;

/**
 * A display name from the profile form: trimmed, inner whitespace collapsed. Empty means
 * "use my Google name" (null). Undefined if it's too long or has control or invisible
 * formatting characters (which could reorder or hide text where apps show it). The
 * joiners inside emoji like 👨‍👩‍👧 are fine.
 */
export function cleanDisplayName(input: unknown): string | null | undefined {
  if (typeof input !== 'string') return undefined;
  const name = input.replace(/\s+/gu, ' ').trim();
  if (name === '') return null;
  if ([...name].length > MAX_DISPLAY_NAME) return undefined;
  if (/[\p{Cc}\p{Co}\u2028\u2029]|(?![\u200C\u200D])\p{Cf}/u.test(name)) return undefined;
  return name;
}

/** Saves the parts of someone's profile given; returns whether it was saved. */
export async function saveProfile(
  db: D1Database,
  userId: string,
  change: { displayName?: string | null; visibility?: Visibility },
): Promise<boolean> {
  const sets: string[] = [];
  const params: (string | null)[] = [];
  if ('displayName' in change) {
    if (change.displayName !== null && cleanDisplayName(change.displayName) !== change.displayName) return false;
    sets.push('"displayName" = ?');
    params.push(change.displayName ?? null);
  }
  if ('visibility' in change) {
    if (!isVisibility(change.visibility)) return false;
    sets.push('"visibility" = ?');
    params.push(change.visibility);
  }
  if (!sets.length) return false;
  const { meta } = await db.prepare(`update "user" set ${sets.join(', ')} where "id" = ?`).bind(...params, userId).run();
  return meta.changes === 1;
}

// ---------- search and lookup ----------

/** A request from the gate, checked; null if it's malformed. */
export function parsePeopleRequest(raw: unknown): PeopleRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { query?: unknown; ids?: unknown };
  if ('query' in r && 'ids' in r) return null;
  if (typeof r.query === 'string') {
    const query = r.query.replace(/\s+/gu, ' ').trim();
    if (query.length > PEOPLE_MAX_QUERY) return null;
    if (!query.includes('@') && query.length < PEOPLE_MIN_QUERY) return null;
    return { query };
  }
  if (Array.isArray(r.ids)) {
    if (r.ids.length === 0 || r.ids.length > PEOPLE_MAX_IDS) return null;
    if (!r.ids.every((id) => typeof id === 'string' && id.length > 0 && id.length <= 128)) return null;
    return { ids: [...new Set(r.ids as string[])] };
  }
  return null;
}

/** The name everyone sees, in SQL: the chosen one, or else the Google name. */
const NAME = `coalesce(nullif(u."displayName", ''), nullif(u."name", ''))`;

/** Can `me` see this person: themself, someone public, or someone sharing a group with them. */
const VISIBLE = `(u."id" = ? or u."visibility" = 'public' or exists (
  select 1 from "user_groups" mine join "user_groups" theirs on theirs."groupName" = mine."groupName"
  where mine."userId" = ? and theirs."userId" = u."id"))`;

/** Can this person open the app (the same rule as canAccess in @webecke/sdk/access). */
export function canOpen(app: Pick<AppConfig, 'slug' | 'access'>): { sql: string; params: string[] } {
  const access = appAccess(app);
  if (access === 'public') return { sql: '1', params: [] };
  const inGroup = access.length
    ? ` or exists (select 1 from "user_groups" g where g."userId" = u."id" and g."groupName" in (${access.map(() => '?').join(', ')}))`
    : '';
  return {
    sql: `(u."isAdmin" = 1 or exists (select 1 from "grants" gr where gr."userId" = u."id" and gr."app" = ?)${inGroup})`,
    params: [app.slug, ...access],
  };
}

const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * People `meId` may see from this app: a search by name (or an exact email address), or a
 * lookup by id. The caller has already checked that `meId` is signed in and can open the app.
 */
export async function findPeople(
  db: D1Database,
  accountOrigin: string,
  meId: string,
  app: Pick<AppConfig, 'slug' | 'access'>,
  request: PeopleRequest,
): Promise<WebeckePerson[]> {
  let sql: string;
  let params: unknown[];
  if ('ids' in request) {
    sql = `select u."id", ${NAME} as "name", u."avatar" from "user" u
      where u."id" in (${request.ids.map(() => '?').join(', ')}) and ${VISIBLE}`;
    params = [...request.ids, meId, meId];
  } else {
    const open = canOpen(app);
    const byEmail = request.query.includes('@');
    sql = `select u."id", ${NAME} as "name", u."avatar" from "user" u
      where u."id" <> ? and ${VISIBLE} and ${open.sql}
        and ${byEmail ? `lower(u."email") = ?` : `${NAME} like ? escape '\\'`}
      order by ${NAME} collate nocase, u."id"
      limit ${PEOPLE_MAX_RESULTS}`;
    params = [meId, meId, meId, ...open.params, byEmail ? request.query.toLowerCase() : `%${likeEscape(request.query)}%`];
  }
  const { results } = await db.prepare(sql).bind(...params).all<{ id: string; name: string | null; avatar: unknown }>();
  return (results ?? []).map((r) => ({
    id: r.id,
    name: (r.name ?? 'Someone').slice(0, 100),
    picture: avatarUrl(accountOrigin, avatarOf(r.id, r.avatar)),
  }));
}
