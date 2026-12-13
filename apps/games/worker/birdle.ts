/**
 * Birdle's leader birds, under /api/birdle/. Signed-in people only: rows are keyed by
 * user.id and hold no names (the page looks them up with usePeople()).
 *
 *   POST /api/birdle/results          a finished daily word: { day, guesses, seconds?, playedAt? }
 *   GET  /api/birdle/boards/<board>   "daily:<day>" or "wins": the top, and where you are
 *
 * The page sends the guesses, not the result: the server checks each one is a word
 * Birdle accepts and works out whether it was won, and in how many tries. Only the first
 * result for each day counts, and only while the day is open.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { TRIES, answerFor, outcome } from '../shared/birdle';
import { isDay, parseBirdleBoard, type BirdleBoard, type BirdleEntry, type BirdleResult } from '../shared/birdle-board';
import { GUESSES, ANSWERS } from '../shared/birdle-words';
import { BOARD_SIZE, MAX_SECONDS, PLAYED_AT_WINDOW_MS, dailyIsOpen } from '../shared/leaderboard';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const bad = (error: string) => json({ error }, 400);
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export async function handleBirdle(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!user) return json({ error: 'Sign in to see the leader birds.' }, 401);

  if (pathname === '/api/birdle/results' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isDay(body.day)) return bad('Which day’s word was it?');
    const guesses = body.guesses;
    if (!Array.isArray(guesses) || guesses.length < 1 || guesses.length > TRIES || !guesses.every((g) => typeof g === 'string' && GUESSES.has(g))) {
      return bad('Those guesses don’t look right.');
    }
    if (body.seconds !== undefined && !isInt(body.seconds, 1, MAX_SECONDS)) return bad('That time doesn’t look right.');
    if (body.playedAt !== undefined && !isInt(body.playedAt, 1, Number.MAX_SAFE_INTEGER)) return bad('When was it played?');
    const answer = answerFor(body.day, ANSWERS);
    const words = guesses as string[];
    const result = outcome(words, answer);
    // Finished, and nothing after the guess that got it.
    if (result === 'playing' || (result === 'won' && words.indexOf(answer) !== words.length - 1)) return bad('That game isn’t finished.');

    if (!dailyIsOpen(body.day, now)) return json({ counted: false, reason: 'closed' } satisfies BirdleResult);
    const at = now.toISOString();
    const played = body.playedAt as number | undefined;
    const playedAt = played !== undefined && played <= now.getTime() + 5 * 60_000 && played >= now.getTime() - PLAYED_AT_WINDOW_MS ? new Date(Math.min(played, now.getTime())).toISOString() : at;
    const { meta } = await env.DB.prepare(
      `insert into birdle_results (user_id, day, won, tries, seconds, played_at, solved_at) values (?, ?, ?, ?, ?, ?, ?)
       on conflict (user_id, day) do nothing`,
    )
      .bind(user.id, body.day, result === 'won' ? 1 : 0, words.length, body.seconds ?? null, playedAt, at)
      .run();
    const me = await dailyRank(env, body.day, user.id);
    const out: BirdleResult = meta.changes === 1 ? { counted: true } : { counted: false, reason: 'repeat' };
    if (me) out.rank = me.rank;
    return json(out);
  }

  const board = pathname.match(/^\/api\/birdle\/boards\/([^/]+)$/);
  if (board && request.method === 'GET') {
    const name = decodeURIComponent(board[1]!);
    const which = parseBirdleBoard(name);
    if (!which) return json({ error: 'There’s no such board.' }, 404);
    if (which.kind === 'wins') return json(await winsBoard(env, user.id));
    const { results } = await env.DB.prepare(`${DAILY} select * from ranked order by rank limit ?2`)
      .bind(which.day, BOARD_SIZE)
      .all<DailyRow>();
    return json({ board: name, entries: results.map(dailyEntry), me: await dailyRank(env, which.day, user.id) } satisfies BirdleBoard);
  }

  return json({ error: 'Not found' }, 404);
}

/** A day's results, ranked: winners first, fewest tries, fastest (untimed last), then first in. Binds ?1 to the day. */
const DAILY = `with ranked as (
  select user_id as userId, won, tries, seconds,
         row_number() over (order by won desc, tries, seconds is null, seconds, solved_at) as rank
  from birdle_results where day = ?1
)`;

type DailyRow = { userId: string; won: number; tries: number; seconds: number | null; rank: number };
const dailyEntry = (r: DailyRow): BirdleEntry => ({ userId: r.userId, rank: r.rank, won: r.won === 1, tries: r.tries, ...(r.seconds !== null && { seconds: r.seconds }) });

async function dailyRank(env: Env, day: string, userId: string): Promise<BirdleEntry | null> {
  const row = await env.DB.prepare(`${DAILY} select * from ranked where userId = ?2`).bind(day, userId).first<DailyRow>();
  return row ? dailyEntry(row) : null;
}

/** Everyone who's finished a daily word: most wins, then fewest tries on average, then fewest played, then first there. */
async function winsBoard(env: Env, userId: string): Promise<BirdleBoard> {
  const WINS = `with ranked as (
    select userId, wins, played, average,
           row_number() over (order by wins desc, average is null, average, played, first) as rank
    from (
      select user_id as userId, sum(won) as wins, count(*) as played,
             avg(case when won = 1 then tries end) as average, min(solved_at) as first
      from birdle_results group by user_id
    )
  )`;
  type Row = { userId: string; wins: number; played: number; average: number | null; rank: number };
  const entry = (r: Row): BirdleEntry => ({ userId: r.userId, rank: r.rank, wins: r.wins, played: r.played, ...(r.average !== null && { average: Math.round(r.average * 10) / 10 }) });
  const { results } = await env.DB.prepare(`${WINS} select * from ranked order by rank limit ?1`).bind(BOARD_SIZE).all<Row>();
  const me = await env.DB.prepare(`${WINS} select * from ranked where userId = ?1`).bind(userId).first<Row>();
  return { board: 'wins', entries: results.map(entry), me: me ? entry(me) : null };
}
