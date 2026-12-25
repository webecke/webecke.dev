/**
 * Waddles' leaderboard API (the page calls them "leader birds"), under /api/waddle/.
 * Signed-in people only: rows are keyed by user.id, and the page looks names up itself
 * (usePeople), so no names or emails are stored here.
 *
 *   POST /api/waddle/solves           a finished round: records progress, and the solve as an attempt
 *   POST /api/waddle/progress         { solved, wipe }: merges this phone's progress; returns the account's
 *   GET  /api/waddle/boards/<board>   the top of a board, and where you are on it;
 *                                     ?attempt=best ranks each person's best attempt, not their first;
 *                                     ?without=super leaves out super penguin runs
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIVES } from '../shared/waddle';
import { MAX_SECONDS, dailyIsOpen, playedAtFrom } from '../shared/boards';
import { MAX_LEVEL, countsForTime, parseRound, type Attempts, type Board, type BoardEntry, type SolveResult } from '../shared/waddle-board';
import { levelWiped, solvedAfterWipes } from '../shared/waddle-save';
import { rankOf, readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export async function handleWaddle(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/waddle/')) return fail('Not found', 404);
  // Anyone can play; only signed-in people are on the boards.
  if (!user) return fail('Sign in to see the leader birds.', 401);

  if (pathname === '/api/waddle/solves' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const round = parseRound(body?.round);
    if (!body || !round) return bad('Which puzzle was it?');
    if (!isInt(body.seconds, 1, MAX_SECONDS)) return bad('That time doesn’t look right.');
    if (body.mode !== 'lives' && body.mode !== 'relaxed') return bad('Which mode was it?');
    if (typeof body.hinted !== 'boolean') return bad('Was a hint used?');
    if (body.superPenguin !== undefined && typeof body.superPenguin !== 'boolean') return bad('Was super penguin on?');
    // Supers Penguin (shown where the penguins go) was taken out, with its times. A page
    // from before still sends it; refused for good, so the phone drops the solve.
    if (body.supersPenguin !== undefined && body.supersPenguin !== false) return bad('Supers Penguin solves don’t go on the leader bird.');
    if (body.mode === 'lives' && !isInt(body.lives, 1, LIVES)) return bad('That needs at least one life left.');
    if (body.playedAt !== undefined && !isInt(body.playedAt, 1, Number.MAX_SAFE_INTEGER)) return bad('When was it played?');
    if (body.claimed !== undefined && body.claimed !== true) return bad('Was it claimed?');
    if (body.wipe !== undefined && typeof body.wipe !== 'string') return bad('Which boards was it played on?');
    // A level whose boards changed after it was played (a wipe), or a page from before the
    // wipe: the board it was solved on is gone, and so are its times. Refused for good, so
    // the phone drops it.
    if (round.kind === 'level' && levelWiped(round.level, body.wipe)) return bad('That level has a new board now. Play it again to get on the leader bird.');

    const at = now.toISOString();
    const superPenguin = body.superPenguin === true;
    const key = body.round as string;
    // The phone's clock says when it was played; one that waited too long, or is from the
    // future, is dated when it arrives.
    const playedAt = playedAtFrom(body.playedAt as number | undefined, now);
    const closed = round.kind === 'daily' && !dailyIsOpen(round.day, now);

    // Played with nobody signed in, and claimed by whoever signed in next: kept only if
    // it can't set them back, so never as a try before one they already have here (it
    // would become their first try, or move the rest along). The level still counts.
    const earlier =
      body.claimed === true &&
      !closed &&
      (await env.DB.prepare('select 1 from waddle_solves where user_id = ? and round = ? and coalesce(played_at, solved_at) >= ? limit 1')
        .bind(user.id, key, playedAt)
        .first()) !== null;
    const skip = closed || earlier;

    const writes: D1PreparedStatement[] = [];
    if (round.kind === 'level') writes.push(progressUpsert(env, user.id, round.level, at));
    // Every solve is an attempt, whatever its mode. The same solve sent again (its answer
    // lost on the way back) has the same id and changes nothing. A closed day's puzzle
    // takes none.
    const solveId = solveIdFor(body, superPenguin);
    if (!skip) {
      writes.push(
        env.DB.prepare(
          `insert into waddle_solves (user_id, round, solve_id, super, seconds, mode, hinted, lives, played_at, solved_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (user_id, round, solve_id) do nothing`,
        ).bind(user.id, key, solveId, superPenguin ? 1 : 0, body.seconds, body.mode, body.hinted ? 1 : 0, body.mode === 'lives' ? body.lives : null, playedAt, at),
      );
    }
    if (writes.length) await env.DB.batch(writes);

    const { counted, reason } = closed
      ? { counted: false, reason: 'closed' as const }
      : earlier
        ? { counted: false, reason: 'earlier' as const }
        : countsForTime({ mode: body.mode, hinted: body.hinted });
    const result: SolveResult = { counted, ...(reason && { reason }), solved: await solvedBy(env, user.id) };
    if (!skip) {
      const mine = await env.DB.prepare(`with ${ATTEMPTS} select attempt from attempts where user_id = ?2 and solve_id = ?3`)
        .bind(key, user.id, solveId)
        .first<{ attempt: number }>();
      if (mine) result.attempt = mine.attempt;
    }
    const me = await rankOf<TimeRow>(env.DB, times(key, 'best', false), user.id);
    if (me) Object.assign(result, { best: me.value, bestAttempt: me.attempt, rank: me.rank });
    if (counted && !superPenguin) {
      const without = await rankOf<TimeRow>(env.DB, times(key, 'best', true), user.id);
      if (without) result.rankWithout = without.rank;
    }
    if (counted && result.attempt === 1) {
      const first = await rankOf<TimeRow>(env.DB, times(key, 'first', false), user.id);
      if (first) result.firstRank = first.rank;
    }
    return json(result);
  }

  if (pathname === '/api/waddle/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { solved?: unknown; wipe?: unknown } | null;
    if (!body || !isInt(body.solved, 0, MAX_LEVEL)) return bad('How far have you got?');
    // A page from before a wipe still counts what it solved on the old boards: only as far
    // as the wipe took everyone back to.
    const solved = solvedAfterWipes(body.solved, body.wipe);
    if (solved > 0) await progressUpsert(env, user.id, solved, now.toISOString()).run();
    return json({ solved: await solvedBy(env, user.id) });
  }

  const board = pathname.match(/^\/api\/waddle\/boards\/([^/]+)$/);
  if (board && request.method === 'GET') {
    const name = decodeURIComponent(board[1]!);
    if (name === 'furthest') return json(await readBoard(env.DB, 'furthest', FURTHEST, user.id, entry) satisfies Board);
    if (!parseRound(name)) return fail('There’s no such board.', 404);
    const withoutSuper = searchParams.get('without') === 'super';
    const best = searchParams.get('attempt') === 'best';
    const read = await readBoard(env.DB, name, times(name, best ? 'best' : 'first', withoutSuper), user.id, entry);
    return json({ ...read, ...(withoutSuper && { withoutSuper: true }), ...(best && { best: true }) } satisfies Board);
  }

  return fail('Not found', 404);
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
 * The phone's solve, as the server names it: the same solve sent twice gets the same id.
 * Pages send when it was played (ms), which is all but unique on its own; a page too old
 * to say gets one from the rest of the report.
 */
