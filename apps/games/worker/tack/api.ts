/**
 * Tack's API, under /api/tack/:
 *
 * - GET  games              the lobby (anyone)
 * - POST games              start an online game: { variant, side } (signed in), or with
 *                            { variant, invite: [person] } with them, who play X (worker/invite.ts)
 * - GET  games/<id>/socket  a WebSocket to the game: to play, or to watch (anyone)
 * - POST computer           record a game against the computer, finished or forfeited (signed in)
 * - GET  records            your records (signed in)
 *
 * Each online game is a Durable Object (object.ts), which keeps the game and writes the
 * lobby's copy and the records to the database (tack_games, tack_records). Games against
 * the computer run in the browser; the page sends the moves, and this replays them to
 * check the game is real and over before recording it.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { LEVELS } from '../../shared/tack/ai';
import {
  ACTIVE_SHOWN_MS,
  ID_ALPHABET,
  ID_LENGTH,
  MAX_OPEN_GAMES,
  WAITING_SHOWN_MS,
  emptyTally,
  isGameId,
  isSidePick,
  parseComputerResult,
  type Lobby,
  type LobbyGame,
  type Records,
  type Status,
  type Tally,
} from '../../shared/tack/online';
import { VARIANTS, isVariant, replay, type Mark, type Variant } from '../../shared/tack/rules';
import type { Env } from '../env';
import { PLAYER_HEADER } from './object';
import type { Seat } from './game';
import { fail, json } from '../http';
import { readInvite } from '../invite';

/** Only a first name goes on the board; the app is public. */
const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';
const seatFor = (user: WebeckeUser): Seat => ({ id: user.id, name: firstName(user), picture: user.picture });

