/**
 * One set of join codes for every game: a code belongs to one game at a time, whatever
 * kind of game it is, so one join box can take anyone anywhere.
 *
 * Three kinds of game hold codes: tables (`table_games`), Webecke Party rooms
 * (`party_rooms`) and rooms for watching a Skull King score (`skullking_rooms`), each a row per code, written when it opens and as it changes. So a code
 * is free only when no list has it in use: `codeTaken` looks in all of them before a code is
 * handed out (`openVenue`), and `whereIs` says which game has one (GET /api/codes/<code>,
 * for the front page's join box). A table keeps its code for a month after it was last
 * used, a party or score room for a day (or until its host ends it).
 *
 * Every other game plays in party rooms. Their own old code tables were dropped in
 * `migrations/0035`.
 */
import { CODE_REUSE_MS as TABLE_KEEP_MS } from '../../shared/table/online';
import { ROOM_FOR_MS as PARTY_KEEP_MS } from '../../shared/party/online';
import { ROOM_FOR_MS as SKULLKING_KEEP_MS } from '../../shared/skullking-room';
import { isCode, type CodeLookup } from '../../shared/venue';
import type { Env } from '../env';
import { fail, json } from '../http';

/** Where each kind of game keeps its codes, and how long a code stays its after it was last used. */
const LISTS: { sql: string; keepMs: number }[] = [
  { sql: `select game, updated_at as at from table_games where code = ? and updated_at > ?`, keepMs: TABLE_KEEP_MS },
  { sql: `select 'skullking' as game, updated_at as at from skullking_rooms where code = ? and updated_at > ? and ended_at is null`, keepMs: SKULLKING_KEEP_MS },
  { sql: `select 'party' as game, updated_at as at from party_rooms where code = ? and updated_at > ? and ended_at is null`, keepMs: PARTY_KEEP_MS },
];

/** The games using this code, the latest first (more than one only for codes handed out before codes were shared). */
async function holders(db: D1Database, code: string, now: Date): Promise<{ game: CodeLookup['game']; at: string }[]> {
  const results = await db.batch<{ game: CodeLookup['game']; at: string }>(LISTS.map((l) => db.prepare(l.sql).bind(code, new Date(now.getTime() - l.keepMs).toISOString())));
  return results.flatMap((r) => r.results).sort((a, b) => b.at.localeCompare(a.at));
}

/** Whether any game is using this code. */
export async function codeTaken(db: D1Database, code: string, now = new Date()): Promise<boolean> {
  return (await holders(db, code, now)).length > 0;
}

/** Which game has this code, or null. */
export async function whereIs(db: D1Database, code: string, now = new Date()): Promise<CodeLookup['game'] | null> {
  return (await holders(db, code, now))[0]?.game ?? null;
}

/** GET /api/codes/<code>: which game has this code (anyone; the join boxes ask). */
export async function handleCodes(request: Request, env: Env, now = new Date()): Promise<Response> {
  const match = new URL(request.url).pathname.match(/^\/api\/codes\/([A-Z]+)$/);
  if (!match || request.method !== 'GET') return fail('Not found', 404);
  const code = match[1]!;
  const game = isCode(code) ? await whereIs(env.DB, code, now) : null;
  if (!game) return fail('There’s no game with that code.', 404);
  return json({ code, game } satisfies CodeLookup);
}
