// Chess (worker/chess.ts): the Worker through its real entry (webeckeApp), with the real migrations on SQLite.
import { beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { START_FEN, type Game, type Lobby } from '../shared/chess';
import { isLegal, premoveTargets, premoveUci } from '../src/games/chess/premove';
import worker from '../worker/index';
import type { Env } from '../worker/env';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

const person = (id: string, name: string) =>
  JSON.stringify({ id, name, email: `${id}@example.com`, picture: `https://account.webecke.dev/avatars/${id}.webp`, groups: [] });
const SAM = person('sam', 'Sam Example');
const ALEX = person('alex', 'Alex Sample Person');
const JO = person('jo', 'Jo Example');
const NOBODY = 'anonymous';

let db: { d1: D1Database; raw: DatabaseSync };
beforeEach(() => {
  const t = testDb();
  db = { d1: t.db, raw: t.raw };
});

async function call(path: string, user: string, init?: { method?: string; body?: unknown }) {
  const req = new Request(`http://localhost:8787${path}`, {
    method: init?.method ?? 'GET',
    headers: { 'content-type': 'application/json' },
    body: init?.body === undefined ? undefined : typeof init.body === 'string' ? init.body : JSON.stringify(init.body),
  });
  const env = { DB: db.d1, ASSETS: assets, WEBECKE_DEV_USER: user } as unknown as Env;
  const res = await worker.fetch!(req as Request<unknown, IncomingRequestCfProperties>, env, ctx);
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text };
}
const post = (path: string, user: string, body: unknown = {}) => call(path, user, { method: 'POST', body });

/** Sam starts as white and Alex joins: an active game. */
async function startGame(): Promise<Game> {
  const made = await post('/api/chess/games', SAM, { color: 'w' });
  const joined = await post(`/api/chess/games/${made.body.game.id}/join`, ALEX);
  expect(joined.status).toBe(200);
  return joined.body.game;
}
async function play(game: Game, moves: string[]): Promise<Game> {
  let g = game;
  for (const m of moves) {
    const who = g.turn === 'w' ? SAM : ALEX;
    const res = await post(`/api/chess/games/${g.id}/move`, who, { move: m, ply: g.ply });
    expect(res.status, `${m}: ${JSON.stringify(res.body)}`).toBe(200);
    g = res.body.game;
  }
  return g;
}

describe('the page', () => {
  it('is public: anyone gets the page, with security headers', async () => {
    const res = await call('/', NOBODY);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });
});

