/**
 * One set of join codes for every game: a code belongs to one game at a time, whatever
 * kind of game it is, so one join box can take anyone anywhere.
 *
 * Each kind of game keeps its own list of codes in the database (its own row per code,
 * written when it opens and as it changes), and its Durable Objects are found by code
 * in their own namespace. So a code is free only when none of those lists has it in use:
 * `codeTaken` looks in all of them before a code is handed out (`openVenue`), and
 * `whereIs` says which game has one (GET /api/codes/<code>, for the front page's join
 * box). A code is in use as long as its own game says: a month for a table, two days for
 * Mafia, Undertow and Tuned In, a day for a Webecke Party room, Goat Royale, Rang Riot, Bannerfall and Sol & Nox.
 */
import { CODE_REUSE_MS as MAFIA_KEEP_MS } from '../../shared/mafia/online';
import { GAME_FOR_MS as RANGRIOT_KEEP_MS } from '../../shared/rangriot/online';
import { GAME_FOR_MS } from '../../shared/royale-online';
import { GAME_FOR_MS as BANNERFALL_KEEP_MS } from '../../shared/bannerfall/online';
import { GAME_FOR_MS as SOLNOX_KEEP_MS } from '../../shared/solnox/online';
import { CODE_REUSE_MS as TABLE_KEEP_MS } from '../../shared/table/online';
import { CODE_REUSE_MS as UNDERTOW_KEEP_MS } from '../../shared/undertow/online';
import { CODE_REUSE_MS as TUNED_KEEP_MS } from '../../shared/tuned/online';
import { ROOM_FOR_MS as PARTY_KEEP_MS } from '../../shared/party/online';
import { isCode, type CodeLookup } from '../../shared/venue';
import type { Env } from '../env';
import { fail, json } from '../http';

/** Where each kind of game keeps its codes, and how long a code stays its after it was last used. */
const LISTS: { sql: string; keepMs: number }[] = [
  { sql: `select game, updated_at as at from table_games where code = ? and updated_at > ?`, keepMs: TABLE_KEEP_MS },
  { sql: `select 'mafia' as game, updated_at as at from mafia_games where code = ? and updated_at > ?`, keepMs: MAFIA_KEEP_MS },
  { sql: `select 'undertow' as game, updated_at as at from undertow_games where code = ? and updated_at > ?`, keepMs: UNDERTOW_KEEP_MS },
  { sql: `select 'tuned' as game, updated_at as at from tuned_games where code = ? and updated_at > ?`, keepMs: TUNED_KEEP_MS },
  { sql: `select 'royale' as game, created_at as at from royale_games where code = ? and created_at > ?`, keepMs: GAME_FOR_MS },
  { sql: `select 'rangriot' as game, created_at as at from rangriot_games where code = ? and created_at > ?`, keepMs: RANGRIOT_KEEP_MS },
  { sql: `select 'bannerfall' as game, created_at as at from bannerfall_games where code = ? and created_at > ?`, keepMs: BANNERFALL_KEEP_MS },
  { sql: `select 'solnox' as game, created_at as at from solnox_games where code = ? and created_at > ?`, keepMs: SOLNOX_KEEP_MS },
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
