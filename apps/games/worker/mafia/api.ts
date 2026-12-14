/**
 * Mafia's API, under /api/mafia/:
 *
 * - POST games                start a game; answers its join code (signed in)
 * - GET  games/<code>         is there a game with this code? (anyone; the join box asks)
 * - GET  games/<code>/socket  a WebSocket to the game: to play, or to watch (anyone).
 *                             With ?tv=1 it watches even when someone is signed in, so a
 *                             TV showing the game never gets that person's secrets.
 * - GET  records              your record (signed in)
 *
 * Each game is a Durable Object (object.ts) named by its code. It writes the code's row
 * (mafia_games) after every change, so only real codes get a WebSocket, and each finished
 * game's records (mafia_records).
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CODE_ALPHABET, CODE_LENGTH, CODE_REUSE_MS, MAX_HOSTED, isCode, type GameSummary, type MafiaRecord, type Phase } from '../../shared/mafia/online';
import { isRoleId, type RoleId, type Team } from '../../shared/mafia/roles';
import type { Env } from '../env';
import { PLAYER_HEADER } from './object';
import type { Seat } from '../../shared/mafia/room';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (error: string, status: number) => json({ error }, status);

/** Only a first name goes in the game; the app is public. */
const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';
const seatFor = (user: WebeckeUser): Seat => ({ id: user.id, name: firstName(user), picture: user.picture });

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export async function handleMafia(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname, searchParams } = new URL(request.url);
  const method = request.method;

  const game = pathname.match(/^\/api\/mafia\/games\/([A-Z]+)(\/socket)?$/);
  if (game && method === 'GET') {
    const code = game[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code, phase, players from mafia_games where code = ?').bind(code).first<{ code: string; phase: Phase; players: number }>()
      : null;
    // Only games that exist: a made-up code shouldn't wake (and so create) an object.
    if (!row) return fail('There’s no game with that code.', 404);
    if (!game[2]) return json({ code: row.code, phase: row.phase, players: row.players } satisfies GameSummary);
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
    const headers = new Headers({ upgrade: 'websocket' });
    // TV mode is a watcher whoever is signed in: the game never learns it's them.
    if (user && !searchParams.has('tv')) headers.set(PLAYER_HEADER, JSON.stringify(seatFor(user)));
    // A fresh request, so nothing the browser sent but the upgrade reaches the game.
    return env.MAFIA_GAMES.get(env.MAFIA_GAMES.idFromName(code)).fetch('https://mafia-game/socket', { headers });
  }

  if (pathname === '/api/mafia/records' && method === 'GET') {
    if (!user) return fail('Sign in to see your record.', 401);
    return json(await record(env, user.id));
  }

  if (pathname === '/api/mafia/games' && method === 'POST') {
    if (!user) return fail('Sign in to host a game.', 401);
    const since = new Date(Date.now() - CODE_REUSE_MS).toISOString();
    const open = await env.DB.prepare(
      `select count(*) as n from mafia_games where host_id = ? and phase not in ('over', 'cancelled') and updated_at > ?`,
    )
      .bind(user.id, since)
      .first<{ n: number }>();
    if ((open?.n ?? 0) >= MAX_HOSTED) return fail(`You’re hosting ${MAX_HOSTED} games already. End one first.`, 429);
    for (let tries = 0; tries < 8; tries++) {
      const code = newCode();
      const created = await env.MAFIA_GAMES.get(env.MAFIA_GAMES.idFromName(code)).create({ code, host: seatFor(user) });
      if (created) return json({ code }, 201);
    }
    return fail('Couldn’t start a game. Try again.', 500);
  }

  return fail('Not found', 404);
}

async function record(env: Env, userId: string): Promise<MafiaRecord> {
  const rows = await env.DB.prepare(
    `select role, team, count(*) as played, sum(won) as won, sum(survived) as survived
     from mafia_records where user_id = ? group by role, team`,
  )
    .bind(userId)
    .all<{ role: string; team: Team; played: number; won: number; survived: number }>();
  const out: MafiaRecord = {
    played: 0,
    won: 0,
    survived: 0,
    bySide: { town: { played: 0, won: 0 }, mafia: { played: 0, won: 0 }, neutral: { played: 0, won: 0 } },
    byRole: [],
  };
  for (const r of rows.results) {
    if (!isRoleId(r.role)) continue;
    out.played += r.played;
    out.won += r.won;
    out.survived += r.survived;
    out.bySide[r.team].played += r.played;
    out.bySide[r.team].won += r.won;
    out.byRole.push({ role: r.role as RoleId, played: r.played, won: r.won });
  }
  out.byRole.sort((a, b) => b.played - a.played || b.won - a.won);
  return out;
}
