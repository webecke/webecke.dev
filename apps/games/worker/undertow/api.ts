/**
 * Undertow's API, under /api/undertow/:
 *
 * - POST games                start a game; answers its join code (signed in)
 * - GET  games/<code>         is there a game with this code? (anyone; the join box asks)
 * - GET  games/<code>/socket  a WebSocket to the game: to play, or to watch (anyone).
 *                             With ?tv=1 it's a TV: it watches even when someone is signed
 *                             in, and gets only what the whole room may see (no positions,
 *                             no helmets nobody has found).
 * - GET  records              your record (signed in)
 *
 * Each game is a Durable Object (object.ts) named by its code. It writes the code's row
 * (undertow_games) when its phase or players change, so only real codes get a WebSocket, and each finished
 * game's records (undertow_records).
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CODE_REUSE_MS, MAX_HOSTED, isCode, type GameSummary, type UndertowRecord, type Phase } from '../../shared/undertow/online';
import type { Env } from '../env';
import type { Seat } from '../../shared/undertow/game';
import { fail, json } from '../http';
import { connect, openVenue, venueFor } from '../venue/api';
import { TV_HEADER } from './venue';

/** Only a first name goes in the game; the app is public. */
const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';
const seatFor = (user: WebeckeUser): Seat => ({ id: user.id, name: firstName(user), picture: user.picture });

export async function handleUndertow(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;

  const game = pathname.match(/^\/api\/undertow\/games\/([A-Z]+)(\/socket)?$/);
  if (game && method === 'GET') {
    const code = game[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code, phase, players from undertow_games where code = ?').bind(code).first<{ code: string; phase: Phase; players: number }>()
      : null;
    // Only games that exist: a made-up code shouldn't wake (and so create) an object.
    if (!row) return fail('There’s no game with that code.', 404);
    if (!game[2]) return json({ code: row.code, phase: row.phase, players: row.players } satisfies GameSummary);
    // TV mode is nobody, whoever is signed in: the game never learns it's them.
    if (searchParams.has('tv')) return connect(request, venueFor(env, code), { kind: 'undertow', person: null, headers: { [TV_HEADER]: '1' } });
    return connect(request, venueFor(env, code), { kind: 'undertow', person: user && seatFor(user) });
  }

  if (pathname === '/api/undertow/records' && method === 'GET') {
    if (!user) return fail('Sign in to see your record.', 401);
    return json(await record(env, user.id));
  }

  if (pathname === '/api/undertow/games' && method === 'POST') {
    if (!user) return fail('Sign in to host a game.', 401);
    const since = new Date(Date.now() - CODE_REUSE_MS).toISOString();
    const open = await env.DB.prepare(
      `select count(*) as n from undertow_games where host_id = ? and phase not in ('over', 'cancelled') and updated_at > ?`,
    )
      .bind(user.id, since)
      .first<{ n: number }>();
    // Codes are shared with every game (worker/venue/codes.ts).
    return openVenue({
      db: env.DB,
      hosting: open?.n ?? 0,
      max: MAX_HOSTED,
      tooMany: `You’re hosting ${MAX_HOSTED} games already. End one first.`,
      failed: 'Couldn’t start a game. Try again.',
      create: (code) => venueFor(env, code).create('undertow', { code, host: seatFor(user) }),
    });
  }

  return fail('Not found', 404);
}

async function record(env: Env, userId: string): Promise<UndertowRecord> {
  const rows = await env.DB.prepare(
    `select role, count(*) as played, sum(won) as won, sum(survived) as survived
     from undertow_records where user_id = ? group by role`,
  )
    .bind(userId)
    .all<{ role: string; played: number; won: number; survived: number }>();
  const out: UndertowRecord = { played: 0, won: 0, survived: 0, asDiver: { played: 0, won: 0 }, asMimic: { played: 0, won: 0 } };
  for (const r of rows.results) {
    const side = r.role === 'mimic' ? out.asMimic : r.role === 'diver' ? out.asDiver : null;
    if (!side) continue;
    side.played += r.played;
    side.won += r.won;
    out.played += r.played;
    out.won += r.won;
    out.survived += r.survived;
  }
  return out;
}