describe('starting and joining', () => {
  it('needs someone signed in to start, join, move, undo or resign', async () => {
    const { body } = await post('/api/chess/games', SAM, { color: 'w' });
    for (const path of ['/api/chess/games', `/api/chess/games/${body.game.id}/join`, `/api/chess/games/${body.game.id}/move`, `/api/chess/games/${body.game.id}/undo`, `/api/chess/games/${body.game.id}/resign`, `/api/chess/games/${body.game.id}/cancel`]) {
      const res = await post(path, NOBODY, { color: 'w', move: 'e2e4', ply: 0 });
      expect(res.status, path).toBe(401);
    }
    expect((db.raw.prepare('select status from chess_games').all() as { status: string }[])[0]!.status).toBe('waiting');
  });

  it('starts a waiting game that anyone can see, without account ids or full names', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'b' });
    expect(made.status).toBe(201);
    expect(made.body.game).toMatchObject({ status: 'waiting', you: 'b', yours: true, white: null, black: { name: 'Sam' }, ply: 0, turn: 'w' });
    const lobby = (await call('/api/chess/games', NOBODY)).body as Lobby;
    expect(lobby.waiting.map((g) => g.id)).toEqual([made.body.game.id]);
    expect(lobby.mine).toEqual([]);
    const text = JSON.stringify(lobby);
    expect(text).not.toContain('sam@example.com');
    expect(text).not.toContain('"sam"');
    expect(text).not.toContain('Example');
  });

  it('puts your own games under "mine", not in the open list', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w' });
    const lobby = (await call('/api/chess/games', SAM)).body as Lobby;
    expect(lobby.mine.map((g) => g.id)).toEqual([made.body.game.id]);
    expect(lobby.waiting).toEqual([]);
  });

  it('refuses a bad colour', async () => {
    for (const color of [undefined, 'red', 1]) expect((await post('/api/chess/games', SAM, { color })).status).toBe(400);
    expect((await post('/api/chess/games', SAM, 'not json')).status).toBe(400);
  });

  it('picks a side for "random"', async () => {
    const { body } = await post('/api/chess/games', SAM, { color: 'random' });
    expect(['w', 'b']).toContain(body.game.you);
  });

  it('lets someone else join and take the free side; the game starts', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'b' });
    const joined = await post(`/api/chess/games/${made.body.game.id}/join`, ALEX);
    expect(joined.body.game).toMatchObject({ status: 'active', you: 'w', yours: false, white: { name: 'Alex' }, black: { name: 'Sam' } });
  });

  it('won’t let you join your own game', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w' });
    expect((await post(`/api/chess/games/${made.body.game.id}/join`, SAM)).status).toBe(400);
  });

  it('lets only one person join', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w' });
    const [a, j] = await Promise.all([post(`/api/chess/games/${made.body.game.id}/join`, ALEX), post(`/api/chess/games/${made.body.game.id}/join`, JO)]);
    expect([a.status, j.status].sort()).toEqual([200, 409]);
  });

  it('drops waiting games after a day, and won’t let anyone join them', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w' });
    db.raw.exec(`update chess_games set created_at = '2020-01-01T00:00:00.000Z'`);
    expect(((await call('/api/chess/games', NOBODY)).body as Lobby).waiting).toEqual([]);
    expect((await post(`/api/chess/games/${made.body.game.id}/join`, ALEX)).status).toBe(409);
  });

  it('lets the starter cancel a waiting game, and nobody else', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w' });
    expect((await post(`/api/chess/games/${made.body.game.id}/cancel`, ALEX)).status).toBe(403);
    const cancelled = await post(`/api/chess/games/${made.body.game.id}/cancel`, SAM);
    expect(cancelled.body.game.status).toBe('cancelled');
    expect((await post(`/api/chess/games/${made.body.game.id}/join`, ALEX)).status).toBe(409);
  });

  it('can’t cancel once someone joined', async () => {
    const game = await startGame();
    expect((await post(`/api/chess/games/${game.id}/cancel`, SAM)).status).toBe(409);
  });

  it('limits how many games one person has going', async () => {
    for (let i = 0; i < 20; i++) expect((await post('/api/chess/games', SAM, { color: 'w' })).status).toBe(201);
    expect((await post('/api/chess/games', SAM, { color: 'w' })).status).toBe(429);
  });

  it('answers 404 for unknown games and paths', async () => {
    expect((await call('/api/chess/games/0b6f2a9e-4c1d-4e8b-9a77-2f4f1c3d5e6a', NOBODY)).status).toBe(404);
    expect((await call('/api/nope', NOBODY)).status).toBe(404);
    expect((await call('/api/chess/games/not-an-id', NOBODY)).status).toBe(404);
  });
});

