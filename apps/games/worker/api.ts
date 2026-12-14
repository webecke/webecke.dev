/**
 * Waddles' leaderboard API (the page calls them "leader birds"), under /api/waddle/.
 * Signed-in people only: rows are keyed by user.id, and the page looks names up itself
 * (usePeople), so no names or emails are stored here.
 *
 *   POST /api/waddle/solves           a finished round: records progress, and the first solve of each kind
 *   POST /api/waddle/progress         { solved }: merges this phone's progress; returns the account's
 *   GET  /api/waddle/boards/<board>   the top of a board, and where you are on it;
 *                                     ?without=super leaves out super penguin runs
 *
 * The game was called Floes, and /api/floes/… still answers the same, for pages loaded
 * before the rename.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIVES } from '../shared/waddle';
import { BOARD_SIZE, MAX_LEVEL, MAX_SECONDS, PLAYED_AT_WINDOW_MS, countsForTime, dailyIsOpen, parseRound, type Board, type BoardEntry, type SolveResult } from '../shared/leaderboard';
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
    if (body.playedAt !== undefined && !isInt(body.playedAt, 1, Number.MAX_SAFE_INTEGER)) return bad('When was it played?');

    const at = now.toISOString();
    const superPenguin = body.superPenguin === true;
    const key = body.round as string;
    // The phone's clock says when it was played; one that waited too long, or is from the
    // future, is dated when it arrives.
    const played = body.playedAt as number | undefined;
    const playedAt = played !== undefined && played <= now.getTime() + 5 * 60_000 && played >= now.getTime() - PLAYED_AT_WINDOW_MS ? new Date(Math.min(played, now.getTime())).toISOString() : at;
    const closed = round.kind === 'daily' && !dailyIsOpen(round.day, now);

    const writes: D1PreparedStatement[] = [];
    if (round.kind === 'level') writes.push(progressUpsert(env, user.id, round.level, at));
    // Only the first solve of each kind (with super penguin, or organic) is kept, whatever
    // its mode: a later one changes nothing. A closed day's puzzle can't take one at all.
    if (!closed) {
      writes.push(
        env.DB.prepare(
          `insert into waddle_times (user_id, round, super, seconds, solved_at, mode, hinted, played_at, lives) values (?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (user_id, round, super) do nothing`,
        ).bind(user.id, key, superPenguin ? 1 : 0, body.seconds, at, body.mode, body.hinted ? 1 : 0, playedAt, body.mode === 'lives' ? body.lives : null),
      );
    }
    const done = writes.length ? await env.DB.batch(writes) : [];
    const first = !closed && done[done.length - 1]!.meta.changes === 1;

    let verdict: Pick<SolveResult, 'counted' | 'reason'>;
    if (closed) verdict = { counted: false, reason: 'closed' };
    else if (!first) verdict = { counted: false, reason: 'repeat' };
    else verdict = countsForTime({ mode: body.mode, hinted: body.hinted });
    const { counted, reason } = verdict;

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
 * Each person's time on a round, as rows of (user_id, seconds, super, solved_at, lives): the
 * faster of their first solve with super penguin and their first organic one, or only
 * the organic one. A first solve that was Relaxed or hinted has no time. Binds ?1 to the
 * round.
 */
function bests(withoutSuper: boolean): string {
  return `select user_id, seconds, super, solved_at, lives from (
            select user_id, seconds, super, solved_at, lives,
                   row_number() over (partition by user_id order by seconds, solved_at) as n
            from waddle_times where round = ?1 and mode = 'lives' and hinted = 0${withoutSuper ? ' and super = 0' : ''}
          ) where n = 1`;
}

type TimeRow = { userId: string; value: number; super: number; lives: number | null };
const timeEntry = (r: TimeRow, rank: number): BoardEntry => ({
  userId: r.userId,
  value: r.value,
  rank,
  ...(r.super === 1 && { superPenguin: true }),
  ...(r.lives !== null && { lives: r.lives }),
});

async function timeRank(env: Env, round: string, userId: string, withoutSuper: boolean): Promise<BoardEntry | null> {
  const mine = await env.DB.prepare(
    `with best as (${bests(withoutSuper)})
     select b.user_id as userId, b.seconds as value, b.super, b.lives,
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
     select user_id as userId, seconds as value, super, lives from best order by seconds, solved_at limit ?2`,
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

/**
 * Lives left on the solve that took each person to their furthest level: their first
 * solve of it (with super penguin or organic, whichever came first). None for a Relaxed
 * solve, or a level reached before lives were kept. Goes in a query over waddle_progress p.
 */
const FURTHEST_LIVES = `(select t.lives from waddle_times t
    where t.user_id = p.user_id and t.round = 'level:' || p.solved
    order by t.solved_at limit 1) as lives`;

type FurthestRow = { userId: string; value: number; lives: number | null };
const furthestEntry = (r: FurthestRow, rank: number): BoardEntry => ({ userId: r.userId, value: r.value, rank, ...(r.lives !== null && { lives: r.lives }) });

async function furthest(env: Env, userId: string): Promise<Board> {
  const { results } = await env.DB.prepare(
    `select p.user_id as userId, p.solved as value, ${FURTHEST_LIVES}
     from waddle_progress p order by p.solved desc, p.reached_at limit ?`,
  )
    .bind(BOARD_SIZE)
    .all<FurthestRow>();
  const mine = await env.DB.prepare(`select p.solved, p.reached_at as at, ${FURTHEST_LIVES} from waddle_progress p where p.user_id = ?`)
    .bind(userId)
    .first<{ solved: number; at: string; lives: number | null }>();
  let me: BoardEntry | null = null;
  if (mine) {
    const ahead = await env.DB.prepare('select count(*) as n from waddle_progress where solved > ? or (solved = ? and reached_at < ?)')
      .bind(mine.solved, mine.solved, mine.at)
      .first<{ n: number }>();
    me = furthestEntry({ userId, value: mine.solved, lives: mine.lives }, (ahead?.n ?? 0) + 1);
  }
  return { board: 'furthest', entries: results.map((r, i) => furthestEntry(r, i + 1)), me };
}
