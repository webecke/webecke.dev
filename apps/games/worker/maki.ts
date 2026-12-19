/**
 * Maki Loop's leaderboard API, under /api/maki/. Anyone can play; progress lives on the
 * phone, and signed-in people share it here so it shows on the board, ranked by the
 * farthest level reached. Rows are keyed by user.id with no names (the page looks them up
 * with usePeople).
 *
 *   POST /api/maki/progress       { reached }: merges this phone's farthest level; returns the account's
 *   GET  /api/maki/boards/levels  the top of the board, and where you are on it
 */
import type { WebeckeUser } from '@webecke/sdk';
import { MAKI_BOARD, isLevelReached, type MakiBoard, type MakiEntry, type MakiProgress } from '../shared/maki-board';
import { readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

export async function handleMaki(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/maki/')) return fail('Not found', 404);
  if (!user) return fail('Sign in to see the leaderboard.', 401);

  if (pathname === '/api/maki/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { reached?: unknown } | null;
    if (!body || !isLevelReached(body.reached)) return bad('What’s the farthest level you’ve reached?');
    // One statement: only ever goes up, and a tie keeps when they first got there.
    // Level 1 is where everyone starts, so it isn't on the board.
    if (body.reached > 1) {
      await env.DB.prepare(
        `insert into maki_progress (user_id, level_reached, reached_at) values (?, ?, ?)
         on conflict (user_id) do update set level_reached = excluded.level_reached, reached_at = excluded.reached_at
         where excluded.level_reached > maki_progress.level_reached`,
      )
        .bind(user.id, body.reached, now.toISOString())
        .run();
    }
    const row = await env.DB.prepare('select level_reached as reached from maki_progress where user_id = ?').bind(user.id).first<{ reached: number }>();
    return json({ reached: row?.reached ?? 1 } satisfies MakiProgress);
  }

  if (pathname === `/api/maki/boards/${MAKI_BOARD}` && request.method === 'GET') {
    return json((await readBoard(env.DB, MAKI_BOARD, LEVELS, user.id, entry)) satisfies MakiBoard);
  }

  return fail('Not found', 404);
}

/** Farthest level first, a tie to whoever got there first. */
const LEVELS: Ranking = {
  sql: `with ranked as (
    select user_id as userId, level_reached as reached,
           row_number() over (order by level_reached desc, reached_at, user_id) as rank
    from maki_progress
  )`,
  args: [],
};

const entry = (r: MakiEntry): MakiEntry => ({ userId: r.userId, reached: r.reached, rank: r.rank });
