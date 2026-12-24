/**
 * Star Slice's leaderboard API, under /api/starslice/. Anyone can play; progress lives on
 * the phone, and signed-in people share it here so it shows on the board. Rows are keyed
 * by user.id with no names (the page looks them up with usePeople).
 *
 *   POST /api/starslice/progress       { done }: merges this phone's levels finished; returns the account's
 *   GET  /api/starslice/boards/levels  the top of the board, and where you are on it
 */
import type { WebeckeUser } from '@webecke/sdk';
import { STARSLICE_BOARD, isLevelsDone, type StarsliceBoard, type StarsliceEntry, type StarsliceProgress } from '../shared/starslice/board';
import { readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

export async function handleStarslice(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/starslice/')) return fail('Not found', 404);
  if (!user) return fail('Sign in to see the leaderboard.', 401);

  if (pathname === '/api/starslice/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { done?: unknown } | null;
    if (!body || !isLevelsDone(body.done)) return bad('How many levels have you finished?');
    // Only ever goes up, and a tie keeps when they first got there.
    // Counts up to 100 stay in the old table. Counts past 100 go in the new table,
    // so the old table and its rows are left as they are.
    if (body.done > 0 && body.done <= 100) {
      await env.DB.prepare(
        `insert into starslice_progress (user_id, levels_done, reached_at) values (?, ?, ?)
         on conflict (user_id) do update set levels_done = excluded.levels_done, reached_at = excluded.reached_at
         where excluded.levels_done > starslice_progress.levels_done`,
      )
        .bind(user.id, body.done, now.toISOString())
        .run();
    } else if (body.done > 100) {
      await env.DB.prepare(
        `insert into starslice_progress_far (user_id, levels_done, reached_at) values (?, ?, ?)
         on conflict (user_id) do update set levels_done = excluded.levels_done, reached_at = excluded.reached_at
         where excluded.levels_done > starslice_progress_far.levels_done`,
      )
        .bind(user.id, body.done, now.toISOString())
        .run();
    }
    const row = await env.DB.prepare(
      `select max(done) as done from (
         select levels_done as done from starslice_progress where user_id = ?
         union all
         select levels_done as done from starslice_progress_far where user_id = ?
       )`,
    )
      .bind(user.id, user.id)
      .first<{ done: number | null }>();
    return json({ done: row?.done ?? 0 } satisfies StarsliceProgress);
  }

  if (pathname === `/api/starslice/boards/${STARSLICE_BOARD}` && request.method === 'GET') {
    return json((await readBoard(env.DB, STARSLICE_BOARD, LEVELS, user.id, entry)) satisfies StarsliceBoard);
  }

  return fail('Not found', 404);
}

/** Most levels finished first, a tie to whoever got there first. */
const LEVELS: Ranking = {
  sql: `with combined as (
    select user_id, levels_done, reached_at from starslice_progress
    where user_id not in (select user_id from starslice_progress_far)
    union all
    select user_id, levels_done, reached_at from starslice_progress_far
  ),
  ranked as (
    select user_id as userId, levels_done as done,
           row_number() over (order by levels_done desc, reached_at, user_id) as rank
    from combined
  )`,
  args: [],
};

const entry = (r: StarsliceEntry): StarsliceEntry => ({ userId: r.userId, done: r.done, rank: r.rank });
