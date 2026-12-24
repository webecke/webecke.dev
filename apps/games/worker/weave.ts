/**
 * Spellweave's API, under /api/weave/. Its leaderboards read everyone's Spellweave
 * account save (game_saves, worker/saves.ts), so being on them needs nothing but signing
 * in and winning a level. Rows hold account ids only; the page looks names up with
 * usePeople.
 *
 *   GET /api/weave/leaders/<level|stars|score>   the top, and where you are on it
 *
 * Anything else under /api/weave/ is the old arcade leaderboard (worker/arcade.ts), kept
 * so its old rows still read.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { isWeaveBoard, rankWeave, weaveStats, type WeaveBoard } from '../shared/weave-board';
import { cleanProgress } from '../shared/weave-save';
import { handleArcade } from './arcade';
import type { Env } from './env';
import { fail, json } from './http';

export async function handleWeave(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  const board = pathname.match(/^\/api\/weave\/leaders\/([a-z]+)$/)?.[1];
  if (board === undefined) return handleArcade('weave', request, env, user, now);
  if (!user) return fail('Sign in to see the leaderboard.', 401);
  if (request.method !== 'GET' || !isWeaveBoard(board)) return fail('There’s no such board.', 404);
  const { results } = await env.DB.prepare("select user_id as userId, data from game_saves where save_id = 'weave'").all<{ userId: string; data: string }>();
  const rows = results.map((r) => ({ userId: r.userId, stats: weaveStats(cleanProgress(parse(r.data))) }));
  return json(rankWeave(rows, board, user.id) satisfies WeaveBoard);
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
