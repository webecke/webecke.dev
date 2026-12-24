/**
 * Ninefold's leaderboard API, under /api/ninefold/, laid out like Waddles'
 * (worker/waddle.ts) and Wordwood's (worker/wordwood.ts). Signed-in people only: rows are keyed by user.id, and the page looks
 * names up itself (usePeople), so no names or emails are stored here.
 *
 *   POST /api/ninefold/solves           a finished round: records progress, and the finish as an attempt
 *   POST /api/ninefold/progress         { solved }: merges this phone's progress; returns the furthest known
 *   GET  /api/ninefold/boards/<board>   the top of a board, and where you are on it;
 *                                       ?attempt=best ranks each person's best attempt, not only their first
 */
import type { WebeckeUser } from '@webecke/sdk';
import { MAX_SECONDS, dailyIsOpen, playedAtFrom } from '../shared/boards';
import { MAX_LEVEL } from '../shared/ninefold';
import { MAX_HINTS, MAX_MISTAKES_COUNTED, parseRound, type Attempts, type Board, type BoardEntry, type SolveResult } from '../shared/ninefold-board';
import { rankOf, readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export async function handleNinefold(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/ninefold/')) return fail('Not found', 404);
  // Anyone can play; only signed-in people are on the boards.
  if (!user) return fail('Sign in to see the leaderboards.', 401);

  if (pathname === '/api/ninefold/solves' && request.method === 'POST') return solved(request, env, user, now);

  if (pathname === '/api/ninefold/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { solved?: unknown } | null;
    if (!body || !isInt(body.solved, 0, MAX_LEVEL)) return bad('How far have you got?');
    if (body.solved > 0) await progressUpsert(env, user.id, body.solved, now.toISOString()).run();
    const row = await env.DB.prepare('select solved from ninefold_progress where user_id = ?').bind(user.id).first<{ solved: number }>();
    return json({ solved: row?.solved ?? 0 });
  }

  if (pathname.startsWith('/api/ninefold/boards/') && request.method === 'GET') {
    const name = boardName(pathname.slice('/api/ninefold/boards/'.length));
    if (name === 'furthest') return json((await readBoard(env.DB, name, FURTHEST, user.id, entry)) satisfies Board);
    if (!name || !parseRound(name)) return fail('There’s no such board.', 404);
    const attempts: Attempts = searchParams.get('attempt') === 'best' ? 'best' : 'first';
    return json((await readBoard(env.DB, name, times(name, attempts), user.id, entry)) satisfies Board);
  }

  return fail('Not found', 404);
}

async function solved(request: Request, env: Env, user: WebeckeUser, now: Date): Promise<Response> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const round = parseRound(body?.round);
  if (!body || !round) return bad('Which puzzle was it?');
  if (!isInt(body.seconds, 1, MAX_SECONDS)) return bad('That time doesn’t look right.');
  if (!isInt(body.hints, 0, MAX_HINTS)) return bad('How many hints were used?');
  if (!isInt(body.mistakes, 0, MAX_MISTAKES_COUNTED)) return bad('How many mistakes were made?');
  if (!isInt(body.playedAt, 1, Number.MAX_SAFE_INTEGER)) return bad('When was it played?');
  if (body.claimed !== undefined && body.claimed !== true) return bad('Was it claimed?');

  const key = body.round as string;
  const at = now.toISOString();
  // The phone's clock says when it was played; one that waited too long, or is from the
  // future, is dated when it arrives.
  const playedAt = playedAtFrom(body.playedAt, now);
  // The phone's finish, as the server names it: the same one sent twice gets the same id.
  const solveId = `${body.playedAt}:${body.seconds}:${body.hints}:${body.mistakes}`;
  const closed = round.kind === 'daily' && !dailyIsOpen(round.day, now);

  // Played with nobody signed in, and claimed by whoever signed in next: kept only if it
  // can't set them back, so never as a try before one they already have here. One that's
  // already kept (sent twice) isn't earlier than itself. The level still counts.
  const earlier =
    body.claimed === true &&
    !closed &&
    (await env.DB.prepare('select 1 from ninefold_solves where user_id = ? and round = ? and solve_id <> ? and played_at >= ? limit 1').bind(user.id, key, solveId, playedAt).first()) !== null;
  const kept = !closed && !earlier;

  const writes: D1PreparedStatement[] = [];
  if (round.kind === 'level') writes.push(progressUpsert(env, user.id, round.level, at));
  if (kept) {
    writes.push(
      env.DB.prepare(
        `insert into ninefold_solves (user_id, round, solve_id, seconds, hints, mistakes, played_at, solved_at) values (?, ?, ?, ?, ?, ?, ?, ?)
         on conflict (user_id, round, solve_id) do nothing`,
      ).bind(user.id, key, solveId, body.seconds, body.hints, body.mistakes, playedAt, at),
    );
  }
  if (writes.length) await env.DB.batch(writes);

  const reason = closed ? 'closed' : earlier ? 'earlier' : body.hints > 0 ? 'hinted' : undefined;
  const result: SolveResult = { counted: !reason, ...(reason && { reason }) };
  if (kept) {
    const mine = await env.DB.prepare(`with ${ATTEMPTS} select attempt from attempts where user_id = ?2 and solve_id = ?3`).bind(key, user.id, solveId).first<{ attempt: number }>();
    if (mine) result.attempt = mine.attempt;
  }
  const best = await rankOf<Row>(env.DB, times(key, 'best'), user.id);
  if (best) Object.assign(result, { best: best.value, bestAttempt: best.attempt, rank: best.rank });
  if (result.counted && result.attempt === 1) {
    const first = await rankOf<Row>(env.DB, times(key, 'first'), user.id);
    if (first) result.firstRank = first.rank;
  }
  return json(result);
}

