/**
 * Goat Royale's API, under /api/royale/:
 *
 * - POST rooms                open a room for a TV; answers its join code (signed in)
 * - GET  rooms/<code>         is there a room with this code? (anyone; the join box asks)
 * - GET  rooms/<code>/socket  a WebSocket to the room. ?as=tv is the TV (only the person
 *                             who opened the room); otherwise a phone, with ?pad=<its id>
 *                             (anyone, signed in or not: their first name shows if so)
 *
 * Each room is a Durable Object (object.ts) named by its code; royale_rooms says which
 * codes are real, so a made-up one never wakes (and so creates) an object.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { ROOM_FOR_MS, isCode, isPadId } from '../../shared/royale-online';
import type { Env } from '../env';
import { fail, json } from '../http';
import { openVenue } from '../venue/api';
import { PAD_HEADER, PERSON_HEADER, ROLE_HEADER } from './object';

/** Rooms one person may open in a day. */
export const MAX_ROOMS = 12;

const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';

export async function handleRoyale(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;
  const since = () => new Date(Date.now() - ROOM_FOR_MS).toISOString();

  const room = pathname.match(/^\/api\/royale\/rooms\/([A-Z]+)(\/socket)?$/);
  if (room && method === 'GET') {
    const code = room[1]!;
    const row = isCode(code) ? await env.DB.prepare('select code from royale_rooms where code = ? and created_at > ?').bind(code, since()).first<{ code: string }>() : null;
    if (!row) return fail('There’s no room with that code.', 404);
    if (!room[2]) return json({ code: row.code });
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
    const tv = searchParams.get('as') === 'tv';
    if (tv && !user) return fail('Sign in to show the room on this screen.', 401);
    const pad = searchParams.get('pad');
    if (!tv && !isPadId(pad)) return fail('That phone needs an id.', 400);
    const headers = new Headers({ upgrade: 'websocket', [ROLE_HEADER]: tv ? 'tv' : 'pad' });
    if (!tv) headers.set(PAD_HEADER, pad!);
    if (user) headers.set(PERSON_HEADER, JSON.stringify({ id: user.id, name: firstName(user), picture: user.picture }));
    // A fresh request, so nothing the browser sent but the upgrade reaches the room.
    return env.ROYALE_ROOMS.get(env.ROYALE_ROOMS.idFromName(code)).fetch('https://royale-room/socket', { headers });
  }

  if (pathname === '/api/royale/rooms' && method === 'POST') {
    if (!user) return fail('Sign in to open a room.', 401);
    const opened = await env.DB.prepare('select count(*) as n from royale_rooms where host_id = ? and created_at > ?').bind(user.id, since()).first<{ n: number }>();
    // Codes are shared with every game (worker/venue/codes.ts).
    return openVenue({
      db: env.DB,
      hosting: opened?.n ?? 0,
      max: MAX_ROOMS,
      tooMany: 'You’ve opened a lot of rooms today. Use one of those.',
      failed: 'Couldn’t open a room. Try again.',
      async create(code) {
        if (!(await env.ROYALE_ROOMS.get(env.ROYALE_ROOMS.idFromName(code)).create({ code, hostId: user.id }))) return false;
        await env.DB.prepare('insert into royale_rooms (code, host_id, created_at) values (?, ?, ?) on conflict (code) do update set host_id = excluded.host_id, created_at = excluded.created_at')
          .bind(code, user.id, new Date().toISOString())
          .run();
        return true;
      },
    });
  }

  return fail('Not found', 404);
}