function solveIdFor(body: Record<string, unknown>, superPenguin: boolean): string {
  const sup = superPenguin ? 1 : 0;
  if (body.playedAt !== undefined) return `${body.playedAt}:${body.seconds}:${sup}`;
  return `none:${body.seconds}:${body.mode}:${body.hinted ? 1 : 0}:${body.mode === 'lives' ? body.lives : ''}:${sup}`;
}

/** The order of a person's attempts: when the phone says each was played, then when it arrived. FURTHEST spells it out too. */
const ATTEMPT_ORDER = 'coalesce(played_at, solved_at), solved_at, solve_id';

/** Every solve of the round bound as ?1, each with its attempt number (1 for each person's first). */
const ATTEMPTS = `attempts as (
  select user_id, solve_id, seconds, super, lives, mode, hinted, solved_at,
         row_number() over (partition by user_id order by ${ATTEMPT_ORDER}) as attempt
  from waddle_solves where round = ?1
)`;

/**
 * The times on a round's board, as rows of (user_id, seconds, super, lives,
 * solved_at, attempt). On the first-attempt board, each person's first attempt, if it got
 * a time. On the best-attempt board, that too, and also their fastest attempt (the earlier
 * of two the same) when it came later: up to two rows each. Only 3-lives solves without a
 * hint have a time; `withoutSuper` counts only organic ones, so a first attempt with super
 * penguin isn't on an organic board.
 */
function bests(attempts: Attempts, withoutSuper: boolean): string {
  const timed = `timed as (select * from attempts where mode = 'lives' and hinted = 0${withoutSuper ? ' and super = 0' : ''})`;
  const firsts = 'select user_id, seconds, super, lives, solved_at, attempt from timed where attempt = 1';
  if (attempts === 'first') return `${ATTEMPTS}, ${timed}, best as (${firsts})`;
  return `${ATTEMPTS}, ${timed}, best as (
    ${firsts}
    union all
    select user_id, seconds, super, lives, solved_at, attempt
    from (select *, row_number() over (partition by user_id order by seconds, attempt) as n from timed)
    where n = 1 and attempt > 1
  )`;
}

/** A round's time board: fastest first, a tie to whoever set it first. */
const times = (round: string, attempts: Attempts, withoutSuper: boolean): Ranking => ({
  sql: `with ${bests(attempts, withoutSuper)}, ranked as (
    select user_id as userId, seconds as value, super, lives, attempt,
           row_number() over (order by seconds, solved_at) as rank
    from best
  )`,
  args: [round],
});

/**
 * Who's beaten the highest level, a tie to whoever got there first, with the lives left
 * on the solve that took each person there: their first attempt at it. None for a Relaxed
 * solve, or a level reached before lives were kept.
 */
const FURTHEST: Ranking = {
  sql: `with ranked as (
    select p.user_id as userId, p.solved as value, null as super, null as attempt,
           (select t.lives from waddle_solves t
             where t.user_id = p.user_id and t.round = 'level:' || p.solved
             order by coalesce(t.played_at, t.solved_at), t.solved_at, t.solve_id limit 1) as lives,
           row_number() over (order by p.solved desc, p.reached_at) as rank
    from waddle_progress p
  )`,
  args: [],
};

type TimeRow = { userId: string; value: number; super: number | null; lives: number | null; attempt: number | null; rank: number };
const entry = (r: TimeRow): BoardEntry => ({
  userId: r.userId,
  value: r.value,
  rank: r.rank,
  ...(r.super === 1 && { superPenguin: true }),
  ...(r.lives !== null && { lives: r.lives }),
  ...(r.attempt !== null && { attempt: r.attempt }),
});
