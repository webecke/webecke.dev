/**
 * Birdle's leaderboards, under /api/birdle/. Signed-in people only: rows are keyed by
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
import { parseBirdleBoard, type BirdleEntry, type BirdleResult } from '../shared/birdle-board';
import { GUESSES, ANSWERS } from '../shared/birdle-words';
import { MAX_SECONDS, dailyIsOpen, isDay, playedAtFrom } from '../shared/boards';
import { rankOf, readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';
const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export async function handleBirdle(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!user) return fail('Sign in to see the leader birds.', 401);

  if (pathname === '/api/birdle/results' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isDay(body.day)) return bad('Which day’s word was it?');
    const guesses = body.guesses;
    if (!Array.isArray(guesses) || guesses.length < 1 || guesses.length > TRIES || !guesses.every((g) => typeof g === 'string' && GUESSES.has(g))) {
      return bad('Those guesses don’t look right.');
    }
    if (body.seconds !== undefined && !isInt(body.seconds, 1, MAX_SECONDS)) return bad('That time doesn’t look right.');
    if (body.playedAt !== undefined && !isInt(body.playedAt, 1, Number.MAX_SAFE_INTEGER)) return bad('When was it played?');
    if (body.claimed !== undefined && body.claimed !== true) return bad('Was it claimed?');
    const answer = answerFor(body.day, ANSWERS);
    const words = guesses as string[];
    const result = outcome(words, answer);
    // Finished, and nothing after the guess that got it.
    if (result === 'playing' || (result === 'won' && words.indexOf(answer) !== words.length - 1)) return bad('That game isn’t finished.');

    if (!dailyIsOpen(body.day, now)) return json({ counted: false, reason: 'closed' } satisfies BirdleResult);
    // Played signed out and claimed by whoever signed in next: a loss would only set them
    // back (and use up their go at the day's word), so only a win is kept.
    if (body.claimed === true && result !== 'won') return json({ counted: false, reason: 'claimed-loss' } satisfies BirdleResult);
    const at = now.toISOString();
    const playedAt = playedAtFrom(body.playedAt as number | undefined, now);
    const { meta } = await env.DB.prepare(
      `insert into birdle_results (user_id, day, won, tries, seconds, played_at, solved_at) values (?, ?, ?, ?, ?, ?, ?)
       on conflict (user_id, day) do nothing`,
    )
      .bind(user.id, body.day, result === 'won' ? 1 : 0, words.length, body.seconds ?? null, playedAt, at)
      .run();
    const me = await rankOf<DailyRow>(env.DB, daily(body.day), user.id);
    const out: BirdleResult = meta.changes === 1 ? { counted: true } : { counted: false, reason: 'repeat' };
    if (me) out.rank = me.rank;
    return json(out);
  }

  const board = pathname.match(/^\/api\/birdle\/boards\/([^/]+)$/);
  if (board && request.method === 'GET') {
    const name = decodeURIComponent(board[1]!);
    const which = parseBirdleBoard(name);
    if (!which) return fail('There’s no such board.', 404);
    if (which.kind === 'wins') return json(await readBoard(env.DB, 'wins', WINS, user.id, winsEntry));
    return json(await readBoard(env.DB, name, daily(which.day), user.id, dailyEntry));
  }

  return fail('Not found', 404);
}

/** A day's results, ranked: winners first, fewest tries, fastest (untimed last), then first in. */
const daily = (day: string): Ranking => ({
  sql: `with ranked as (
    select user_id as userId, won, tries, seconds,
           row_number() over (order by won desc, tries, seconds is null, seconds, solved_at) as rank
    from birdle_results where day = ?1
  )`,
  args: [day],
});

type DailyRow = { userId: string; won: number; tries: number; seconds: number | null; rank: number };
const dailyEntry = (r: DailyRow): BirdleEntry => ({ userId: r.userId, rank: r.rank, won: r.won === 1, tries: r.tries, ...(r.seconds !== null && { seconds: r.seconds }) });

/** Everyone who's finished a daily word: most wins, then fewest tries on average, then fewest played, then first there. */
const WINS: Ranking = {
  sql: `with ranked as (
    select userId, wins, played, average,
           row_number() over (order by wins desc, average is null, average, played, first) as rank
    from (
      select user_id as userId, sum(won) as wins, count(*) as played,
             avg(case when won = 1 then tries end) as average, min(solved_at) as first
      from birdle_results group by user_id
    )
  )`,
  args: [],
};

type WinsRow = { userId: string; wins: number; played: number; average: number | null; rank: number };
const winsEntry = (r: WinsRow): BirdleEntry => ({ userId: r.userId, rank: r.rank, wins: r.wins, played: r.played, ...(r.average !== null && { average: Math.round(r.average * 10) / 10 }) });
