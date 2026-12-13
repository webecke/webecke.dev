/**
 * Waddles' leaderboard API (the page calls them "leader birds"), under /api/waddle/.
 * Signed-in people only: rows are keyed by user.id, and the page looks names up itself
 * (usePeople), so no names or emails are stored here.
 *
 *   POST /api/waddle/solves           a finished round: records progress and best time
 *   POST /api/waddle/progress         { solved }: merges this phone's progress; returns the account's
 *   GET  /api/waddle/boards/<board>   the top of a board, and where you are on it;
 *                                     ?without=super leaves out super penguin runs
 *
 * The game was called Floes, and /api/floes/… still answers the same, for pages loaded
 * before the rename.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIVES } from '../shared/waddle';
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
  const url = new URL(request.url);
  const { searchParams } = url;
  // The game was Floes: a page loaded before the rename still calls /api/floes/.
  const pathname = url.pathname.replace(/^\/api\/floes\//, '/api/waddle/');
  if (!pathname.startsWith('/api/waddle/')) return json({ error: 'Not found' }, 404);
  // Anyone can play; only signed-in people are on the boards.
  if (!user) return json({ error: 'Sign in to see the leader birds.' }, 401);

  if (pathname === '/api/waddle/solves' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const round = parseRound(body?.round);
    if (!body || !round) return bad('Which puzzle was it?');
    if (!isInt(body.seconds, 1, MAX_SECONDS)) return bad('That time doesn’t look right.');
    if (body.mode !== 'lives' && body.mode !== 'relaxed') return bad('Which mode was it?');
    if (typeof body.hinted !== 'boolean') return bad('Was a hint used?');
    if (body.superPenguin !== undefined && typeof body.superPenguin !== 'boolean') return bad('Was super penguin on?');
    if (body.mode === 'lives' && !isInt(body.lives, 1, LIVES)) return bad('That needs at least one life left.');

    const at = now.toISOString();
    const superPenguin = body.superPenguin === true;
    const key = body.round as string;
    let verdict: Pick<SolveResult, 'counted' | 'reason'> = countsForTime({ mode: body.mode, hinted: body.hinted });
    if (verdict.counted && round.kind === 'daily' && !dailyIsOpen(round.day, now)) verdict = { counted: false, reason: 'closed' };
    const { counted, reason } = verdict;

    const writes: D1PreparedStatement[] = [];
    if (round.kind === 'level') writes.push(progressUpsert(env, user.id, round.level, at));
    if (counted) {
      // Keeps the faster time, with and without super penguin apart; a tie keeps the earlier one.
      writes.push(
        env.DB.prepare(
          `insert into waddle_times (user_id, round, super, seconds, solved_at) values (?, ?, ?, ?, ?)
           on conflict (user_id, round, super) do update set seconds = excluded.seconds, solved_at = excluded.solved_at
           where excluded.seconds < waddle_times.seconds`,
        ).bind(user.id, key, superPenguin ? 1 : 0, body.seconds, at),
      );
    }
    if (writes.length) await env.DB.batch(writes);

    const result: SolveResult = { counted, ...(reason && { reason }), solved: await solvedBy(env, user.id) };
    const me = await timeRank(env, key, user.id, false);
    if (me) Object.assign(result, { best: me.value, rank: me.rank });
    if (counted && !superPenguin) {
      const without = await timeRank(env, key, user.id, true);
      if (without) result.rankWithout = without.rank;
    }
    return json(result);
  }

  if (pathname === '/api/waddle/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { solved?: unknown } | null;
    if (!body || !isInt(body.solved, 0, MAX_LEVEL)) return bad('How far have you got?');
    if (body.solved > 0) await progressUpsert(env, user.id, body.solved, now.toISOString()).run();
    return json({ solved: await solvedBy(env, user.id) });
  }

  const board = pathname.match(/^\/api\/waddle\/boards\/([^/]+)$/);
  if (board && request.method === 'GET') {
    const name = decodeURIComponent(board[1]!);
    if (name === 'furthest') return json(await furthest(env, user.id));
    if (!parseRound(name)) return json({ error: 'There’s no such board.' }, 404);
    return json(await times(env, name, user.id, searchParams.get('without') === 'super'));
  }

  return json({ error: 'Not found' }, 404);
}

/** Raises a person's furthest level, never lowers it; a tie keeps when they first got there. */
function progressUpsert(env: Env, userId: string, solved: number, at: string) {
  return env.DB.prepare(
    `insert into waddle_progress (user_id, solved, reached_at) values (?, ?, ?)
     on conflict (user_id) do update set solved = excluded.solved, reached_at = excluded.reached_at
     where excluded.solved > waddle_progress.solved`,
  ).bind(userId, solved, at);
}