/** Raises a person's furthest level, never lowers it; a tie keeps when they first got there. */
function progressUpsert(env: Env, userId: string, level: number, at: string) {
  return env.DB.prepare(
    `insert into ninefold_progress (user_id, solved, reached_at) values (?, ?, ?)
     on conflict (user_id) do update set solved = excluded.solved, reached_at = excluded.reached_at
     where excluded.solved > ninefold_progress.solved`,
  ).bind(userId, level, at);
}

/** A board's name from the address, or null if it can't be one. */
function boardName(part: string): string | null {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

/** Every finish of the round bound as ?1, each with its attempt number (1 for each person's first). */
const ATTEMPTS = `attempts as (
  select user_id, solve_id, seconds, hints, solved_at,
         row_number() over (partition by user_id order by played_at, solved_at, solve_id) as attempt
  from ninefold_solves where round = ?1
)`;

/**
 * A round's time board: fastest first, a tie to whoever set it first. On the first-attempt
 * board, each person's first attempt, if it got a time (no hints). On the best-attempt
 * board, that too, and also their fastest one (the earlier of two the same) when it came
 * later: up to two rows each.
 */
function times(round: string, attempts: Attempts): Ranking {
  const later = `union all
    select user_id, seconds, solved_at, attempt
    from (select *, row_number() over (partition by user_id order by seconds, attempt) as n from timed)
    where n = 1 and attempt > 1`;
  return {
    sql: `with ${ATTEMPTS}, timed as (select * from attempts where hints = 0), best as (
      select user_id, seconds, solved_at, attempt from timed where attempt = 1
      ${attempts === 'best' ? later : ''}
    ), ranked as (
      select user_id as userId, seconds as value, attempt, null as hints, null as mistakes,
             row_number() over (order by seconds, solved_at, user_id, attempt) as rank
      from best
    )`,
    args: [round],
  };
}

/**
 * Who's finished the highest level, a tie to whoever got there first, with the hints on
 * their first finish of that level (none known for one finished before the boards).
 */
const FURTHEST: Ranking = {
  sql: `with ranked as (
    select p.user_id as userId, p.solved as value, null as attempt,
           (select s.hints from ninefold_solves s
             where s.user_id = p.user_id and s.round = 'level:' || p.solved
             order by s.played_at, s.solved_at, s.solve_id limit 1) as hints,
           (select s.mistakes from ninefold_solves s
             where s.user_id = p.user_id and s.round = 'level:' || p.solved
             order by s.played_at, s.solved_at, s.solve_id limit 1) as mistakes,
           row_number() over (order by p.solved desc, p.reached_at, p.user_id) as rank
    from ninefold_progress p
  )`,
  args: [],
};

type Row = { userId: string; value: number; attempt: number | null; hints: number | null; mistakes: number | null; rank: number };
const entry = (r: Row): BoardEntry => ({
  userId: r.userId,
  value: r.value,
  rank: r.rank,
  ...(r.attempt !== null && { attempt: r.attempt }),
  ...(r.hints !== null && { hints: r.hints }),
  ...(r.mistakes !== null && { mistakes: r.mistakes }),
});
