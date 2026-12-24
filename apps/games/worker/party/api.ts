/**
 * Webecke Party's API, under /api/party/:
 *
 * - POST rooms                open a room; answers its join code (signed in). The body
 *                             names the page's own id ({ seat }), which seats the
 *                             opener as the host, and may name a game to have picked
 *                             already ({ game }: a game's own Host button).
 * - GET  rooms/<code>         is there a room with this code? (anyone; the join box asks)
 * - GET  rooms/<code>/socket  a WebSocket to the room. ?seat=<the page's own id> for a
 *                             phone (anyone, guests too); ?tv=1 for a TV, which needs
 *                             someone signed in and never sees anything of theirs.
 *
 * Each room is a venue (worker/venue/) named by its code. It writes the code's row
 * (party_rooms) after every change, so only real codes get a WebSocket.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { ACTIVITY_IDS, type ActivityId } from '../../shared/party/activities';
import { MAX_ROOMS, ROOM_FOR_MS, isSeatSecret, type RoomSummary } from '../../shared/party/online';
import { isCode } from '../../shared/venue';
import type { Env } from '../env';
import { fail, json } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';
import { SEAT_HEADER, TV_HEADER } from './venue';

export async function handleParty(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;
  const since = new Date(now.getTime() - ROOM_FOR_MS).toISOString();

  const room = pathname.match(/^\/api\/party\/rooms\/([A-Z]+)(\/socket)?$/);
  if (room && method === 'GET') {
    const code = room[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code, seats from party_rooms where code = ? and updated_at > ? and ended_at is null')
          .bind(code, since)
          .first<{ code: string; seats: number }>()
      : null;
    // Only rooms that exist: a made-up code shouldn't wake (and so create) an object.
    if (!row) return fail('There’s no room with that code.', 404);
    if (!room[2]) return json({ code: row.code, seats: row.seats } satisfies RoomSummary);
    if (searchParams.has('tv')) {
      if (!user) return fail('Sign in to put the room on a TV.', 401);
      // A TV is nobody in the room, whoever is signed in on it.
      return connect(request, venueFor(env, code), { kind: 'party', person: null, headers: { [TV_HEADER]: '1' } });
    }
    const seat = searchParams.get('seat');
    if (!isSeatSecret(seat)) return fail('Reload the page and try again.', 400);
    return connect(request, venueFor(env, code), { kind: 'party', person: user ? personFor(user) : null, headers: { [SEAT_HEADER]: seat } });
  }

  if (pathname === '/api/party/rooms' && method === 'POST') {
    if (!user) return fail('Sign in to start a party.', 401);
    const body = (await request.json().catch(() => null)) as { seat?: unknown; game?: unknown } | null;
    const seat = typeof body?.seat === 'string' && isSeatSecret(body.seat) ? body.seat : null;
    if (!seat) return fail('That didn’t make sense. Reload the page and try again.', 400);
    const game = body?.game ?? null;
    if (game !== null && !(ACTIVITY_IDS as readonly unknown[]).includes(game)) return fail('There’s no game like that.', 400);
    const open = await env.DB.prepare('select count(*) as n from party_rooms where opener_id = ? and updated_at > ? and ended_at is null')
      .bind(user.id, since)
      .first<{ n: number }>();
    return openVenue({
      db: env.DB,
      hosting: open?.n ?? 0,
      max: MAX_ROOMS,
      tooMany: `You have ${MAX_ROOMS} parties open already. Use one of those, or wait a day.`,
      failed: 'Couldn’t start a party. Try again.',
      create: (code) => venueFor(env, code).create('party', { code, opener: personFor(user), secret: seat, game: game as ActivityId | null }),
    });
  }

  return fail('Not found', 404);
}
