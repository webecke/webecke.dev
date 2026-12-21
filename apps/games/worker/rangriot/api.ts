/**
 * Rang Riot's API, under /api/rangriot/:
 *
 * - POST games                start party mode for a TV; answers its join code (signed in)
 * - GET  games/<code>         is there a game with this code? (anyone; the join box asks)
 * - GET  games/<code>/socket  a WebSocket to the game. ?as=tv is the TV (only the person
 *                             who opened the game); otherwise a phone, with ?pad=<its id>
 *                             (anyone, signed in or not: their first name shows if so)
 *
 * Each game is in a venue (worker/venue/) named by its code; rangriot_games says which
 * codes are real, so a made-up one never wakes (and so creates) an object.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { GAME_FOR_MS, isCode, isPadId } from '../../shared/rangriot/online';
import type { Env } from '../env';
import { fail, json } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';
import { PAD_HEADER, ROLE_HEADER } from './venue';

/** Games one person may start in a day. */
export const MAX_ROOMS = 12;

export async function handleRangRiot(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;
  const since = () => new Date(Date.now() - GAME_FOR_MS).toISOString();

  const game = pathname.match(/^\/api\/rangriot\/games\/([A-Z]+)(\/socket)?$/);
  if (game && method === 'GET') {
    const code = game[1]!;
    const row = isCode(code) ? await env.DB.prepare('select code from rangriot_games where code = ? and created_at > ?').bind(code, since()).first<{ code: string }>() : null;
    if (!row) return fail('There’s no game with that code.', 404);
    if (!game[2]) return json({ code: row.code });
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
    const tv = searchParams.get('as') === 'tv';
    if (tv && !user) return fail('Sign in to show the game on this screen.', 401);
    const pad = searchParams.get('pad');
    if (!tv && !isPadId(pad)) return fail('That phone needs an id.', 400);
    return connect(request, venueFor(env, code), {
      kind: 'rangriot',
      person: user && personFor(user),
      headers: tv ? { [ROLE_HEADER]: 'tv' } : { [ROLE_HEADER]: 'pad', [PAD_HEADER]: pad! },
    });
  }

  if (pathname === '/api/rangriot/games' && method === 'POST') {
    if (!user) return fail('Sign in to start party mode.', 401);
    const opened = await env.DB.prepare('select count(*) as n from rangriot_games where host_id = ? and created_at > ?').bind(user.id, since()).first<{ n: number }>();
    // Codes are shared with every game (worker/venue/codes.ts).
    return openVenue({
      db: env.DB,
      hosting: opened?.n ?? 0,
      max: MAX_ROOMS,
      tooMany: 'You’ve started a lot of games today. Use one of those.',
      failed: 'Couldn’t start party mode. Try again.',
      async create(code) {
        if (!(await venueFor(env, code).create('rangriot', { code, hostId: user.id }))) return false;
        await env.DB.prepare('insert into rangriot_games (code, host_id, created_at) values (?, ?, ?) on conflict (code) do update set host_id = excluded.host_id, created_at = excluded.created_at')
          .bind(code, user.id, new Date().toISOString())
          .run();
        return true;
      },
    });
  }

  return fail('Not found', 404);
}
