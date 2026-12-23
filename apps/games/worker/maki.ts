/**
 * Maki Loop's leaderboard API, under /api/maki/. Anyone can play; progress lives on the
 * phone, and signed-in people share it here so it shows on the boards: the farthest level
 * reached, and the fastest clear of each level and each day's rush. Rows are keyed by
 * user.id with no names (the page looks them up with usePeople).
 *
 *   POST /api/maki/progress        { reached }: merges this phone's farthest level; returns the account's
 *   POST /api/maki/clears          { round, taps }: replays the taps, and keeps the time if it's your best
 *   GET  /api/maki/boards/levels   the farthest-level board: the top, and where you are on it
 *   GET  /api/maki/boards/<round>  a round's times ("level:12", "daily:2026-12-15"), the same way
 */
import type { WebeckeUser } from '@webecke/sdk';
import { dailyIsOpen } from '../shared/boards';
import { replay, TICK_MS, type Level } from '../shared/maki';
import {
  MAKI_BOARD,
  isLevelReached,
  isTaps,
  type MakiBoard,
  type MakiClearResult,
  type MakiEntry,
  type MakiProgress,
  type MakiTimeBoard,
  type MakiTimeEntry,
} from '../shared/maki-board';
import { makiLevel, parseMakiRound } from '../shared/maki-levels';
import { readBoard, type Ranking } from './boards';
import type { Env } from './env';
import { bad, fail, json } from './http';

export async function handleMaki(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith('/api/maki/')) return fail('Not found', 404);
  if (!user) return fail('Sign in to see the leaderboard.', 401);

  if (pathname === '/api/maki/progress' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { reached?: unknown } | null;
    if (!body || !isLevelReached(body.reached)) return bad('What’s the farthest level you’ve reached?');
    // One statement: only ever goes up, and a tie keeps when they first got there.
    // Level 1 is where everyone starts, so it isn't on the board.
    if (body.reached > 1) {
      await env.DB.prepare(
        `insert into maki_progress (user_id, level_reached, reached_at) values (?, ?, ?)
         on conflict (user_id) do update set level_reached = excluded.level_reached, reached_at = excluded.reached_at
         where excluded.level_reached > maki_progress.level_reached`,
      )
        .bind(user.id, body.reached, now.toISOString())
        .run();
    }
    const row = await env.DB.prepare('select level_reached as reached from maki_progress where user_id = ?').bind(user.id).first<{ reached: number }>();
    return json({ reached: row?.reached ?? 1 } satisfies MakiProgress);
  }

  if (pathname === '/api/maki/clears' && request.method === 'POST') {
    const body = (await request.json().catch(() => null)) as { round?: unknown; taps?: unknown } | null;
    const round = parseMakiRound(body?.round);
    if (!body || !round) return bad('Which round was it?');
    if (!isTaps(body.taps)) return bad('Those taps aren’t a round.');
    if ('day' in round && !dailyIsOpen(round.day, now)) return bad('That day’s rush is closed.');
    // The taps, played again: the round's time is however many ticks the belt ran.
    const state = replay(levelOf(body.round as string), body.taps);
    if (state.status !== 'won') return bad('Those taps don’t clear it.');
    // One statement: only ever goes down, and a tie keeps when it was first set.
    await env.DB.prepare(
      `insert into maki_times (user_id, round, ticks, cleared_at) values (?, ?, ?, ?)
       on conflict (user_id, round) do update set ticks = excluded.ticks, cleared_at = excluded.cleared_at
       where excluded.ticks < maki_times.ticks`,
    )
      .bind(user.id, body.round, state.tick, now.toISOString())
      .run();
    const best = await env.DB.prepare('select ticks from maki_times where user_id = ? and round = ?').bind(user.id, body.round).first<{ ticks: number }>();
    return json({ ms: state.tick * TICK_MS, best: (best?.ticks ?? state.tick) * TICK_MS } satisfies MakiClearResult);
  }

  if (pathname.startsWith('/api/maki/boards/') && request.method === 'GET') {
    const name = boardName(pathname.slice('/api/maki/boards/'.length));
    if (name === MAKI_BOARD) return json((await readBoard(env.DB, MAKI_BOARD, LEVELS, user.id, entry)) satisfies MakiBoard);
    if (name && parseMakiRound(name)) return json((await readBoard(env.DB, name, times(name), user.id, timeEntry)) satisfies MakiTimeBoard);
    return fail('There’s no such board.', 404);
  }

  return fail('Not found', 404);
}

/** Farthest level first, a tie to whoever got there first. */
const LEVELS: Ranking = {
  sql: `with ranked as (
    select user_id as userId, level_reached as reached,
           row_number() over (order by level_reached desc, reached_at, user_id) as rank
    from maki_progress
  )`,
  args: [],
};

const entry = (r: MakiEntry): MakiEntry => ({ userId: r.userId, reached: r.reached, rank: r.rank });

/** A board's name from the address, or null if it can't be one. */
function boardName(part: string): string | null {
  if (part.includes('/')) return null;
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

/** Levels made in this Worker so far: making one plays it through to check it can be cleared, so keep it. */
const made = new Map<string, Level>();
const MADE_KEPT = 200;

function levelOf(round: string): Level {
  let level = made.get(round);
  if (!level) {
    level = makiLevel(round);
    if (made.size >= MADE_KEPT) made.delete(made.keys().next().value!);
    made.set(round, level);
  }
  return level;
}

/** A round's times: fastest first, a tie to whoever set it first. Binds ?1 to the round. */
const times = (round: string): Ranking => ({
  sql: `with ranked as (
    select user_id as userId, ticks,
           row_number() over (order by ticks, cleared_at, user_id) as rank
    from maki_times where round = ?1
  )`,
  args: [round],
});

const timeEntry = (r: { userId: string; ticks: number; rank: number }): MakiTimeEntry => ({ userId: r.userId, rank: r.rank, ms: r.ticks * TICK_MS });
