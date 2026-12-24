/**
 * Skull King's API, under /api/skullking/: only the rooms people
 * watch a score in. The game itself is kept on the score keeper's phone.
 *
 * - POST rooms                open a room; answers its join code (signed in)
 * - GET  rooms/<code>/socket  a WebSocket to the room: to watch (anyone), or, for the
 *                             person who opened it, to send the score
 *
 * Each room is a venue (worker/venue/) named by its code. It writes the code's row
 * (skullking_rooms) after every change, so only real codes get a WebSocket.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { MAX_ROOMS, ROOM_FOR_MS } from '../../shared/skullking-room';
import { isCode } from '../../shared/venue';
import type { Env } from '../env';
import { fail } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';

export async function handleSkullKing(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname } = new URL(request.url);
  const since = new Date(now.getTime() - ROOM_FOR_MS).toISOString();

  const room = pathname.match(/^\/api\/skullking\/rooms\/([A-Z]+)\/socket$/);
  if (room && request.method === 'GET') {
    const code = room[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code from skullking_rooms where code = ? and updated_at > ? and ended_at is null').bind(code, since).first()
      : null;
    // Only rooms that exist: a made-up code shouldn't wake (and so create) an object.
    if (!row) return fail('There’s no room with that code.', 404);
    return connect(request, venueFor(env, code), { kind: 'skullking', person: user && personFor(user) });
  }

  if (pathname === '/api/skullking/rooms' && request.method === 'POST') {
    if (!user) return fail('Sign in to open a room.', 401);
    const open = await env.DB.prepare('select count(*) as n from skullking_rooms where host_id = ? and updated_at > ? and ended_at is null')
      .bind(user.id, since)
      .first<{ n: number }>();
    return openVenue({
      db: env.DB,
      hosting: open?.n ?? 0,
      max: MAX_ROOMS,
      tooMany: `You have ${MAX_ROOMS} rooms open already. Close one, or wait a day.`,
      failed: 'Couldn’t open a room. Try again.',
      create: (code) => venueFor(env, code).create('skullking', { code, host: personFor(user) }),
    });
  }

  return fail('Not found', 404);
}
