/**
 * Sol & Nox's API, under /api/solnox/:
 *
 * - POST games                open a room; answers its join code (signed in)
 * - GET  games/<code>         is there a room with this code? (anyone; the join box asks)
 * - GET  games/<code>/socket  a WebSocket to the room, with ?page=<the page's own id>
 *                             (anyone, signed in or not: their first name shows if so;
 *                             the person who opened it is its host)
 *
 * Each game is in a venue (worker/venue/) named by its code; solnox_games says which
 * codes are real, so a made-up one never wakes (and so creates) an object.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { GAME_FOR_MS, isCode, isPageId } from '../../shared/solnox/online';
import type { Env } from '../env';
import { fail, json } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';
import { PAGE_HEADER } from './venue';

/** Rooms one person may open in a day. */
export const MAX_GAMES = 12;

export async function handleSolnox(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;
  const since = () => new Date(Date.now() - GAME_FOR_MS).toISOString();

  const game = pathname.match(/^\/api\/solnox\/games\/([A-Z]+)(\/socket)?$/);
  if (game && method === 'GET') {
    const code = game[1]!;
    const row = isCode(code) ? await env.DB.prepare('select code from solnox_games where code = ? and created_at > ?').bind(code, since()).first<{ code: string }>() : null;
    if (!row) return fail('There’s no room with that code.', 404);
    if (!game[2]) return json({ code: row.code });
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
    const page = searchParams.get('page');
    if (!isPageId(page)) return fail('That page needs an id.', 400);
    return connect(request, venueFor(env, code), { kind: 'solnox', person: user && personFor(user), headers: { [PAGE_HEADER]: page } });
  }

  if (pathname === '/api/solnox/games' && method === 'POST') {
    if (!user) return fail('Sign in to open a room.', 401);
    const opened = await env.DB.prepare('select count(*) as n from solnox_games where host_id = ? and created_at > ?').bind(user.id, since()).first<{ n: number }>();
    return openVenue({
      db: env.DB,
      hosting: opened?.n ?? 0,
      max: MAX_GAMES,
      tooMany: 'You’ve opened a lot of rooms today. Use one of those.',
      failed: 'Couldn’t open a room. Try again.',
      async create(code) {
        if (!(await venueFor(env, code).create('solnox', { code, hostId: user.id }))) return false;
        await env.DB.prepare('insert into solnox_games (code, host_id, created_at) values (?, ?, ?) on conflict (code) do update set host_id = excluded.host_id, created_at = excluded.created_at')
          .bind(code, user.id, new Date().toISOString())
          .run();
        return true;
      },
    });
  }

  return fail('Not found', 404);
}
