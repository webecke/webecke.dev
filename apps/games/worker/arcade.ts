/**
 * The arcade games' leader birds, under /api/arcade/. Signed-in people only: rows are
 * keyed by user.id and hold no names (the page looks them up with usePeople()).
 *
 *   POST /api/arcade/scores                  a finished run: { game, day, score, reached, seconds, playedAt? }
 *   GET  /api/arcade/boards/<game>/<board>   "daily:<day>" or "best": the top, and where you are
 *
 * The server keeps each person's best run of each game per day; a worse run that day
 * changes nothing. Runs are scored on the phone, so the server can only turn away numbers
 * no real run could reach (shared/arcade.ts, `plausible`). A day takes runs from the day
 * before to the day after, as Waddles' and Birdle's do.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { isArcadeGame, parseArcadeBoard, plausible, type ArcadeBoard, type ArcadeEntry, type ArcadeResult } from '../shared/arcade';
import { isDay } from '../shared/birdle-board';
import { BOARD_SIZE, PLAYED_AT_WINDOW_MS, dailyIsOpen } from '../shared/leaderboard';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const bad = (error: string) => json({ error }, 400);

export async function handleArcade(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!user) return json({ error: 'Sign in to see the leader birds.' }, 401);

  if (pathname === '/api/arcade/scores' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isArcadeGame(body.game)) return bad('Which game was it?');
    if (!isDay(body.day)) return bad('Which day was it played?');
    const { game, day, score, reached, seconds } = body as { game: typeof body.game; day: string; score: number; reached: number; seconds: number };
    if (!plausible(game, score, reached, seconds)) return bad('That run doesn’t look right.');
    if (body.playedAt !== undefined && !(Number.isInteger(body.playedAt) && (body.playedAt as number) > 0)) return bad('When was it played?');
    if (!dailyIsOpen(day, now)) return json({ counted: false, reason: 'closed' } satisfies ArcadeResult);

    const at = now.toISOString();
    const played = body.playedAt as number | undefined;
    const playedAt = played !== undefined && played <= now.getTime() + 5 * 60_000 && played >= now.getTime() - PLAYED_AT_WINDOW_MS ? new Date(Math.min(played, now.getTime())).toISOString() : at;
    // One statement, as D1 has no transactions: the first run of the day goes in, and a
    // later one replaces it only if it scored more.
    const { meta } = await env.DB.prepare(
      `insert into arcade_scores (user_id, game, day, score, reached, seconds, played_at, solved_at) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       on conflict (user_id, game, day) do update set
         score = excluded.score, reached = excluded.reached, seconds = excluded.seconds,
         played_at = excluded.played_at, solved_at = excluded.solved_at
       where excluded.score > arcade_scores.score`,
    )
      .bind(user.id, game, day, score, reached, seconds, playedAt, at)
      .run();
    const me = await rankOf(env, game, { kind: 'daily', day }, user.id);
    const out: ArcadeResult = meta.changes === 1 ? { counted: true } : { counted: false, reason: 'lower' };
    if (me) out.rank = me.rank;
    return json(out);
  }

  const board = pathname.match(/^\/api\/arcade\/boards\/([^/]+)\/([^/]+)$/);
  if (board && request.method === 'GET') {
    const game = board[1]!;
    const name = decodeURIComponent(board[2]!);
    const which = parseArcadeBoard(name);
    if (!isArcadeGame(game) || !which) return json({ error: 'There’s no such board.' }, 404);
    const { sql, args } = ranked(game, which);
    const { results } = await env.DB.prepare(`${sql} select * from ranked order by rank limit ?${args.length + 1}`)
      .bind(...args, BOARD_SIZE)
      .all<Row>();
    return json({ board: name, entries: results.map(entry), me: await rankOf(env, game, which, user.id) } satisfies ArcadeBoard);
  }

  return json({ error: 'Not found' }, 404);
}

type Which = { kind: 'best' } | { kind: 'daily'; day: string };
type Row = { userId: string; score: number; reached: number; seconds: number; rank: number };
const entry = (r: Row): ArcadeEntry => ({ userId: r.userId, rank: r.rank, score: r.score, reached: r.reached, seconds: r.seconds });

/**
 * A board, ranked: highest score, then furthest, then whoever got there first. "best"
 * takes each person's best day. Binds ?1 to the game (and ?2 to the day).
 */
function ranked(game: string, which: Which): { sql: string; args: string[] } {
  if (which.kind === 'daily') {
    return {
      sql: `with ranked as (
        select user_id as userId, score, reached, seconds,
               row_number() over (order by score desc, reached desc, solved_at) as rank
        from arcade_scores where game = ?1 and day = ?2
      )`,
      args: [game, which.day],
    };
  }
  return {
    sql: `with best as (
        select user_id, score, reached, seconds, solved_at,
               row_number() over (partition by user_id order by score desc, reached desc, solved_at) as n
        from arcade_scores where game = ?1
      ), ranked as (
        select user_id as userId, score, reached, seconds,
               row_number() over (order by score desc, reached desc, solved_at) as rank
        from best where n = 1
      )`,
    args: [game],
  };
}

async function rankOf(env: Env, game: string, which: Which, userId: string): Promise<ArcadeEntry | null> {
  const { sql, args } = ranked(game, which);
  const row = await env.DB.prepare(`${sql} select * from ranked where userId = ?${args.length + 1}`)
    .bind(...args, userId)
    .first<Row>();
  return row ? entry(row) : null;
}
