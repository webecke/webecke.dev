/**
 * Chess's API, under /api/chess/. Anyone can read the lobby and watch games; starting, joining, moving
 * and resigning need a signed-in person. Players are keyed by user.id.
 *
 * Every move is replayed with chess.js here, so the page can't make an illegal one, and
 * each write is one conditional UPDATE (D1 has no transactions): a move lands only if
 * the game is still at the ply the player saw.
 *
 * Undo: a player can take back their own last move until the other player moves (the
 * same conditional UPDATE decides which lands first). Their clock picks up where it was
 * when they moved, less the increment it earned; the other side gets back the time
 * that ran while it was briefly their turn.
 *
 * Clocks: the database keeps each side's time left as of `clock_since`; the side to move
 * has been using its own since then. A move stops the mover's clock (adding the
 * increment) and starts the other's. Nothing runs in the background, so a game whose
 * clock ran out is ended the next time anyone loads it (the page asks every 2 seconds).
 */
import type { WebeckeUser } from '@webecke/sdk';
import { Chess } from 'chess.js';
import {
  MAX_CLOCK_MINUTES,
  MAX_INCREMENT_SECONDS,
  MAX_OPEN_GAMES,
  MAX_PLY,
  START_FEN,
  WAITING_EXPIRES_MS,
  type Clock,
  type Color,
  type Game,
  type Lobby,
  type Player,
  type Status,
} from '../shared/chess';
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
  clock_minutes: number | null;
  clock_increment: number;
  white_ms: number | null;
  black_ms: number | null;
  clock_since: string | null;
}

const COLUMNS =
  'id, status, creator_id, white_id, white_name, white_picture, black_id, black_name, black_picture, moves, fen, ply, result, reason, created_at, updated_at, clock_minutes, clock_increment, white_ms, black_ms, clock_since';

const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w');

/** The clock as it stands at `now`: the running side's time keeps going down. */
function clockAt(r: Row, now: number): Clock | null {
  if (r.clock_minutes === null) return null;
  const running = r.status === 'active' && r.clock_since ? turnOf(r.fen) : null;
  let white = r.white_ms ?? 0;
  let black = r.black_ms ?? 0;
  if (running) {
    const spent = Math.max(0, now - Date.parse(r.clock_since!));
    if (running === 'w') white -= spent;
    else black -= spent;
  }
  return { minutes: r.clock_minutes, increment: r.clock_increment, white: Math.max(0, white), black: Math.max(0, black), running };
}

