/**
 * Seats for every online game (shared/seats.ts): the rows a game writes each time it
 * saves (`seatStatements`), and `GET /api/seats`, each person's open games across all of
 * them, for the front page.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { isGameId, type GameId } from '../shared/games';
import { SEAT_DAYS, type SeatPhase, type YourSeat } from '../shared/seats';
import type { Env } from './env';
import { fail, json } from './http';

export interface SeatsUpdate {
  game: GameId;
  /** The game's own id for it: a table's join code, a Tack game's id. */
  ref: string;
  phase: SeatPhase;
  /** Goes up with every change, so an older write never replaces a newer one. */
  version: number;
  /** When this game began: a code used again later starts a new game, which wins. */
  createdAt: string;
  updatedAt: string;
  /** Everyone in it, computer players included. */
  players: number;
  /** The people in it (not computer players), and whether each has a move to make. */
  seats: { userId: string; yourMove: boolean }[];
}

const NEWER = 'where excluded.created_at > seats.created_at or (excluded.created_at = seats.created_at and excluded.version > seats.version)';

/**
 * The statements that write a game's seats: put them in the same batch as the game's own
 * save. They replace the game's rows only if this is newer, so someone who left drops out.
 */
export function seatStatements(db: D1Database, u: SeatsUpdate): D1PreparedStatement[] {
  return [
    db
      .prepare(`delete from seats where game = ? and ref = ? and (created_at < ? or (created_at = ? and version < ?))`)
      .bind(u.game, u.ref, u.createdAt, u.createdAt, u.version),
    ...u.seats.map((s) =>
      db
        .prepare(
          `insert into seats (game, ref, user_id, phase, your_move, players, version, created_at, updated_at)
           values (?, ?, ?, ?, ?, ?, ?, ?, ?)
           on conflict (game, ref, user_id) do update set phase = excluded.phase, your_move = excluded.your_move, players = excluded.players,
             version = excluded.version, created_at = excluded.created_at, updated_at = excluded.updated_at
           ${NEWER}`,
        )
        .bind(u.game, u.ref, s.userId, u.phase, s.yourMove ? 1 : 0, u.players, u.version, u.createdAt, u.updatedAt),
    ),
  ];
}

interface Row {
  game: string;
  ref: string;
  phase: 'waiting' | 'playing';
  your_move: number;
  players: number;
  updated_at: string;
  others: string | null;
}

/** `GET /api/seats`: the signed-in person's open games, their move first, then the newest. */
export async function handleSeats(request: Request, env: Env, user: WebeckeUser | null, now = new Date()): Promise<Response> {
  if (new URL(request.url).pathname !== '/api/seats') return fail('Not found', 404);
  if (request.method !== 'GET') return fail('Method not allowed', 405);
  if (!user) return fail('Sign in to see your games.', 401);
  const since = new Date(now.getTime() - SEAT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const rows = await env.DB.prepare(
    `select s.game, s.ref, s.phase, s.your_move, s.players, s.updated_at,
       (select json_group_array(o.user_id) from seats o
        where o.game = s.game and o.ref = s.ref and o.created_at = s.created_at and o.user_id <> s.user_id) as others
     from seats s
     where s.user_id = ? and s.phase in ('waiting', 'playing') and s.updated_at > ?
     order by s.your_move desc, s.updated_at desc limit 30`,
  )
    .bind(user.id, since)
    .all<Row>();
  const out: YourSeat[] = rows.results.flatMap((r) =>
    isGameId(r.game)
      ? [{ game: r.game, ref: r.ref, phase: r.phase, yourMove: r.your_move === 1, players: r.players, others: parseIds(r.others), updatedAt: r.updated_at }]
      : [],
  );
  return json(out);
}

function parseIds(raw: string | null): string[] {
  try {
    const v = JSON.parse(raw ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
