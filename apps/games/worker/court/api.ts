/**
 * Kangaroo Court's API, under /api/court/:
 *
 * - POST games                start a game; answers its join code (signed in)
 * - GET  games/<code>         is there a game with this code? (anyone; the join box asks)
 * - GET  games/<code>/socket  a WebSocket to the game (anyone). Signed in, as yourself;
 *                             not signed in, as the guest phone `?guest=<its id>` (they give
 *                             a name to play, or vote from the gallery); with `?tv=1`, as
 *                             nobody, whoever is signed in, so a TV never shows a player's
 *                             own answers or votes for them.
 *
 * Each game is in a venue (worker/venue/) named by its code. It writes the code's row
 * (court_games) after every change, so only real codes get a WebSocket.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CODE_REUSE_MS, MAX_HOSTED, guestPersonId, isCode, isGuestId, type Phase } from '../../shared/court/online';
import type { Person } from '../../shared/venue';
import type { Env } from '../env';
import { fail, json } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';

/** Who a page connects as: the signed-in person, a guest phone, or nobody (a TV, or a page with no id). */
export function courtPerson(user: WebeckeUser | null, params: URLSearchParams): Person | null {
  if (params.has('tv')) return null;
  if (user) return personFor(user);
  const guest = params.get('guest');
  return isGuestId(guest) ? { id: guestPersonId(guest), name: '', picture: null } : null;
}

export async function handleCourt(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;

  const game = pathname.match(/^\/api\/court\/games\/([A-Z]+)(\/socket)?$/);
  if (game && method === 'GET') {
    const code = game[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code, phase, players from court_games where code = ?').bind(code).first<{ code: string; phase: Phase; players: number }>()
      : null;
    // Only games that exist: a made-up code shouldn't wake (and so create) an object.
    if (!row) return fail('There’s no game with that code.', 404);
    if (!game[2]) return json({ code: row.code, phase: row.phase, players: row.players });
    return connect(request, venueFor(env, code), { kind: 'court', person: courtPerson(user, searchParams) });
  }

  if (pathname === '/api/court/games' && method === 'POST') {
    if (!user) return fail('Sign in to host a game.', 401);
    const since = new Date(Date.now() - CODE_REUSE_MS).toISOString();
    const open = await env.DB.prepare(
      `select count(*) as n from court_games where host_id = ? and phase not in ('over', 'cancelled') and updated_at > ?`,
    )
      .bind(user.id, since)
      .first<{ n: number }>();
    return openVenue({
      db: env.DB,
      hosting: open?.n ?? 0,
      max: MAX_HOSTED,
      tooMany: `You’re hosting ${MAX_HOSTED} games already. End one first.`,
      failed: 'Couldn’t start a game. Try again.',
      create: (code) => venueFor(env, code).create('court', { code, host: personFor(user) }),
    });
  }

  return fail('Not found', 404);
}
