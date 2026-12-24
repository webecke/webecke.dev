/**
 * Mafia's API, under /api/mafia/:
 *
 * - GET  records              your record (signed in)
 *
 * Mafia plays in Webecke Party rooms (shared/mafia/activity.ts), and the room writes each
 * finished game's records (mafia_records). Its old lobby (games/…, mafia_games) is gone:
 * an old code's link forwards to wherever the code is now (src/components/CodeForward.tsx).
 */
import type { WebeckeUser } from '@webecke/sdk';
import type { MafiaRecord } from '../../shared/mafia/online';
import { isRoleId, type RoleId, type Team } from '../../shared/mafia/roles';
import type { Env } from '../env';
import { fail, json } from '../http';

export async function handleMafia(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (pathname === '/api/mafia/records' && request.method === 'GET') {
    if (!user) return fail('Sign in to see your record.', 401);
    return json(await record(env, user.id));
  }
  return fail('Not found', 404);
}

async function record(env: Env, userId: string): Promise<MafiaRecord> {
  const rows = await env.DB.prepare(
    `select role, team, count(*) as played, sum(won) as won, sum(survived) as survived
     from mafia_records where user_id = ? group by role, team`,
  )
    .bind(userId)
    .all<{ role: string; team: Team; played: number; won: number; survived: number }>();
  const out: MafiaRecord = {
    played: 0,
    won: 0,
    survived: 0,
    bySide: { town: { played: 0, won: 0 }, mafia: { played: 0, won: 0 }, neutral: { played: 0, won: 0 } },
    byRole: [],
  };
  for (const r of rows.results) {
    if (!isRoleId(r.role)) continue;
    out.played += r.played;
    out.won += r.won;
    out.survived += r.survived;
    out.bySide[r.team].played += r.played;
    out.bySide[r.team].won += r.won;
    out.byRole.push({ role: r.role as RoleId, played: r.played, won: r.won });
  }
  out.byRole.sort((a, b) => b.played - a.played || b.won - a.won);
  return out;
}