function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ID_LENGTH));
  return [...bytes].map((b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

interface GameRow {
  id: string;
  variant: Variant;
  status: Status;
  x_id: string | null;
  x_name: string | null;
  x_picture: string | null;
  o_id: string | null;
  o_name: string | null;
  o_picture: string | null;
  turn: Mark | null;
  moves: number;
  round: number;
  created_at: string;
  updated_at: string;
}
const GAME_COLUMNS = 'id, variant, status, x_id, x_name, x_picture, o_id, o_name, o_picture, turn, moves, round, created_at, updated_at';

function toLobbyGame(r: GameRow, user: WebeckeUser | null): LobbyGame {
  const player = (name: string | null, picture: string | null) => (name ? { name, picture } : null);
  return {
    id: r.id,
    variant: r.variant,
    status: r.status,
    players: { X: player(r.x_name, r.x_picture), O: player(r.o_name, r.o_picture) },
    turn: r.turn,
    you: !user ? null : r.x_id === user.id ? 'X' : r.o_id === user.id ? 'O' : null,
    moves: r.moves,
    round: r.round,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function handleTack(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const now = Date.now();

  if (pathname === '/api/tack/games' && method === 'GET') return json(await lobby(env, user, now));

  const socket = pathname.match(/^\/api\/tack\/games\/([a-z0-9]+)\/socket$/);
  if (socket && method === 'GET') {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return fail('Connect with a WebSocket.', 426);
    const id = socket[1]!;
    // Only games that exist: a made-up id shouldn't wake (and so create) an object.
    const known = isGameId(id) && (await env.DB.prepare('select 1 as x from tack_games where id = ?').bind(id).first());
    if (!known) return fail('That game doesn’t exist.', 404);
    const headers = new Headers({ upgrade: 'websocket' });
    if (user) headers.set(PLAYER_HEADER, JSON.stringify(seatFor(user)));
    // A fresh request, so nothing the browser sent but the upgrade reaches the game.
    return env.TACK_GAMES.get(env.TACK_GAMES.idFromName(id)).fetch('https://tack-game/socket', { headers });
  }

  if (pathname === '/api/tack/records' && method === 'GET') {
    if (!user) return fail('Sign in to see your records.', 401);
    return json(await records(env, user.id));
  }

  if (method !== 'POST' || (pathname !== '/api/tack/games' && pathname !== '/api/tack/computer')) return fail('Not found', 404);
  if (!user) return fail('Sign in to play.', 401);
  const body = (await request.json().catch(() => null)) as unknown;

  if (pathname === '/api/tack/computer') {
    const result = parseComputerResult(body);
    if (!result) return fail('That isn’t a game.', 400);
    const game = replay(result.variant, result.moves);
    if (!game) return fail('Those moves aren’t allowed.', 400);
    // A forfeit ends a game that's still on; anything else must have ended on the board.
    if (result.forfeit ? game.result : !game.result) return fail(result.forfeit ? 'That game was already over.' : 'That game isn’t over.', 400);
    const outcome = !game.result ? 'loss' : game.result.winner === 'draw' ? 'draw' : game.result.winner === result.mark ? 'win' : 'loss';
    // Played signed out and claimed by whoever signed in next: a loss (a forfeit too) would
    // only set their record back, so it isn't kept.
    if (result.claimed && outcome === 'loss') return json({ outcome, kept: false });
    await env.DB.prepare(
      `insert or ignore into tack_records (game, user_id, kind, variant, level, opponent_id, outcome, mark, moves, finished_at)
       values (?, ?, 'computer', ?, ?, null, ?, ?, ?, ?)`,
    )
      .bind(`computer:${result.id}`, user.id, result.variant, result.level, outcome, result.mark, result.moves.length, new Date(now).toISOString())
      .run();
    return json({ outcome });
  }

  // Start an online game.
  const { variant, side } = (body ?? {}) as Record<string, unknown>;
  if (!isVariant(variant)) return fail('Pick classic or ultimate.', 400);
  const invite = readInvite(body, { max: 1, self: user.id });
  if ('error' in invite) return fail(invite.error, 400);
  const guest = invite[0];
  if (!guest && !isSidePick(side)) return fail('Pick X, O or random.', 400);
  const open = await env.DB.prepare(
    `select count(*) as n from tack_games where (host_id = ? or x_id = ? or o_id = ?) and status in ('waiting', 'active') and updated_at > ?`,
  )
    .bind(user.id, user.id, user.id, new Date(now - ACTIVE_SHOWN_MS).toISOString())
    .first<{ n: number }>();
  if ((open?.n ?? 0) >= MAX_OPEN_GAMES) return fail(`You have ${MAX_OPEN_GAMES} games going. Finish or cancel one first.`, 429);
  const hostPlaysX = side === 'random' ? (crypto.getRandomValues(new Uint8Array(1))[0]! & 1) === 0 : side === 'X';
  for (let tries = 0; tries < 3; tries++) {
    const id = newId();
    const created = await env.TACK_GAMES.get(env.TACK_GAMES.idFromName(id)).create({ id, variant, host: seatFor(user), hostPlaysX, ...(guest ? { guest } : {}) });
    if (created) return json({ id }, 201);
  }
  return fail('Couldn’t start a game. Try again.', 500);
}

async function lobby(env: Env, user: WebeckeUser | null, now: number): Promise<Lobby> {
  const waitingSince = new Date(now - WAITING_SHOWN_MS).toISOString();
  const activeSince = new Date(now - ACTIVE_SHOWN_MS).toISOString();
  const [waiting, live, mine] = await Promise.all([
    env.DB.prepare(`select ${GAME_COLUMNS} from tack_games where status = 'waiting' and created_at > ? order by created_at desc limit 50`).bind(waitingSince).all<GameRow>(),
    env.DB.prepare(`select ${GAME_COLUMNS} from tack_games where status = 'active' and updated_at > ? order by updated_at desc limit 30`)
      .bind(activeSince)
      .all<GameRow>(),
    user
      ? env.DB.prepare(
          `select ${GAME_COLUMNS} from tack_games
           where (host_id = ? or x_id = ? or o_id = ?)
             and ((status = 'waiting' and created_at > ?) or (status in ('active', 'finished') and updated_at > ?))
           order by updated_at desc limit 50`,
        )
          .bind(user.id, user.id, user.id, waitingSince, activeSince)
          .all<GameRow>()
      : Promise.resolve({ results: [] as GameRow[] }),
  ]);
  const mineIds = new Set(mine.results.map((r) => r.id));
  return {
    mine: mine.results.map((r) => toLobbyGame(r, user)),
    waiting: waiting.results.filter((r) => !mineIds.has(r.id)).map((r) => toLobbyGame(r, user)),
    // Being played: other people's games with a move in the last two weeks.
    live: live.results.filter((r) => !mineIds.has(r.id)).map((r) => toLobbyGame(r, user)),
  };
}

async function records(env: Env, userId: string): Promise<Records> {
  const out: Records = {
    computer: Object.fromEntries(VARIANTS.map((v) => [v, Object.fromEntries(LEVELS.map((l) => [l, emptyTally()]))])) as Records['computer'],
    online: Object.fromEntries(VARIANTS.map((v) => [v, emptyTally()])) as Records['online'],
    opponents: [],
  };
  const add = (t: Tally, outcome: string, n: number) => {
    if (outcome === 'win') t.wins += n;
    else if (outcome === 'loss') t.losses += n;
    else t.draws += n;
  };
  const [byKind, byOpponent] = await Promise.all([
    env.DB.prepare('select kind, variant, level, outcome, count(*) as n from tack_records where user_id = ? group by kind, variant, level, outcome')
      .bind(userId)
      .all<{ kind: 'online' | 'computer'; variant: Variant; level: string | null; outcome: string; n: number }>(),
    env.DB.prepare(
      `select opponent_id, outcome, count(*) as n from tack_records where user_id = ? and kind = 'online' group by opponent_id, outcome`,
    )
      .bind(userId)
      .all<{ opponent_id: string; outcome: string; n: number }>(),
  ]);
  for (const r of byKind.results) {
    if (r.kind === 'online') add(out.online[r.variant], r.outcome, r.n);
    else if (r.level === 'easy' || r.level === 'medium' || r.level === 'hard') add(out.computer[r.variant][r.level], r.outcome, r.n);
  }
  const opponents = new Map<string, Tally & { id: string }>();
  for (const r of byOpponent.results) {
    const t = opponents.get(r.opponent_id) ?? { id: r.opponent_id, ...emptyTally() };
    add(t, r.outcome, r.n);
    opponents.set(r.opponent_id, t);
  }
  const played = (t: Tally) => t.wins + t.losses + t.draws;
  out.opponents = [...opponents.values()].sort((a, b) => played(b) - played(a)).slice(0, 50);
  return out;
}
