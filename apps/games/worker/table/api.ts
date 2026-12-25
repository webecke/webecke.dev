/**
 * Every table game's API (shared/table/games.ts), each under its own /api/<game>/:
 *
 * - POST tables               open a table; answers its join code (signed in). With
 *                              { invite: [person…] }, the game starts at once with them (worker/invite.ts);
 *                            { options } are the game's settings, or its usual ones
 * - GET  tables/<code>        is there a table of this game with this code? (anyone; the join box asks)
 * - GET  tables/<code>/socket a WebSocket to the table: to play, or to watch (anyone)
 * - GET  mine                 your tables that aren't finished, your move first (signed in)
 * - GET  records              your record at this game (signed in)
 *
 * Each table is a Durable Object (object.ts) named by its code. Codes are shared by every
 * table game, so a code means one table whatever the game; asking for it under another
 * game's address finds nothing. The object writes the table's row (table_games) after
 * every change, so only real tables get a WebSocket.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { CODE_REUSE_MS, MAX_HOSTED, isCode, type TableRecord, type TableSummary, type YourTable } from '../../shared/table/online';
import type { TableGameId } from '../../shared/table/games';
import type { Phase } from '../../shared/table/table';
import type { Env } from '../env';
import { fail, json } from '../http';
import { connect, openVenue, personFor, venueFor } from '../venue/api';
import { readInvite } from '../invite';
import { OTHERS, parseIds } from '../seats';
import { rulesFor } from '../../shared/table/games';

export async function handleTable(game: TableGameId, request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const base = `/api/${game}`;
  const path = pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : null;
  if (path === null) return fail('Not found', 404);

  const table = path.match(/^\/tables\/([A-Z]+)(\/socket)?$/);
  if (table && method === 'GET') {
    const code = table[1]!;
    const row = isCode(code)
      ? await env.DB.prepare('select code, game, phase, players from table_games where code = ? and game = ?')
          .bind(code, game)
          .first<{ code: string; game: TableGameId; phase: Phase; players: number }>()
      : null;
    if (!row) return fail('There’s no table with that code.', 404);
    if (!table[2]) return json({ code: row.code, game: row.game, phase: row.phase, players: row.players } satisfies TableSummary);
    return connect(request, venueFor(env, code), { kind: 'table', person: user && personFor(user) });
  }

  if (path === '/tables' && method === 'POST') {
    if (!user) return fail('Sign in to open a table.', 401);
    const text = await request.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      return fail('That request didn’t make sense.', 400);
    }
    const invite = readInvite(body, { max: rulesFor(game).maxSeats - 1, self: user.id });
    if ('error' in invite) return fail(invite.error, 400);
    // An invited game skips the lobby, so its settings come with it.
    const asked = body && typeof body === 'object' ? (body as { options?: unknown }).options : undefined;
    const options = asked === undefined ? undefined : rulesFor(game).parseOptions(asked);
    if (options === null) return fail('Those settings aren’t valid.', 400);
    const since = new Date(Date.now() - CODE_REUSE_MS).toISOString();
    const open = await env.DB.prepare(
      `select count(*) as n from table_games where host_id = ? and game = ? and phase in ('lobby', 'playing') and updated_at > ?`,
    )
      .bind(user.id, game, since)
      .first<{ n: number }>();
    return openVenue({
      db: env.DB,
      hosting: open?.n ?? 0,
      max: MAX_HOSTED,
      tooMany: `You have ${MAX_HOSTED} tables open already. Finish or close one first.`,
      failed: 'Couldn’t open a table. Try again.',
      create: (code) => venueFor(env, code).create('table', { code, game, host: personFor(user), reuseAfterMs: CODE_REUSE_MS, invite, options }),
    });
  }

  if (path === '/mine' && method === 'GET') {
    if (!user) return fail('Sign in to see your tables.', 401);
    const since = new Date(Date.now() - CODE_REUSE_MS).toISOString();
    const rows = await env.DB.prepare(
      `select s.ref as code, s.phase, s.your_move, s.players, s.updated_at, ${OTHERS} as others from seats s
       where s.user_id = ? and s.game = ? and s.phase in ('waiting', 'playing') and s.updated_at > ?
       order by s.your_move desc, s.updated_at desc limit 20`,
    )
      .bind(user.id, game, since)
      .all<{ code: string; phase: 'waiting' | 'playing'; your_move: number; updated_at: string; players: number; others: string | null }>();
    return json(rows.results.map((r): YourTable => ({ code: r.code, phase: r.phase === 'waiting' ? 'lobby' : r.phase, players: r.players, others: parseIds(r.others), yourMove: r.your_move === 1, updatedAt: r.updated_at })));
  }

  if (path === '/records' && method === 'GET') {
    if (!user) return fail('Sign in to see your record.', 401);
    const rows = await env.DB.prepare(
      `select seats, bots > 0 as with_bots, count(*) as played, sum(place = 1) as won
       from table_records where user_id = ? and game = ? group by seats, bots > 0`,
    )
      .bind(user.id, game)
      .all<{ seats: number; with_bots: number; played: number; won: number }>();
    const out: TableRecord = { played: 0, won: 0, people: { played: 0, won: 0 }, bySeats: [] };
    for (const r of rows.results) {
      out.played += r.played;
      out.won += r.won;
      if (!r.with_bots) {
        out.people.played += r.played;
        out.people.won += r.won;
      }
      const row = out.bySeats.find((x) => x.seats === r.seats) ?? out.bySeats[out.bySeats.push({ seats: r.seats, played: 0, won: 0 }) - 1]!;
      row.played += r.played;
      row.won += r.won;
    }
    out.bySeats.sort((a, b) => a.seats - b.seats);
    return json(out);
  }

  return fail('Not found', 404);
}
