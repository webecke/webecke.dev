/**
 * The app's API. Anyone can read the lobby and watch games; starting, joining, moving
 * and resigning need a signed-in person. Players are keyed by user.id.
 *
 * Every move is replayed with chess.js here, so the page can't make an illegal one, and
 * each write is one conditional UPDATE (D1 has no transactions): a move lands only if
 * the game is still at the ply the player saw.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { Chess } from 'chess.js';
import { MAX_OPEN_GAMES, MAX_PLY, START_FEN, WAITING_EXPIRES_MS, type Color, type Game, type Lobby, type Player, type Status } from '../shared/games';
import type { Env } from './env';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
const fail = (error: string, status: number) => json({ error }, status);

interface Row {
  id: string;
  status: Status;
  creator_id: string;
  white_id: string | null;
  white_name: string | null;
  white_picture: string | null;
  black_id: string | null;
  black_name: string | null;
  black_picture: string | null;
  moves: string;
  fen: string;
  ply: number;
  result: Game['result'];
  reason: string | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS =
  'id, status, creator_id, white_id, white_name, white_picture, black_id, black_name, black_picture, moves, fen, ply, result, reason, created_at, updated_at';

/** What the page sees: no account ids, just which side the person asking plays. */
function toGame(r: Row, user: WebeckeUser | null): Game {
  const player = (id: string | null, name: string | null, picture: string | null): Player | null =>
    id ? { name: name ?? 'Player', picture } : null;
  const you: Color | null = !user ? null : r.white_id === user.id ? 'w' : r.black_id === user.id ? 'b' : null;
  return {
    id: r.id,
    status: r.status,
    you,
    yours: !!user && r.creator_id === user.id,
    white: player(r.white_id, r.white_name, r.white_picture),
    black: player(r.black_id, r.black_name, r.black_picture),
    fen: r.fen,
    moves: r.moves ? r.moves.split(' ') : [],
    ply: r.ply,
    turn: r.fen.split(' ')[1] === 'b' ? 'b' : 'w',
    result: r.result,
    reason: r.reason,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Only a first name goes on the board; the app is public. */
const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';

async function getRow(env: Env, id: string): Promise<Row | null> {
  return env.DB.prepare(`select ${COLUMNS} from games where id = ?`).bind(id).first<Row>();
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

/** The game replayed from its moves, so repetition and the fifty-move rule count. */
function replay(moves: string): Chess {
  const chess = new Chess();
  for (const m of moves ? moves.split(' ') : []) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return chess;
}

/** How the game ended, if it has. `mover` just moved. */
function ending(chess: Chess, mover: Color, ply: number): { result: NonNullable<Game['result']>; reason: string } | null {
  if (chess.isCheckmate()) return { result: mover === 'w' ? '1-0' : '0-1', reason: 'checkmate' };
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'not enough pieces to checkmate' };
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'the same position three times' };
  if (chess.isDrawByFiftyMoves()) return { result: '1/2-1/2', reason: 'fifty moves without a capture or pawn move' };
  if (ply >= MAX_PLY) return { result: '1/2-1/2', reason: 'the game reached its move limit' };
  return null;
}

export async function handleApi(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const now = new Date();

  // The lobby: open to everyone.
  if (pathname === '/api/games' && method === 'GET') {
    const since = new Date(now.getTime() - WAITING_EXPIRES_MS).toISOString();
    const waiting = await env.DB.prepare(`select ${COLUMNS} from games where status = 'waiting' and created_at > ? order by created_at desc limit 50`)
      .bind(since)
      .all<Row>();
    const live = await env.DB.prepare(`select ${COLUMNS} from games where status = 'active' order by updated_at desc limit 20`).all<Row>();
    let mine: Row[] = [];
    if (user) {
      mine = (
        await env.DB.prepare(
          `select ${COLUMNS} from games where (white_id = ? or black_id = ?) and (status = 'active' or (status = 'waiting' and created_at > ?)) order by updated_at desc limit 50`,
        )
          .bind(user.id, user.id, since)
          .all<Row>()
      ).results;
    }
    const mineIds = new Set(mine.map((r) => r.id));
    const lobby: Lobby = {
      mine: mine.map((r) => toGame(r, user)),
      waiting: waiting.results.filter((r) => !mineIds.has(r.id)).map((r) => toGame(r, user)),
      live: live.results.filter((r) => !mineIds.has(r.id)).map((r) => toGame(r, user)),
    };
    return json(lobby);
  }

  const one = pathname.match(/^\/api\/games\/([0-9a-f-]{36})(?:\/(join|move|resign|cancel))?$/);

  // One game: open to everyone, so people can watch.
  if (one && !one[2] && method === 'GET') {
    const row = await getRow(env, one[1]!);
    return row ? json({ game: toGame(row, user) }) : fail('That game doesn’t exist.', 404);
  }

  const isWrite = (pathname === '/api/games' || (one && one[2])) && method === 'POST';
  if (!isWrite) return fail('Not found', 404);
  // Everything below changes a game: it needs someone signed in.
  if (!user) return fail('Sign in to play.', 401);
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const stamp = now.toISOString();

  // Start a game.
  if (pathname === '/api/games') {
    const want = body.color;
    if (want !== 'w' && want !== 'b' && want !== 'random') return fail('Pick white, black or random.', 400);
    const color: Color = want === 'random' ? (crypto.getRandomValues(new Uint8Array(1))[0]! & 1 ? 'w' : 'b') : want;
    const open = await env.DB.prepare(`select count(*) as n from games where (white_id = ? or black_id = ?) and status in ('waiting', 'active')`)
      .bind(user.id, user.id)
      .first<{ n: number }>();
    if ((open?.n ?? 0) >= MAX_OPEN_GAMES) return fail(`You have ${MAX_OPEN_GAMES} games going. Finish or cancel one first.`, 429);
    const id = crypto.randomUUID();
    const me = [user.id, firstName(user), user.picture];
    const none = [null, null, null];
    const [white, black] = color === 'w' ? [me, none] : [none, me];
    await env.DB.prepare(
      `insert into games (id, status, creator_id, white_id, white_name, white_picture, black_id, black_name, black_picture, moves, fen, ply, created_at, updated_at)
       values (?, 'waiting', ?, ?, ?, ?, ?, ?, ?, '', ?, 0, ?, ?)`,
    )
      .bind(id, user.id, ...white, ...black, START_FEN, stamp, stamp)
      .run();
    return json({ game: toGame((await getRow(env, id))!, user) }, 201);
  }

  const id = one![1]!;
  const action = one![2]!;
  const row = await getRow(env, id);
  if (!row) return fail('That game doesn’t exist.', 404);

  if (action === 'join') {
    if (row.creator_id === user.id) return fail('You started this game. Wait for someone else to join.', 400);
    const expired = now.getTime() - Date.parse(row.created_at) > WAITING_EXPIRES_MS;
    if (row.status !== 'waiting' || expired) return fail('Someone else already joined, or the game ended.', 409);
    // Take whichever side is free, only while the game is still waiting: if two people
    // join at once, one update changes the row and the other changes nothing.
    const side = row.white_id ? 'black' : 'white';
    const res = await env.DB.prepare(
      `update games set status = 'active', ${side}_id = ?, ${side}_name = ?, ${side}_picture = ?, updated_at = ?
       where id = ? and status = 'waiting' and ${side}_id is null`,
    )
      .bind(user.id, firstName(user), user.picture, stamp, id)
      .run();
    if (!res.meta.changes) return fail('Someone else already joined, or the game ended.', 409);
    return json({ game: toGame((await getRow(env, id))!, user) });
  }

  if (action === 'cancel') {
    if (row.creator_id !== user.id) return fail('Only the person who started a game can cancel it.', 403);
    const res = await env.DB.prepare(`update games set status = 'cancelled', updated_at = ? where id = ? and status = 'waiting'`).bind(stamp, id).run();
    if (!res.meta.changes) return fail('Someone already joined, so it can’t be cancelled. You can resign instead.', 409);
    return json({ game: toGame((await getRow(env, id))!, user) });
  }

  const me: Color | null = row.white_id === user.id ? 'w' : row.black_id === user.id ? 'b' : null;
  if (!me) return fail('You’re not playing in this game.', 403);
  if (row.status !== 'active') return fail('This game isn’t being played.', 409);

  if (action === 'resign') {
    const res = await env.DB.prepare(`update games set status = 'finished', result = ?, reason = 'resignation', updated_at = ? where id = ? and status = 'active'`)
      .bind(me === 'w' ? '0-1' : '1-0', stamp, id)
      .run();
    if (!res.meta.changes) return fail('This game already ended.', 409);
    return json({ game: toGame((await getRow(env, id))!, user) });
  }

  // action === 'move'
  const move = body.move;
  if (typeof move !== 'string' || !UCI.test(move)) return fail('That’s not a move.', 400);
  if (body.ply !== row.ply) return json({ error: 'The board changed. Here’s the latest.', game: toGame(row, user) }, 409);
  const chess = replay(row.moves);
  if (chess.turn() !== me) return fail('It’s not your turn.', 409);
  try {
    chess.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] });
  } catch {
    return fail('That move isn’t allowed.', 400);
  }
  const ply = row.ply + 1;
  const end = ending(chess, me, ply);
  const res = await env.DB.prepare(
    `update games set moves = ?, fen = ?, ply = ?, status = ?, result = ?, reason = ?, updated_at = ?
     where id = ? and ply = ? and status = 'active'`,
  )
    .bind(row.moves ? `${row.moves} ${move}` : move, chess.fen(), ply, end ? 'finished' : 'active', end?.result ?? null, end?.reason ?? null, stamp, id, row.ply)
    .run();
  if (!res.meta.changes) {
    const latest = await getRow(env, id);
    return json({ error: 'The board changed. Here’s the latest.', game: latest && toGame(latest, user) }, 409);
  }
  return json({ game: toGame((await getRow(env, id))!, user) });
}
