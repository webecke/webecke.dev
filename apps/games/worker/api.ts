/**
 * Floes' leaderboard API, under /api/floes/. Signed-in people only: rows are keyed by
 * user.id, and the page looks names up itself (usePeople), so no names or emails are
 * stored here.
 *
 *   POST /api/floes/solves            a finished round: records progress and best time
 *   POST /api/floes/progress          { solved }: merges this phone's progress; returns the account's
 *   GET  /api/floes/boards/<board>    the top of a board, and where you are on it
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIVES } from '../shared/floes';
import { BOARD_SIZE, MAX_LEVEL, MAX_SECONDS, countsForTime, dailyIsOpen, parseRound, type Board, type BoardEntry, type SolveResult } from '../shared/leaderboard';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const bad = (error: string) => json({ error }, 400);

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/floes/')) return json({ error: 'Not found' }, 404);
  // Anyone can play; only signed-in people are on the boards.
  if (!user) return json({ error: 'Sign in to see the leaderboards.' }, 401);

  if (pathname === '/api/floes/solves' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const round = parseRound(body?.round);
    if (!body || !round) return bad('Which puzzle was it?');
    if (!isInt(body.seconds, 1, MAX_SECONDS)) return bad('That time doesn’t look right.');
    if (body.mode !== 'lives' && body.mode !== 'relaxed') return bad('Which mode was it?');
    if (typeof body.hinted !== 'boolean') return bad('Was a hint used?');
    if (body.superPenguin !== undefined && typeof body.superPenguin !== 'boolean') return bad('Was super penguin on?');
    if (body.mode === 'lives' && !isInt(body.lives, 1, LIVES)) return bad('That needs at least one life left.');

    const at = now.toISOString();
    const key = body.round as string;
    let verdict: Pick<SolveResult, 'counted' | 'reason'> = countsForTime({ mode: body.mode, hinted: body.hinted, superPenguin: body.superPenguin === true });
    if (verdict.counted && round.kind === 'daily' && !dailyIsOpen(round.day, now)) verdict = { counted: false, reason: 'closed' };
    const { counted, reason } = verdict;

    const writes: D1PreparedStatement[] = [];
    if (round.kind === 'level') writes.push(progressUpsert(env, user.id, round.level, at));
    if (counted) {
      // Keeps the faster time; a tie keeps the earlier one.
      writes.push(
        env.DB.prepare(
          `insert into floes_times (user_id, round, seconds, solved_at) values (?, ?, ?, ?)
           on conflict (user_id, round) do update set seconds = excluded.seconds, solved_at = excluded.solved_at
           where excluded.seconds < floes_times.seconds`,
        ).bind(user.id, key, body.seconds, at),
      );
    }
    if (writes.length) await env.DB.batch(writes);

    const result: SolveResult = { counted, ...(reason && { reason }), solved: await solvedBy(env, user.id) };
    const me = await timeRank(env, key, user.id);
    if (me) Object.assign(result, { best: me.value, rank: me.rank });
    return json(result);
  }

  if (pathname === '/api/floes/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { solved?: unknown } | null;
    if (!body || !isInt(body.solved, 0, MAX_LEVEL)) return bad('How far have you got?');
    if (body.solved > 0) await progressUpsert(env, user.id, body.solved, now.toISOString()).run();
    return json({ solved: await solvedBy(env, user.id) });
  }

  const board = pathname.match(/^\/api\/floes\/boards\/([^/]+)$/);
  if (board && request.method === 'GET') {
    const name = decodeURIComponent(board[1]!);
    if (name === 'furthest') return json(await furthest(env, user.id));
    if (!parseRound(name)) return json({ error: 'There’s no such board.' }, 404);
    return json(await times(env, name, user.id));
  }

  return json({ error: 'Not found' }, 404);
}

/** Raises a person's furthest level, never lowers it; a tie keeps when they first got there. */
function progressUpsert(env: Env, userId: string, solved: number, at: string) {
  return env.DB.prepare(
    `insert into floes_progress (user_id, solved, reached_at) values (?, ?, ?)
     on conflict (user_id) do update set solved = excluded.solved, reached_at = excluded.reached_at
     where excluded.solved > floes_progress.solved`,
  ).bind(userId, solved, at);
}

async function solvedBy(env: Env, userId: string): Promise<number> {
  const row = await env.DB.prepare('select solved from floes_progress where user_id = ?').bind(userId).first<{ solved: number }>();
  return row?.solved ?? 0;
}

async function timeRank(env: Env, round: string, userId: string): Promise<BoardEntry | null> {
  const mine = await env.DB.prepare('select seconds, solved_at as at from floes_times where round = ? and user_id = ?')
    .bind(round, userId)
    .first<{ seconds: number; at: string }>();
  if (!mine) return null;
  const ahead = await env.DB.prepare('select count(*) as n from floes_times where round = ? and (seconds < ? or (seconds = ? and solved_at < ?))')
    .bind(round, mine.seconds, mine.seconds, mine.at)
    .first<{ n: number }>();
  return { userId, value: mine.seconds, rank: (ahead?.n ?? 0) + 1 };
}

async function times(env: Env, round: string, userId: string): Promise<Board> {
  const { results } = await env.DB.prepare('select user_id as userId, seconds as value from floes_times where round = ? order by seconds, solved_at limit ?')
    .bind(round, BOARD_SIZE)
    .all<{ userId: string; value: number }>();
  return { board: round, entries: results.map((r, i) => ({ ...r, rank: i + 1 })), me: await timeRank(env, round, userId) };
}

async function furthest(env: Env, userId: string): Promise<Board> {
  const { results } = await env.DB.prepare('select user_id as userId, solved as value from floes_progress order by solved desc, reached_at limit ?')
    .bind(BOARD_SIZE)
    .all<{ userId: string; value: number }>();
  const mine = await env.DB.prepare('select solved, reached_at as at from floes_progress where user_id = ?').bind(userId).first<{ solved: number; at: string }>();
  let me: BoardEntry | null = null;
  if (mine) {
    const ahead = await env.DB.prepare('select count(*) as n from floes_progress where solved > ? or (solved = ? and reached_at < ?)')
      .bind(mine.solved, mine.solved, mine.at)
      .first<{ n: number }>();
    me = { userId, value: mine.solved, rank: (ahead?.n ?? 0) + 1 };
  }
  return { board: 'furthest', entries: results.map((r, i) => ({ ...r, rank: i + 1 })), me };
}