/** What the page sees: no account ids, just which side the person asking plays. */
function toGame(r: Row, user: WebeckeUser | null, now = Date.now()): Game {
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
    turn: turnOf(r.fen),
    clock: clockAt(r, now),
    result: r.result,
    reason: r.reason,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

/** Only a first name goes on the board; the app is public. */
const firstName = (user: WebeckeUser) => user.name.trim().split(/\s+/)[0]?.slice(0, 40) || 'Player';

async function getRow(env: Env, id: string): Promise<Row | null> {
  return env.DB.prepare(`select ${COLUMNS} from chess_games where id = ?`).bind(id).first<Row>();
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

/** True if `color` has nothing but its king, so it can't win even on time. */
function onlyKing(fen: string, color: Color): boolean {
  const board = fen.split(' ')[0]!;
  const pieces = color === 'w' ? board.match(/[PNBRQ]/g) : board.match(/[pnbrq]/g);
  return !pieces;
}

/**
 * If the side to move has run out of time, end the game: the other side wins, or it's a
 * draw if they have only their king. Returns the row as it is now.
 */
async function settleClock(env: Env, r: Row, now: number): Promise<Row> {
  const clock = clockAt(r, now);
  if (!clock?.running || clock[clock.running === 'w' ? 'white' : 'black'] > 0) return r;
  const out = clock.running;
  const other: Color = out === 'w' ? 'b' : 'w';
  const draw = onlyKing(r.fen, other);
  const result = draw ? '1/2-1/2' : other === 'w' ? '1-0' : '0-1';
  const reason = draw ? `${out === 'w' ? 'white' : 'black'} ran out of time, but ${other === 'w' ? 'white' : 'black'} has only a king` : 'time';
  await env.DB.prepare(
    `update chess_games set status = 'finished', result = ?, reason = ?, white_ms = ?, black_ms = ?, clock_since = null, updated_at = ?
     where id = ? and ply = ? and status = 'active'`,
  )
    .bind(result, reason, clock.white, clock.black, new Date(now).toISOString(), r.id, r.ply)
    .run();
  // Whether this update landed or a move did just before it, the row now says what happened.
  return (await getRow(env, r.id)) ?? r;
}

/** The clock fields to store when the game stops (resignation): each side's time left, nothing running. */
function stopClock(r: Row, now: number): [number | null, number | null] {
  const clock = clockAt(r, now);
  return clock ? [clock.white, clock.black] : [null, null];
}

/** Whole minutes and seconds within the limits, or an error message. */
function readTimeControl(body: Record<string, unknown>): { minutes: number; increment: number } | null | string {
  if (body.minutes === undefined || body.minutes === null) return null;
  const { minutes, increment = 0 } = body;
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > MAX_CLOCK_MINUTES)
    return `Pick between 1 and ${MAX_CLOCK_MINUTES} minutes, or no clock.`;
  if (typeof increment !== 'number' || !Number.isInteger(increment) || increment < 0 || increment > MAX_INCREMENT_SECONDS)
    return `The time added per move is 0 to ${MAX_INCREMENT_SECONDS} seconds.`;
  return { minutes, increment };
}

export async function handleChess(request: Request, env: Env, user: WebeckeUser | null): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const now = new Date();

  // The lobby: open to everyone.
  if (pathname === '/api/chess/games' && method === 'GET') {
    const since = new Date(now.getTime() - WAITING_EXPIRES_MS).toISOString();
    const waiting = await env.DB.prepare(`select ${COLUMNS} from chess_games where status = 'waiting' and created_at > ? order by created_at desc limit 50`)
      .bind(since)
      .all<Row>();
    const live = await env.DB.prepare(`select ${COLUMNS} from chess_games where status = 'active' order by updated_at desc limit 20`).all<Row>();
    let mine: Row[] = [];
    if (user) {
      mine = (
        await env.DB.prepare(
          `select ${COLUMNS} from chess_games where (white_id = ? or black_id = ?) and (status = 'active' or (status = 'waiting' and created_at > ?)) order by updated_at desc limit 50`,
        )
          .bind(user.id, user.id, since)
          .all<Row>()
      ).results;
    }
    // End games whose clock ran out while nobody was looking.
    const t = now.getTime();
    const settle = (rows: Row[]) => Promise.all(rows.map((r) => settleClock(env, r, t)));
    const playing = (rows: Row[]) => rows.filter((r) => r.status === 'active' || r.status === 'waiting');
    mine = playing(await settle(mine));
    const liveRows = playing(await settle(live.results));
    const mineIds = new Set(mine.map((r) => r.id));
    const lobby: Lobby = {
      mine: mine.map((r) => toGame(r, user, t)),
      waiting: waiting.results.filter((r) => !mineIds.has(r.id)).map((r) => toGame(r, user, t)),
      live: liveRows.filter((r) => !mineIds.has(r.id)).map((r) => toGame(r, user, t)),
    };
    return json(lobby);
  }

  const one = pathname.match(/^\/api\/chess\/games\/([0-9a-f-]{36})(?:\/(join|move|undo|resign|cancel))?$/);

  // One game: open to everyone, so people can watch.
  if (one && !one[2] && method === 'GET') {
    const row = await getRow(env, one[1]!);
    if (!row) return fail('That game doesn’t exist.', 404);
    return json({ game: toGame(await settleClock(env, row, now.getTime()), user, now.getTime()) });
  }

  const isWrite = (pathname === '/api/chess/games' || (one && one[2])) && method === 'POST';
  if (!isWrite) return fail('Not found', 404);
  // Everything below changes a game: it needs someone signed in.
  if (!user) return fail('Sign in to play.', 401);
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const stamp = now.toISOString();

  // Start a game.
  if (pathname === '/api/chess/games') {
    const want = body.color;
    if (want !== 'w' && want !== 'b' && want !== 'random') return fail('Pick white, black or random.', 400);
    const time = readTimeControl(body);
    if (typeof time === 'string') return fail(time, 400);
    const color: Color = want === 'random' ? (crypto.getRandomValues(new Uint8Array(1))[0]! & 1 ? 'w' : 'b') : want;
    const open = await env.DB.prepare(`select count(*) as n from chess_games where (white_id = ? or black_id = ?) and status in ('waiting', 'active')`)
      .bind(user.id, user.id)
      .first<{ n: number }>();
    if ((open?.n ?? 0) >= MAX_OPEN_GAMES) return fail(`You have ${MAX_OPEN_GAMES} games going. Finish or cancel one first.`, 429);
    const id = crypto.randomUUID();
    const me = [user.id, firstName(user), user.picture];
    const none = [null, null, null];
    const [white, black] = color === 'w' ? [me, none] : [none, me];
    await env.DB.prepare(
      `insert into chess_games (id, status, creator_id, white_id, white_name, white_picture, black_id, black_name, black_picture, moves, fen, ply, created_at, updated_at,
         clock_minutes, clock_increment, white_ms, black_ms)
       values (?, 'waiting', ?, ?, ?, ?, ?, ?, ?, '', ?, 0, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, user.id, ...white, ...black, START_FEN, stamp, stamp, time?.minutes ?? null, time?.increment ?? 0, ...(time ? [time.minutes * 60_000, time.minutes * 60_000] : [null, null]))
      .run();
    return json({ game: toGame((await getRow(env, id))!, user) }, 201);
  }

  const id = one![1]!;
  const action = one![2]!;
  const found = await getRow(env, id);
  if (!found) return fail('That game doesn’t exist.', 404);
  const row = await settleClock(env, found, now.getTime());
  if (row.status !== found.status) return json({ error: 'Time ran out, so the game is over.', game: toGame(row, user, now.getTime()) }, 409);

  if (action === 'join') {
    if (row.creator_id === user.id) return fail('You started this game. Wait for someone else to join.', 400);
    const expired = now.getTime() - Date.parse(row.created_at) > WAITING_EXPIRES_MS;
    if (row.status !== 'waiting' || expired) return fail('Someone else already joined, or the game ended.', 409);
    // Take whichever side is free, only while the game is still waiting: if two people
    // join at once, one update changes the row and the other changes nothing.
    const side = row.white_id ? 'black' : 'white';
    const res = await env.DB.prepare(
      `update chess_games set status = 'active', ${side}_id = ?, ${side}_name = ?, ${side}_picture = ?, updated_at = ?
       where id = ? and status = 'waiting' and ${side}_id is null`,
    )
      .bind(user.id, firstName(user), user.picture, stamp, id)
      .run();
    if (!res.meta.changes) return fail('Someone else already joined, or the game ended.', 409);
    return json({ game: toGame((await getRow(env, id))!, user) });
  }

  if (action === 'cancel') {
    if (row.creator_id !== user.id) return fail('Only the person who started a game can cancel it.', 403);
    const res = await env.DB.prepare(`update chess_games set status = 'cancelled', updated_at = ? where id = ? and status = 'waiting'`).bind(stamp, id).run();
    if (!res.meta.changes) return fail('Someone already joined, so it can’t be cancelled. You can resign instead.', 409);
    return json({ game: toGame((await getRow(env, id))!, user) });
  }

  const me: Color | null = row.white_id === user.id ? 'w' : row.black_id === user.id ? 'b' : null;
  if (!me) return fail('You’re not playing in this game.', 403);
  if (row.status !== 'active') return fail('This game isn’t being played.', 409);

  if (action === 'resign') {
    const [whiteMs, blackMs] = stopClock(row, now.getTime());
    const res = await env.DB.prepare(
      `update chess_games set status = 'finished', result = ?, reason = 'resignation', white_ms = ?, black_ms = ?, clock_since = null, updated_at = ?
       where id = ? and status = 'active'`,
    )
      .bind(me === 'w' ? '0-1' : '1-0', whiteMs, blackMs, stamp, id)
      .run();
    if (!res.meta.changes) return fail('This game already ended.', 409);
    return json({ game: toGame((await getRow(env, id))!, user) });
  }

  if (action === 'undo') {
    if (body.ply !== row.ply) return json({ error: 'The board changed. Here’s the latest.', game: toGame(row, user) }, 409);
    const moves = row.moves ? row.moves.split(' ') : [];
    // It's the other side's turn only right after this player moved, before they answer.
    if (!moves.length || turnOf(row.fen) === me) return json({ error: 'Your opponent already moved, so you can’t take yours back.', game: toGame(row, user) }, 409);
    const kept = moves.slice(0, -1).join(' ');
    const chess = replay(kept);
    const ply = row.ply - 1;
    let [whiteMs, blackMs, since] = [row.white_ms, row.black_ms, row.clock_since];
    if (row.clock_minutes !== null) {
      // The stored times are as of the move (clock_since): the mover's included the
      // increment, which only moves after white's first one earn. Keeping clock_since
      // runs the mover's clock again from the moment they moved; the other side's
      // stored time never had the seconds since then taken off it.
      const bonus = row.ply >= 2 ? row.clock_increment * 1000 : 0;
      if (me === 'w') whiteMs = Math.max(0, (whiteMs ?? 0) - bonus);
      else blackMs = Math.max(0, (blackMs ?? 0) - bonus);
      // No clock runs before white's first move.
      if (ply === 0) since = null;
    }
    const res = await env.DB.prepare(
      `update chess_games set moves = ?, fen = ?, ply = ?, white_ms = ?, black_ms = ?, clock_since = ?, updated_at = ?
       where id = ? and ply = ? and status = 'active'`,
    )
      .bind(kept, chess.fen(), ply, whiteMs, blackMs, since, stamp, id, row.ply)
      .run();
    if (!res.meta.changes) {
      const latest = await getRow(env, id);
      return json({ error: 'Your opponent already moved, so you can’t take yours back.', game: latest && toGame(latest, user) }, 409);
    }
    // The mover's clock may have run out while they thought about taking it back.
    const after = await settleClock(env, (await getRow(env, id))!, now.getTime());
    return json({ game: toGame(after, user, now.getTime()) });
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
  // Stop the mover's clock, add the increment, and start the other side's. White's
  // first move uses no time, so the increment starts with the next one.
  const clock = clockAt(row, now.getTime());
  let [whiteMs, blackMs] = [row.white_ms, row.black_ms];
  if (clock) {
    const bonus = clock.running ? clock.increment * 1000 : 0;
    whiteMs = clock.white + (me === 'w' ? bonus : 0);
    blackMs = clock.black + (me === 'b' ? bonus : 0);
  }
  const since = clock && !end ? stamp : null;
  const res = await env.DB.prepare(
    `update chess_games set moves = ?, fen = ?, ply = ?, status = ?, result = ?, reason = ?, white_ms = ?, black_ms = ?, clock_since = ?, updated_at = ?
     where id = ? and ply = ? and status = 'active'`,
  )
    .bind(row.moves ? `${row.moves} ${move}` : move, chess.fen(), ply, end ? 'finished' : 'active', end?.result ?? null, end?.reason ?? null, whiteMs, blackMs, since, stamp, id, row.ply)
    .run();
  if (!res.meta.changes) {
    const latest = await getRow(env, id);
    return json({ error: 'The board changed. Here’s the latest.', game: latest && toGame(latest, user) }, 409);
  }
  return json({ game: toGame((await getRow(env, id))!, user) });
}
