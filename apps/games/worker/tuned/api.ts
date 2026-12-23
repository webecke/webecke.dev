/**
 * Tuned In's API, under /api/tuned/:
 *
 * - POST games                start a game; answers its join code (signed in)
 * - GET  games/<code>         is there a game with this code? (anyone; the join box asks)
 * - GET  games/<code>/socket  a WebSocket to the game: to play, or to watch (anyone).
 *                             With ?tv=1 it watches even when someone is signed in, so a
 *                             TV showing the game never sees where the signal is.
 *
 * Each game is a venue (worker/venue/) named by its code. It writes the code's row
 * (tuned_games) after every change, so only real codes get a WebSocket.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CODE_REUSE_MS, MAX_HOSTED, isCode, type GameSummary, type Phase } from '../../shared/tuned/online';
import type { Env } from '../env';
import { fail, json } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';

export async function handleTuned(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;

  const game = pathname.match(/^\/api\/tuned\/games\/([A-Z]+)(\/socket)?$/);
  if (game && method === 'GET') {
    const code = game[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code, phase, players from tuned_games where code = ?').bind(code).first<{ code: string; phase: Phase; players: number }>()
      : null;
    // Only games that exist: a made-up code shouldn't wake (and so create) an object.
    if (!row) return fail('There’s no game with that code.', 404);
    if (!game[2]) return json({ code: row.code, phase: row.phase, players: row.players } satisfies GameSummary);
    // TV mode is a watcher whoever is signed in: the game never learns it's them.
    return connect(request, venueFor(env, code), { kind: 'tuned', person: user && !searchParams.has('tv') ? personFor(user) : null });
  }

  if (pathname === '/api/tuned/games' && method === 'POST') {
    if (!user) return fail('Sign in to host a game.', 401);
    const since = new Date(Date.now() - CODE_REUSE_MS).toISOString();
    const open = await env.DB.prepare(`select count(*) as n from tuned_games where host_id = ? and phase not in ('over', 'cancelled') and updated_at > ?`)
      .bind(user.id, since)
      .first<{ n: number }>();
    return openVenue({
      db: env.DB,
      hosting: open?.n ?? 0,
      max: MAX_HOSTED,
      tooMany: `You’re hosting ${MAX_HOSTED} games already. End one first.`,
      failed: 'Couldn’t start a game. Try again.',
      create: (code) => venueFor(env, code).create('tuned', { code, host: personFor(user) }),
    });
  }

  return fail('Not found', 404);
}
