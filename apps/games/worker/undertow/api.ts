/**
 * Undertow's API, under /api/undertow/: only GET records, your record (signed in).
 *
 * Undertow plays in Webecke Party rooms (shared/undertow/activity.ts), which write each
 * finished dive's records (undertow_records). Its own lobby, and its games under
 * /api/undertow/games, are gone; old links forward to wherever their code is now
 * (src/components/CodeForward.tsx).
 */
import type { WebeckeUser } from '@webecke/sdk';
import type { UndertowRecord } from '../../shared/undertow/online';
import type { Env } from '../env';
import { fail, json } from '../http';

export async function handleUndertow(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/undertow/records' && request.method === 'GET') {
    if (!user) return fail('Sign in to see your record.', 401);
    return json(await record(env, user.id));
  }
  return fail('Not found', 404);
}

async function record(env: Env, userId: string): Promise<UndertowRecord> {
  const rows = await env.DB.prepare(
    `select role, count(*) as played, sum(won) as won, sum(survived) as survived
     from undertow_records where user_id = ? group by role`,
  )
    .bind(userId)
    .all<{ role: string; played: number; won: number; survived: number }>();
  const out: UndertowRecord = { played: 0, won: 0, survived: 0, asDiver: { played: 0, won: 0 }, asMimic: { played: 0, won: 0 } };
  for (const r of rows.results) {
    const side = r.role === 'mimic' ? out.asMimic : r.role === 'diver' ? out.asDiver : null;
    if (!side) continue;
    side.played += r.played;
    side.won += r.won;
    out.played += r.played;
    out.won += r.won;
    out.survived += r.survived;
  }
  return out;
}
