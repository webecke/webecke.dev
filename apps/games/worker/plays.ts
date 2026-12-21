/**
 * Play counts, under /api/plays (shared/plays.ts says what a play is).
 *
 *   POST /api/plays        { game, device? }: one play. Anyone can send one, signed in or
 *                          not; signed in, it's that person's, and `device` is ignored.
 *   GET  /api/plays/stats  ?period=day|week|month&day=2026-12-20: the counts for the
 *                          period that day is in, for each game and for all of them.
 *                          Admins only. It never gives anyone's id.
 *   GET  /api/plays/popular  the front page's "Popular games": the 5 games most people
 *                          played in the last 7 days, most first, as ids only (no
 *                          counts). Anyone can ask. Fewer than 5 played: the rest are
 *                          filled in the app's own order.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { GAME_IDS, isGameId, type GameId } from '../shared/games';
import { isDay } from '../shared/boards';
import { KEEP_DAYS, MAX_PLAYS_A_DAY, NO_PLAYS, addDays, isDevice, isPeriod, periodRange, playDay, type PlayCounts, type PlayStats } from '../shared/plays';
import type { Env } from './env';
import { bad, fail, json } from './http';

export async function handlePlays(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const url = new URL(request.url);

  if (url.pathname === '/api/plays' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { game?: unknown; device?: unknown } | null;
    if (!body || !isGameId(body.game)) return bad('Which game?');
    if (!user && !isDevice(body.device)) return bad('Which phone?');
    const player = user ? `u:${user.id}` : `d:${body.device as string}`;
    const day = playDay(now);
    // One statement: the cap and the insert can't come apart.
    const r = await env.DB.prepare(
      `insert into plays (day, game, player, registered, played_at)
       select ?1, ?2, ?3, ?4, ?5
       where (select count(*) from plays where player = ?3 and day = ?1 and game = ?2) < ?6`,
    )
      .bind(day, body.game, player, user ? 1 : 0, now.toISOString(), MAX_PLAYS_A_DAY)
      .run();
    return json({ counted: (r.meta.changes ?? 0) > 0 });
  }

  if (url.pathname === '/api/plays/stats' && request.method === 'GET') {
    if (!user) return fail('Sign in to see the stats.', 401);
    if (user.role !== 'admin') return fail('Only admins can see the stats.', 403);
    const period = url.searchParams.get('period') ?? 'week';
    const day = url.searchParams.get('day') ?? playDay(now);
    if (!isPeriod(period)) return bad('Which period: day, week or month?');
    if (!isDay(day)) return bad('Which day?');
    // Plays older than a year or so go when someone looks.
    await env.DB.prepare('delete from plays where day < ?').bind(addDays(playDay(now), -KEEP_DAYS)).run();
    const { from, to } = periodRange(period, day);
    return json({ period, ...(await readStats(env.DB, from, to)) } satisfies PlayStats);
  }

  if (url.pathname === '/api/plays/popular' && request.method === 'GET') {
    const to = playDay(now);
    const { games } = await readStats(env.DB, addDays(to, -(POPULAR_DAYS - 1)), to);
    return json(popular(games));
  }

  return fail('Not found', 404);
}

/** How many games "Popular games" shows, and over how many days. */
export const POPULAR_COUNT = 5;
export const POPULAR_DAYS = 7;

/** The most played games: most people first, then most plays, then the app's order; filled up to 5 in the app's order. */
export function popular(games: ({ game: GameId } & PlayCounts)[]): GameId[] {
  const order = (id: GameId) => GAME_IDS.indexOf(id);
  const ranked = [...games].sort((a, b) => b.users - a.users || b.plays - a.plays || order(a.game) - order(b.game)).map((g) => g.game);
  return [...new Set([...ranked, ...GAME_IDS])].slice(0, POPULAR_COUNT);
}

const COUNTS = `count(*) as plays,
  coalesce(sum(registered), 0) as registeredPlays,
  count(distinct player) as users,
  count(distinct case when registered = 1 then player end) as registeredUsers`;

/**
 * Every game's counts from day `from` to day `to`, and every game's together. Made to be
 * reused: a "popular games" list is the games here, most users first.
 */
export async function readStats(db: D1Database, from: string, to: string): Promise<Omit<PlayStats, 'period'>> {
  const [all, games] = await Promise.all([
    db.prepare(`select ${COUNTS} from plays where day between ? and ?`).bind(from, to).first<PlayCounts>(),
    db.prepare(`select game, ${COUNTS} from plays where day between ? and ? group by game`).bind(from, to).all<{ game: string } & PlayCounts>(),
  ]);
  return {
    from,
    to,
    all: all ?? NO_PLAYS,
    // A game taken out of the app may still have rows; they count in `all` but get no line.
    games: games.results.flatMap(({ game, ...c }) => (isGameId(game) ? [{ game, ...c }] : [])),
  };
}