async function solvedBy(env: Env, userId: string): Promise<number> {
  const row = await env.DB.prepare('select solved from waddle_progress where user_id = ?').bind(userId).first<{ solved: number }>();
  return row?.solved ?? 0;
}

/**
 * Each person's best time on a round, as rows of (user_id, seconds, super, solved_at):
 * their fastest of every run, or only of runs without super penguin. Binds ?1 to the round.
 */
function bests(withoutSuper: boolean): string {
  return `select user_id, seconds, super, solved_at from (
            select user_id, seconds, super, solved_at,
                   row_number() over (partition by user_id order by seconds, solved_at) as n
            from waddle_times where round = ?1${withoutSuper ? ' and super = 0' : ''}
          ) where n = 1`;
}

type TimeRow = { userId: string; value: number; super: number };
const timeEntry = (r: TimeRow, rank: number): BoardEntry => ({ userId: r.userId, value: r.value, rank, ...(r.super === 1 && { superPenguin: true }) });

async function timeRank(env: Env, round: string, userId: string, withoutSuper: boolean): Promise<BoardEntry | null> {
  const mine = await env.DB.prepare(
    `with best as (${bests(withoutSuper)})
     select b.user_id as userId, b.seconds as value, b.super,
            (select count(*) from best o where o.seconds < b.seconds or (o.seconds = b.seconds and o.solved_at < b.solved_at)) + 1 as rank
     from best b where b.user_id = ?2`,
  )
    .bind(round, userId)
    .first<TimeRow & { rank: number }>();
  return mine ? timeEntry(mine, mine.rank) : null;
}

async function times(env: Env, round: string, userId: string, withoutSuper: boolean): Promise<Board> {
  const { results } = await env.DB.prepare(
    `with best as (${bests(withoutSuper)})
     select user_id as userId, seconds as value, super from best order by seconds, solved_at limit ?2`,
  )
    .bind(round, BOARD_SIZE)
    .all<TimeRow>();
  return {
    board: round,
    ...(withoutSuper && { withoutSuper: true }),
    entries: results.map((r, i) => timeEntry(r, i + 1)),
    me: await timeRank(env, round, userId, withoutSuper),
  };
}

async function furthest(env: Env, userId: string): Promise<Board> {
  const { results } = await env.DB.prepare('select user_id as userId, solved as value from waddle_progress order by solved desc, reached_at limit ?')
    .bind(BOARD_SIZE)
    .all<{ userId: string; value: number }>();
  const mine = await env.DB.prepare('select solved, reached_at as at from waddle_progress where user_id = ?').bind(userId).first<{ solved: number; at: string }>();
  let me: BoardEntry | null = null;
  if (mine) {
    const ahead = await env.DB.prepare('select count(*) as n from waddle_progress where solved > ? or (solved = ? and reached_at < ?)')
      .bind(mine.solved, mine.solved, mine.at)
      .first<{ n: number }>();
    me = { userId, value: mine.solved, rank: (ahead?.n ?? 0) + 1 };
  }
  return { board: 'furthest', entries: results.map((r, i) => ({ ...r, rank: i + 1 })), me };
}
