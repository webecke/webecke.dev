/**
 * The arcade games' leaderboards: one handler for all of them, each at its own address,
 * /api/<game>/ (dash, parry, slinger, tiles, weave). Signed-in people only: rows are
 * keyed by user.id and hold no names (the page looks them up with usePeople()).
 *
 *   POST /api/<game>/scores           a finished run: { day, score, reached, seconds, playedAt? }
 *   GET  /api/<game>/boards/<board>   "daily:<day>" or "best": the top, and where you are
 *
 * The server keeps each person's best run of each game per day; a worse run that day
 * changes nothing. Runs are scored on the phone, so the server can only turn away numbers
 * no real run could reach (shared/arcade.ts, `plausible`). A day takes runs from the day
 * before to the day after, as Waddles' and Birdle's do.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { arcadePath, parseArcadeBoard, plausible, type ArcadeEntry, type ArcadeGame, type ArcadeResult } from '../shared/arcade';
import { dailyIsOpen, isDay, playedAtFrom } from '../shared/boards';
import { rankOf, readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

export async function handleArcade(game: ArcadeGame, request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!user) return fail('Sign in to see the leaderboards.', 401);

  if (pathname === `/api/${arcadePath(game)}/scores` && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    // Pages say which game in the body too: it has to be this one.
    if (!body || (body.game !== undefined && body.game !== game)) return bad('Which game was it?');
    if (!isDay(body.day)) return bad('Which day was it played?');
    const { day, score, reached, seconds } = body as { day: string; score: number; reached: number; seconds: number };
    if (!plausible(game, score, reached, seconds)) return bad('That run doesn’t look right.');
    if (body.playedAt !== undefined && !(Number.isInteger(body.playedAt) && (body.playedAt as number) > 0)) return bad('When was it played?');
    if (!dailyIsOpen(day, now)) return json({ counted: false, reason: 'closed' } satisfies ArcadeResult);

    const at = now.toISOString();
    const playedAt = playedAtFrom(body.playedAt as number | undefined, now);
    // One statement, as D1 has no transactions: the first run of the day goes in, and a
    // later one replaces it only if it scored more.
    const { meta } = await env.DB.prepare(
      `insert into ${table(game)} (user_id, game, day, score, reached, seconds, played_at, solved_at) values (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
       on conflict (user_id, game, day) do update set
         score = excluded.score, reached = excluded.reached, seconds = excluded.seconds,
         played_at = excluded.played_at, solved_at = excluded.solved_at
       where excluded.score > ${table(game)}.score`,
    )
      .bind(user.id, game, day, score, reached, seconds, playedAt, at)
      .run();
    const me = await rankOf<Row>(env.DB, ranked(game, { kind: 'daily', day }), user.id);
    const out: ArcadeResult = meta.changes === 1 ? { counted: true } : { counted: false, reason: 'lower' };
    if (me) out.rank = me.rank;
    return json(out);
  }

  const board = pathname.startsWith(`/api/${arcadePath(game)}/boards/`) ? pathname.slice(`/api/${arcadePath(game)}/boards/`.length) : null;
  if (board && !board.includes('/') && request.method === 'GET') {
    const name = decodeURIComponent(board);
    const which = parseArcadeBoard(name);
    if (!which) return fail('There’s no such board.', 404);
    return json(await readBoard(env.DB, name, ranked(game, which), user.id, entry));
  }

  return fail('Not found', 404);
}

/** Buzzy Bee, Puppy Patch, Turkey Trot and Conductor keep their runs in tables of their own (migrations/0021, 0033, 0040, 0041). */
const table = (game: ArcadeGame) => (game === 'buzzybee' ? 'buzzybee_scores' : game === 'puppatch' ? 'puppatch_scores' : game === 'turkeytrot' ? 'turkeytrot_scores' : game.startsWith('conductor-') ? 'conductor_scores' : 'arcade_scores');

type Which = { kind: 'best' } | { kind: 'daily'; day: string };
type Row = { userId: string; score: number; reached: number; seconds: number; rank: number };
const entry = (r: Row): ArcadeEntry => ({ userId: r.userId, rank: r.rank, score: r.score, reached: r.reached, seconds: r.seconds });

/**
 * A board, ranked: highest score, then furthest, then whoever got there first. "best"
 * takes each person's best day. Binds ?1 to the game (and ?2 to the day).
 */
function ranked(game: ArcadeGame, which: Which): Ranking {
  if (which.kind === 'daily') {
    return {
      sql: `with ranked as (
        select user_id as userId, score, reached, seconds,
               row_number() over (order by score desc, reached desc, solved_at) as rank
        from ${table(game)} where game = ?1 and day = ?2
      )`,
      args: [game, which.day],
    };
  }
  return {
    sql: `with best as (
        select user_id, score, reached, seconds, solved_at,
               row_number() over (partition by user_id order by score desc, reached desc, solved_at) as n
        from ${table(game)} where game = ?1
      ), ranked as (
        select user_id as userId, score, reached, seconds,
               row_number() over (order by score desc, reached desc, solved_at) as rank
        from best where n = 1
      )`,
    args: [game],
  };
}
