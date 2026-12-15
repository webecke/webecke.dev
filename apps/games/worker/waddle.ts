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
 * House rule: anyone whose first name is Edmund ranks above everyone else on every board,
 * by their own real times and levels. Each request notes whether the person goes by
 * Edmund now (waddle_house_first holds ids only); boards rank those people first.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LIVES } from '../shared/waddle';
import { MAX_SECONDS, dailyIsOpen, playedAtFrom } from '../shared/boards';
import { MAX_LEVEL, countsForTime, parseRound, type Board, type BoardEntry, type SolveResult } from '../shared/waddle-board';
import { rankOf, readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export async function handleWaddle(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  if (!pathname.startsWith('/api/waddle/')) return fail('Not found', 404);
  // Anyone can play; only signed-in people are on the boards.
  if (!user) return fail('Sign in to see the leader birds.', 401);
  await noteHouseRule(env, user);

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
    const playedAt = playedAtFrom(body.playedAt as number | undefined, now);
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
    const me = await rankOf<TimeRow>(env.DB, times(key, false), user.id);
    if (me) Object.assign(result, { best: me.value, rank: me.rank });
    if (counted && !superPenguin) {
      const without = await rankOf<TimeRow>(env.DB, times(key, true), user.id);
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
    if (name === 'furthest') return json(await readBoard(env.DB, 'furthest', FURTHEST, user.id, entry) satisfies Board);
    if (!parseRound(name)) return fail('There’s no such board.', 404);
    const withoutSuper = searchParams.get('without') === 'super';
    const read = await readBoard(env.DB, name, times(name, withoutSuper), user.id, entry);
    return json({ ...read, ...(withoutSuper && { withoutSuper: true }) } satisfies Board);
  }

  return fail('Not found', 404);
}

/** The house rule's first name. */
export const HOUSE_FIRST_NAME = 'edmund';

/** Whether someone goes by the house rule's first name now (any case). */
export const goesByHouseName = (user: Pick<WebeckeUser, 'name'>) => (user.name ?? '').trim().split(/\s+/)[0]?.toLowerCase() === HOUSE_FIRST_NAME;

/** Keeps waddle_house_first in step with the person's name now. */
function noteHouseRule(env: Env, user: WebeckeUser) {
  const sql = goesByHouseName(user)
    ? 'insert into waddle_house_first (user_id) values (?) on conflict (user_id) do nothing'
    : 'delete from waddle_house_first where user_id = ?';
  return env.DB.prepare(sql).bind(user.id).run();
}

/** 1 for someone the house rule puts first, else 0; ranks sort by it first. `col` is the user id column. */
const house = (col: string) => `(${col} in (select user_id from waddle_house_first))`;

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

/** A round's time board: anyone the house rule puts first, then fastest first, a tie to whoever set it first. */
const times = (round: string, withoutSuper: boolean): Ranking => ({
  sql: `with best as (${bests(withoutSuper)}), ranked as (
    select user_id as userId, seconds as value, super, lives, ${house('user_id')} as houseRule,
           row_number() over (order by ${house('user_id')} desc, seconds, solved_at) as rank
    from best
  )`,
  args: [round],
});

/**
 * Who's beaten the highest level (anyone the house rule puts first above everyone), a tie to whoever got there first, with the lives left
 * on the solve that took each person there: their first solve of it (with super penguin
 * or organic, whichever came first). None for a Relaxed solve, or a level reached before
 * lives were kept.
 */
const FURTHEST: Ranking = {
  sql: `with ranked as (
    select p.user_id as userId, p.solved as value, null as super, ${house('p.user_id')} as houseRule,
           (select t.lives from waddle_times t
             where t.user_id = p.user_id and t.round = 'level:' || p.solved
             order by t.solved_at limit 1) as lives,
           row_number() over (order by ${house('p.user_id')} desc, p.solved desc, p.reached_at) as rank
    from waddle_progress p
  )`,
  args: [],
};

type TimeRow = { userId: string; value: number; super: number | null; lives: number | null; houseRule: number; rank: number };
const entry = (r: TimeRow): BoardEntry => ({
  userId: r.userId,
  value: r.value,
  rank: r.rank,
  ...(r.super === 1 && { superPenguin: true }),
  ...(r.lives !== null && { lives: r.lives }),
  ...(r.houseRule === 1 && { houseRule: true }),
});