describe('playing', () => {
  it('plays legal moves in turn, and anyone can watch', async () => {
    const game = await play(await startGame(), ['e2e4', 'e7e5']);
    expect(game.moves).toEqual(['e2e4', 'e7e5']);
    expect(game.ply).toBe(2);
    const watched = (await call(`/api/chess/games/${game.id}`, NOBODY)).body.game as Game;
    expect(watched).toMatchObject({ you: null, ply: 2, turn: 'w', fen: game.fen });
  });

  it('refuses illegal moves, garbage, and moves out of turn', async () => {
    const game = await startGame();
    expect((await post(`/api/chess/games/${game.id}/move`, SAM, { move: 'e2e5', ply: 0 })).status).toBe(400);
    expect((await post(`/api/chess/games/${game.id}/move`, SAM, { move: 'castle!', ply: 0 })).status).toBe(400);
    expect((await post(`/api/chess/games/${game.id}/move`, ALEX, { move: 'e7e5', ply: 0 })).status).toBe(409);
    expect((await post(`/api/chess/games/${game.id}/move`, JO, { move: 'e2e4', ply: 0 })).status).toBe(403);
    expect((await call(`/api/chess/games/${game.id}`, NOBODY)).body.game.ply).toBe(0);
  });

  it('refuses a move made on an old board, and sends the latest', async () => {
    const game = await play(await startGame(), ['e2e4']);
    const res = await post(`/api/chess/games/${game.id}/move`, ALEX, { move: 'e7e5', ply: 0 });
    expect(res.status).toBe(409);
    expect(res.body.game.ply).toBe(1);
  });

  it('lands only one of two moves sent at once', async () => {
    const game = await startGame();
    const [a, b] = await Promise.all([
      post(`/api/chess/games/${game.id}/move`, SAM, { move: 'e2e4', ply: 0 }),
      post(`/api/chess/games/${game.id}/move`, SAM, { move: 'd2d4', ply: 0 }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await call(`/api/chess/games/${game.id}`, NOBODY)).body.game.moves).toHaveLength(1);
  });

  it('ends the game on checkmate', async () => {
    const game = await play(await startGame(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(game).toMatchObject({ status: 'finished', result: '0-1', reason: 'checkmate' });
    expect((await post(`/api/chess/games/${game.id}/move`, SAM, { move: 'a2a3', ply: game.ply })).status).toBe(409);
  });

  it('promotes a pawn to the piece asked for', async () => {
    const game = await play(await startGame(), ['h2h4', 'g7g5', 'h4g5', 'h7h6', 'g5h6', 'f8g7', 'h6g7', 'g8f6']);
    const res = await post(`/api/chess/games/${game.id}/move`, SAM, { move: 'g7h8n', ply: game.ply });
    expect(res.status).toBe(200);
    expect(res.body.game.fen.split('/')[0]).toBe('rnbqk2N');
  });

  it('calls a draw on threefold repetition', async () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const game = await play(await startGame(), [...shuffle, ...shuffle]);
    expect(game).toMatchObject({ status: 'finished', result: '1/2-1/2', reason: 'the same position three times' });
  });

  it('lets a player resign, and only a player', async () => {
    const game = await startGame();
    expect((await post(`/api/chess/games/${game.id}/resign`, JO)).status).toBe(403);
    const res = await post(`/api/chess/games/${game.id}/resign`, ALEX);
    expect(res.body.game).toMatchObject({ status: 'finished', result: '1-0', reason: 'resignation' });
    expect((await post(`/api/chess/games/${game.id}/resign`, SAM)).status).toBe(409);
  });

  it('shows active games to watch, and drops finished ones', async () => {
    const game = await startGame();
    expect(((await call('/api/chess/games', JO)).body as Lobby).live.map((g) => g.id)).toEqual([game.id]);
    await post(`/api/chess/games/${game.id}/resign`, SAM);
    expect(((await call('/api/chess/games', JO)).body as Lobby).live).toEqual([]);
  });
});

describe('taking a move back', () => {
  const undo = (g: Game, who: string, ply = g.ply) => post(`/api/chess/games/${g.id}/undo`, who, { ply });

  it('lets a player take back their move until the other player moves', async () => {
    const game = await play(await startGame(), ['e2e4', 'e7e5', 'g1f3']);
    const res = await undo(game, SAM);
    expect(res.status).toBe(200);
    expect(res.body.game).toMatchObject({ ply: 2, moves: ['e2e4', 'e7e5'], turn: 'w', status: 'active' });
    // And then play something else.
    const again = await play(res.body.game, ['d2d4']);
    expect(again.moves).toEqual(['e2e4', 'e7e5', 'd2d4']);
  });

  it('takes back white’s first move, back to the start', async () => {
    const res = await undo(await play(await startGame(), ['e2e4']), SAM);
    expect(res.body.game).toMatchObject({ ply: 0, moves: [], turn: 'w' });
    expect(res.body.game.fen).toBe(START_FEN);
  });

  it('won’t take back a move once the other player answered', async () => {
    const game = await play(await startGame(), ['e2e4', 'e7e5']);
    const res = await undo(game, SAM);
    expect(res.status).toBe(409);
    expect(res.body.game.ply).toBe(2);
  });

  it('won’t take back the other player’s move, or one on an old board', async () => {
    const game = await play(await startGame(), ['e2e4']);
    expect((await undo(game, ALEX)).status).toBe(409);
    expect((await undo(game, SAM, 0)).status).toBe(409);
    expect((await undo(game, JO)).status).toBe(403);
    expect((await undo(game, NOBODY)).status).toBe(401);
    expect((await call(`/api/chess/games/${game.id}`, NOBODY)).body.game.ply).toBe(1);
  });

  it('lands only one of a take-back and the answer sent at once', async () => {
    const game = await play(await startGame(), ['e2e4']);
    const [back, answer] = await Promise.all([undo(game, SAM), post(`/api/chess/games/${game.id}/move`, ALEX, { move: 'e7e5', ply: 1 })]);
    expect([back.status, answer.status].sort()).toEqual([200, 409]);
  });

  it('can’t take back a move that ended the game', async () => {
    const game = await play(await startGame(), ['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(game.status).toBe('finished');
    expect((await undo(game, ALEX)).status).toBe(409);
  });

  it('gives the clocks back: the mover’s runs again from their move, less the increment; the other side loses nothing', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w', minutes: 5, increment: 2 });
    const game = await play((await post(`/api/chess/games/${made.body.game.id}/join`, ALEX)).body.game, ['e2e4', 'e7e5']);
    // White thought 30 seconds, then moved (earning 2).
    db.raw.exec(`update chess_games set clock_since = '${new Date(Date.now() - 30_000).toISOString()}' where id = '${game.id}'`);
    const moved = (await post(`/api/chess/games/${game.id}/move`, SAM, { move: 'g1f3', ply: 2 })).body.game as Game;
    const whiteAfterMove = moved.clock!.white;
    // Black's clock ran 10 seconds before white took it back.
    db.raw.exec(`update chess_games set clock_since = '${new Date(Date.now() - 10_000).toISOString()}' where id = '${game.id}'`);
    const res = await undo(moved, SAM);
    expect(res.status).toBe(200);
    const clock = res.body.game.clock;
    expect(clock.running).toBe('w');
    // Black gets back every millisecond since white's move (the move's answer had already ticked a few off).
    expect(clock.black).toBeGreaterThanOrEqual(moved.clock!.black);
    expect(clock.black).toBeLessThan(moved.clock!.black + 1_000);
    // Back to before the increment, and the 10 seconds since count as white's.
    expect(clock.white).toBeGreaterThan(whiteAfterMove - 2_000 - 11_000);
    expect(clock.white).toBeLessThanOrEqual(whiteAfterMove - 2_000 - 10_000);
  });

  it('stops the clocks when white’s first move is taken back', async () => {
    const made = await post('/api/chess/games', SAM, { color: 'w', minutes: 5, increment: 2 });
    const game = await play((await post(`/api/chess/games/${made.body.game.id}/join`, ALEX)).body.game, ['e2e4']);
    const res = await undo(game, SAM);
    expect(res.body.game.clock).toEqual({ minutes: 5, increment: 2, white: 300_000, black: 300_000, running: null });
  });
});

describe('premoves', () => {
  const sorted = (l: string[]) => [...l].sort();

  it('offers every square along a piece’s lines, ignoring what’s in the way', () => {
    // The rook on a1 at the start is boxed in, but could premove up the file or along the rank.
    expect(sorted(premoveTargets(START_FEN, 'a1', 'w'))).toEqual(sorted(['a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'b1', 'c1', 'd1', 'e1', 'f1', 'g1', 'h1']));
    expect(premoveTargets(START_FEN, 'g1', 'w').sort()).toEqual(['e2', 'f3', 'h3']);
  });

  it('offers pawn steps and captures, and castling', () => {
    expect(sorted(premoveTargets(START_FEN, 'e2', 'w'))).toEqual(['d3', 'e3', 'e4', 'f3']);
    expect(sorted(premoveTargets(START_FEN, 'e7', 'b'))).toEqual(['d6', 'e5', 'e6', 'f6']);
    expect(premoveTargets(START_FEN, 'e1', 'w')).toEqual(expect.arrayContaining(['g1', 'c1', 'd1', 'f1']));
  });

  it('offers nothing for the other side’s pieces or an empty square', () => {
    expect(premoveTargets(START_FEN, 'e7', 'w')).toEqual([]);
    expect(premoveTargets(START_FEN, 'e4', 'w')).toEqual([]);
  });

  it('makes a pawn reaching the end a queen', () => {
    expect(premoveUci('8/4P3/8/8/8/8/8/k6K b - - 0 1', 'e7', 'e8')).toBe('e7e8q');
    expect(premoveUci(START_FEN, 'e2', 'e4')).toBe('e2e4');
  });

  it('plays a premove only if it’s legal once the other player has moved', () => {
    const afterE5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(isLegal(afterE5, 'g1f3')).toBe(true);
    expect(isLegal(afterE5, 'e4e5')).toBe(false);
  });
});

describe('clocks', () => {
  /** Sam (white) and Alex (black), 5 minutes each plus 2 seconds a move. */
  async function startTimed(): Promise<Game> {
    const made = await post('/api/chess/games', SAM, { color: 'w', minutes: 5, increment: 2 });
    expect(made.status).toBe(201);
    return (await post(`/api/chess/games/${made.body.game.id}/join`, ALEX)).body.game;
  }
  /** Pretend the clock that's running started `ms` ago. */
  const backdate = (id: string, ms: number) =>
    db.raw.exec(`update chess_games set clock_since = '${new Date(Date.now() - ms).toISOString()}' where id = '${id}'`);
  const get = async (id: string, user = NOBODY) => (await call(`/api/chess/games/${id}`, user)).body.game as Game;

  it('has no clock unless one is picked', async () => {
    const game = await startGame();
    expect(game.clock).toBeNull();
    expect((await play(game, ['e2e4'])).clock).toBeNull();
  });

  it('refuses a bad time control', async () => {
    for (const body of [{ minutes: 0 }, { minutes: 181 }, { minutes: 2.5 }, { minutes: '5' }, { minutes: 5, increment: -1 }, { minutes: 5, increment: 61 }])
      expect((await post('/api/chess/games', SAM, { color: 'w', ...body })).status, JSON.stringify(body)).toBe(400);
  });

  it('starts no clock until white’s first move, then runs black’s', async () => {
    const game = await startTimed();
    expect(game.clock).toEqual({ minutes: 5, increment: 2, white: 300_000, black: 300_000, running: null });
    const moved = await play(game, ['e2e4']);
    expect(moved.clock).toMatchObject({ white: 300_000, running: 'b' });
    backdate(game.id, 10_000);
    const watched = await get(game.id);
    expect(watched.clock!.black).toBeGreaterThan(289_000);
    expect(watched.clock!.black).toBeLessThanOrEqual(290_000);
    expect(watched.clock!.white).toBe(300_000);
  });

  it('stops the mover’s clock on a move, adds the increment, and starts the other one', async () => {
    const game = await play(await startTimed(), ['e2e4']);
    backdate(game.id, 30_000);
    const res = await post(`/api/chess/games/${game.id}/move`, ALEX, { move: 'e7e5', ply: 1 });
    expect(res.status).toBe(200);
    const clock = res.body.game.clock;
    expect(clock.running).toBe('w');
    expect(clock.black).toBeGreaterThan(271_000);
    expect(clock.black).toBeLessThanOrEqual(272_000);
    // Black's clock is stopped now: time passing doesn't change it.
    backdate(game.id, 60_000);
    const later = await get(game.id);
    expect(later.clock!.black).toBe(clock.black);
    expect(later.clock!.white).toBeLessThanOrEqual(240_000);
  });

  it('ends the game when the clock runs out, and refuses moves after', async () => {
    const game = await play(await startTimed(), ['e2e4']);
    backdate(game.id, 301_000);
    const ended = await get(game.id);
    expect(ended).toMatchObject({ status: 'finished', result: '1-0', reason: 'time' });
    expect(ended.clock).toMatchObject({ black: 0, white: 300_000, running: null });
    const res = await post(`/api/chess/games/${game.id}/move`, ALEX, { move: 'e7e5', ply: 1 });
    expect(res.status).toBe(409);
  });

  it('refuses a move made after the time ran out, even before anyone looked', async () => {
    const game = await play(await startTimed(), ['e2e4']);
    backdate(game.id, 301_000);
    const res = await post(`/api/chess/games/${game.id}/move`, ALEX, { move: 'e7e5', ply: 1 });
    expect(res.status).toBe(409);
    expect(res.body.game).toMatchObject({ status: 'finished', result: '1-0', reason: 'time', ply: 1 });
  });

  it('calls it a draw on time if the other side has only a king', async () => {
    const game = await play(await startTimed(), ['e2e4']);
    db.raw.exec(`update chess_games set fen = '4k3/8/8/8/8/8/8/4K2q b - - 0 40' where id = '${game.id}'`);
    backdate(game.id, 301_000);
    expect(await get(game.id)).toMatchObject({ status: 'finished', result: '1/2-1/2' });
  });

  it('ends timed-out games in the lobby too', async () => {
    const game = await play(await startTimed(), ['e2e4']);
    backdate(game.id, 301_000);
    const lobby = (await call('/api/chess/games', SAM)).body as Lobby;
    expect(lobby.mine).toEqual([]);
    expect(lobby.live).toEqual([]);
    expect((await get(game.id)).reason).toBe('time');
  });

  it('stops both clocks on resignation', async () => {
    const game = await play(await startTimed(), ['e2e4']);
    backdate(game.id, 20_000);
    const res = await post(`/api/chess/games/${game.id}/resign`, ALEX);
    expect(res.body.game).toMatchObject({ status: 'finished', reason: 'resignation' });
    const black = res.body.game.clock.black;
    expect(res.body.game.clock.running).toBeNull();
    backdate(game.id, 600_000);
    expect((await get(game.id)).clock).toMatchObject({ black, running: null });
  });
});
