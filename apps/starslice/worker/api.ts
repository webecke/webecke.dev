/**
 * Progress for the signed-in person, and the family leaderboard.
 * Rows are keyed by user.id. Names and emails are not stored.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LEVEL_COUNT } from '../shared/levels';
import type { Leader, Leaderboard, Progress } from '../shared/progress';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

/**
 * One statement. levels_done becomes the higher of the old value and this level,
 * and updated_at moves only when that number actually goes up.
 */
export const SAVE_PROGRESS_SQL = `
insert into progress (user_id, levels_done, updated_at)
values (?, ?, ?)
on conflict(user_id) do update set
  updated_at = case
    when excluded.levels_done > progress.levels_done then excluded.updated_at
    else progress.updated_at
  end,
  levels_done = max(progress.levels_done, excluded.levels_done)
returning levels_done as levelsDone
`.trim();

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  if (!user) return json({ error: 'Sign in first.' }, 401);
  const { pathname } = new URL(request.url);

  if (pathname === '/api/progress' && request.method === 'GET') {
    const row = await env.DB.prepare('select levels_done as levelsDone from progress where user_id = ?')
      .bind(user.id)
      .first<{ levelsDone: number }>();
    const body: Progress = { levelsDone: row?.levelsDone ?? 0 };
    return json(body);
  }

  if (pathname === '/api/progress' && request.method === 'POST') {
    const payload = await request.json().catch(() => null);
    const level = (payload as { level?: unknown } | null)?.level;
    if (typeof level !== 'number' || !Number.isInteger(level) || level < 1 || level > LEVEL_COUNT) {
      return json({ error: `Pick a whole level from 1 to ${LEVEL_COUNT}.` }, 400);
    }
    const current = await env.DB.prepare('select levels_done as levelsDone from progress where user_id = ?')
      .bind(user.id)
      .first<{ levelsDone: number }>();
    const done = current?.levelsDone ?? 0;
    if (level > done + 1) return json({ error: 'Finish the earlier levels first.' }, 400);
    const saved = await env.DB.prepare(SAVE_PROGRESS_SQL)
      .bind(user.id, level, new Date().toISOString())
      .first<{ levelsDone: number }>();
    if (!saved) return json({ error: 'Could not save that level.' }, 500);
    const body: Progress = { levelsDone: saved.levelsDone };
    return json(body);
  }

  if (pathname === '/api/leaderboard' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      `select user_id as userId, levels_done as levelsDone
       from progress
       order by levels_done desc, updated_at asc
       limit 25`,
    ).all<Leader>();
    const body: Leaderboard = { leaders: results };
    return json(body);
  }

  return json({ error: 'Not found' }, 404);
}
