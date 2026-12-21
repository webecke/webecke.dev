// Tack online: one game's rules (worker/tack/game.ts), the Durable Object's work
// (worker/tack/host.ts, with fake sockets and real SQLite), and the API (worker/tack/api.ts).
import { describe, expect, it, vi } from 'vitest';
import type { WebeckeUser } from '@webecke/sdk';
import { handleTack } from '../worker/tack/api';
import { RETRY_MS, TackHost, type Socket } from '../worker/tack/host';
import { PLAYER_HEADER, readSeat } from '../worker/tack/object';
import { cancel, createGame, join, move, rematch, resign, view, type Change, type GameData, type Seat } from '../worker/tack/game';
import type { Env } from '../worker/env';
import { parseClientMessage, type GameView, type Lobby, type Records, type ServerMessage } from '../shared/tack/online';
import { testDb } from './d1';

const T = new Date('2026-12-13T12:00:00Z');
const sam: Seat = { id: 'u-sam', name: 'Sam', picture: '/avatars/wizard.webp' };
const alex: Seat = { id: 'u-alex', name: 'Alex', picture: null };
const kim: Seat = { id: 'u-kim', name: 'Kim', picture: null };

const ok = (c: Change): GameData => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const err = (c: Change) => ('error' in c ? c.error : null);
const newGame = (variant: 'classic' | 'ultimate' = 'classic', hostPlaysX = true) => createGame({ id: 'abcdefghjk', variant, host: sam, hostPlaysX, now: T });
/** Plays cells in order, each by whoever's turn it is. */
function playAll(d: GameData, cells: number[]): GameData {
  for (const c of cells) {
    const xSeat = d.seats[d.xSeat]!;
    const oSeat = d.seats[1 - d.xSeat]!;
    d = ok(move(d, d.moves.length % 2 === 0 ? xSeat : oSeat, c, d.moves.length, T));
  }
  return d;
}

describe('a game', () => {
  it('waits for someone else to join, then starts', () => {
    const d = newGame();
    expect(d.status).toBe('waiting');
    expect(err(join(d, sam, T))).toMatch(/You started this game/);
    expect(err(join(d, null, T))).toMatch(/Sign in/);
    const j = ok(join(d, alex, T));
    expect(j.status).toBe('active');
    expect(err(join(j, kim, T))).toMatch(/already joined/);
    expect(err(join(j, alex, T))).toMatch(/already in this game/);
  });

  it('takes moves only from the player whose turn it is, at the move they saw', () => {
    const d = ok(join(newGame(), alex, T)); // Sam is X
    expect(err(move(d, alex, 4, 0, T))).toMatch(/not your turn/);
    expect(err(move(d, kim, 4, 0, T))).toMatch(/not playing/);
    expect(err(move(d, sam, 4, 1, T))).toMatch(/board changed/);
    expect(err(move(d, sam, 9, 0, T))).toMatch(/isn’t allowed/);
    const m = ok(move(d, sam, 4, 0, T));
    expect(m.moves).toEqual([4]);
    expect(err(move(m, alex, 4, 1, T))).toMatch(/isn’t allowed/);
    expect(m.version).toBe(d.version + 1);
  });

  it('ends on three in a row and records both players', () => {
    const d = playAll(ok(join(newGame(), alex, T)), [0, 3, 1, 4, 2]);
    expect(d.status).toBe('finished');
    expect(d.ending).toEqual({ winner: 'X', reason: 'line' });
    expect(d.tally).toEqual([1, 0, 0]);
    expect(d.unreported).toEqual([
      expect.objectContaining({ game: 'online:abcdefghjk:1', userId: 'u-sam', opponentId: 'u-alex', outcome: 'win', mark: 'X', moves: 5 }),
      expect.objectContaining({ game: 'online:abcdefghjk:1', userId: 'u-alex', opponentId: 'u-sam', outcome: 'loss', mark: 'O', moves: 5 }),
    ]);
    expect(err(move(d, alex, 8, 5, T))).toMatch(/isn’t being played/);
  });

  it('records a draw for both', () => {
    const d = playAll(ok(join(newGame(), alex, T)), [0, 1, 2, 4, 3, 5, 7, 6, 8]);
    expect(d.ending).toEqual({ winner: 'draw', reason: 'full' });
    expect(d.unreported.map((r) => r.outcome)).toEqual(['draw', 'draw']);
    expect(d.tally).toEqual([0, 0, 1]);
  });

  it('lets a player resign, which the other wins', () => {
    const d = ok(resign(playAll(ok(join(newGame(), alex, T)), [4]), alex, T));
    expect(d.ending).toEqual({ winner: 'X', reason: 'resigned' });
    expect(d.unreported.find((r) => r.userId === 'u-alex')?.outcome).toBe('loss');
    expect(err(resign(d, sam, T))).toMatch(/isn’t being played/);
    expect(err(resign(ok(join(newGame(), alex, T)), kim, T))).toMatch(/not playing/);
  });

  it('starts a rematch once both ask, with the marks swapped', () => {
    const done = playAll(ok(join(newGame(), alex, T)), [0, 3, 1, 4, 2]);
    expect(err(rematch(ok(join(newGame(), alex, T)), sam, T))).toMatch(/isn’t over/);
    expect(err(rematch(done, kim, T))).toMatch(/not playing/);
    const one = ok(rematch(done, alex, T));
    expect(one.rematch).toEqual([1]);
    expect(view(one, 'u-sam', 0).rematch).toEqual(['O']);
    expect(ok(rematch(one, alex, T))).toBe(one); // asking twice changes nothing
    const two = ok(rematch(one, sam, T));
    expect(two.status).toBe('active');
    expect(two.round).toBe(2);
    expect(two.moves).toEqual([]);
    // Alex plays X now, and goes first.
    expect(view(two, 'u-alex', 0).you).toBe('X');
    expect(err(move(two, sam, 4, 0, T))).toMatch(/not your turn/);
    const next = ok(move(two, alex, 4, 0, T));
    expect(next.moves).toEqual([4]);
    // The series still counts Sam's win, now that Sam plays O.
    expect(view(two, null, 0).series).toEqual({ X: 0, O: 1, draws: 0 });
    // The second round's records are its own.
    const r2 = playAll(two, [0, 3, 1, 4, 2]);
    expect(r2.unreported.slice(2).map((r) => [r.game, r.userId, r.outcome])).toEqual([
      ['online:abcdefghjk:2', 'u-sam', 'loss'],
      ['online:abcdefghjk:2', 'u-alex', 'win'],
    ]);
  });

  it('can be cancelled by its host while it waits', () => {
    const d = newGame();
    expect(err(cancel(d, alex, T))).toMatch(/Only the person who started/);
    expect(ok(cancel(d, sam, T)).status).toBe('cancelled');
    expect(err(cancel(ok(join(d, alex, T)), sam, T))).toMatch(/already joined/);
  });

  it('shows each person their own mark, and no account ids', () => {
    const d = ok(join(newGame('ultimate', false), alex, T)); // Sam plays O
    const forSam = view(d, 'u-sam', 2);
    expect(forSam).toMatchObject({ you: 'O', host: true, variant: 'ultimate', watching: 2, players: { X: { name: 'Alex' }, O: { name: 'Sam' } } });
    expect(view(d, 'u-alex', 0)).toMatchObject({ you: 'X', host: false });
    expect(view(d, null, 0)).toMatchObject({ you: null, host: false });
    expect(view(d, 'u-kim', 0).you).toBe(null);
    expect(JSON.stringify(forSam)).not.toContain('u-');
    // Before anyone joins, the host's mark is already set.
    expect(view(newGame('classic', false), 'u-sam', 0)).toMatchObject({ you: 'O', players: { X: null, O: { name: 'Sam' } } });
  });
});

describe('messages from the page', () => {
  it('reads the messages there are, and nothing else', () => {
    expect(parseClientMessage('{"t":"join"}')).toEqual({ t: 'join' });
    expect(parseClientMessage('{"t":"move","cell":4,"ply":0}')).toEqual({ t: 'move', cell: 4, ply: 0 });
    expect(parseClientMessage('{"t":"move","cell":"4","ply":0}')).toBe(null);
    expect(parseClientMessage('{"t":"move","cell":4.5,"ply":0}')).toBe(null);
    expect(parseClientMessage('{"t":"explode"}')).toBe(null);
    expect(parseClientMessage('not json')).toBe(null);
    expect(parseClientMessage('null')).toBe(null);
    expect(parseClientMessage(`{"t":"join","x":"${'a'.repeat(300)}"}`)).toBe(null);
    expect(parseClientMessage(null)).toBe(null);
  });

  it('reads the player the Worker passed along', () => {
    expect(readSeat(JSON.stringify(sam))).toEqual(sam);
    expect(readSeat(JSON.stringify({ id: 'x', name: 'X' }))).toEqual({ id: 'x', name: 'X', picture: null });
    expect(readSeat(null)).toBe(null);
    expect(readSeat('{"id":1}')).toBe(null);
    expect(readSeat('nope')).toBe(null);
  });
});

/** A TackHost on real SQLite, with sockets that keep what they're sent. */
function setup() {
  const { db, raw } = testDb();
  let saved: GameData | null = null;
  const sockets: (Socket & { got: ServerMessage[] })[] = [];
  const retries: number[] = [];
  let now = T;
  let failWrites = false;
  const flaky = {
    prepare: (sql: string) => db.prepare(sql),
    batch: (s: D1PreparedStatement[]) => (failWrites ? Promise.reject(new Error('D1 is down')) : db.batch(s)),
  } as unknown as D1Database;
  const host = new TackHost({
    load: () => saved && structuredClone(saved),
    save: (d) => {
      saved = structuredClone(d);
    },
    sockets: () => sockets,
    db: flaky,
    retryAt: (t) => retries.push(t),
    now: () => now,
  });
  const connect = (user: Seat | null) => {
    const s = { user, got: [] as ServerMessage[], send: (m: string) => s.got.push(JSON.parse(m) as ServerMessage) };
    sockets.push(s);
    host.welcome(s);
    return s;
  };
  const last = (s: { got: ServerMessage[] }) => s.got.at(-1)!;
  const lastGame = (s: { got: ServerMessage[] }): GameView => {
    const m = [...s.got].reverse().find((x) => x.t === 'state');
    if (!m || m.t !== 'state') throw new Error('no state');
    return m.game;
  };
  return {
    host, raw, sockets, retries, connect, last, lastGame,
    setNow: (d: Date) => (now = d),
    failWrites: (v: boolean) => (failWrites = v),
    say: (s: Socket, m: object) => host.message(s, JSON.stringify(m)),
  };
}

describe('the game’s Durable Object', () => {
  it('starts a game once, and puts it in the lobby', async () => {
    const t = setup();
    expect(await t.host.create({ id: 'abcdefghjk', variant: 'ultimate', host: sam, hostPlaysX: true })).toBe(true);
    expect(await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: alex, hostPlaysX: true })).toBe(false);
    expect(t.raw.prepare('select id, variant, status, host_id, x_id, x_name, o_id, version from tack_games').all()).toEqual([
      { id: 'abcdefghjk', variant: 'ultimate', status: 'waiting', host_id: 'u-sam', x_id: 'u-sam', x_name: 'Sam', o_id: null, version: 1 },
    ]);
  });

  it('says so when there’s no game', async () => {
    const t = setup();
    const s = t.connect(sam);
    expect(s.got).toEqual([{ t: 'gone' }]);
    await t.say(s, { t: 'join' });
    expect(t.last(s)).toEqual({ t: 'gone' });
  });

  it('sends everyone each change, as they see it', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const a = t.connect(sam);
    const b = t.connect(alex);
    const watcher = t.connect(null);
    expect(t.lastGame(a).watching).toBe(2); // Alex hasn't joined yet, so counts as watching
    await t.say(b, { t: 'join' });
    expect(t.lastGame(a)).toMatchObject({ status: 'active', you: 'X', watching: 1 });
    expect(t.lastGame(b)).toMatchObject({ status: 'active', you: 'O' });
    expect(t.lastGame(watcher)).toMatchObject({ status: 'active', you: null });
    await t.say(a, { t: 'move', cell: 4, ply: 0 });
    for (const s of [a, b, watcher]) expect(t.lastGame(s).moves).toEqual([4]);
    expect(t.raw.prepare('select status, turn, moves, version from tack_games').get()).toEqual({ status: 'active', turn: 'O', moves: 1, version: 3 });
  });

  it('writes each player’s seat, and whose move it is, for the front page', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const seats = () => t.raw.prepare("select user_id, phase, your_move, players from seats where game = 'tack' order by user_id").all();
    expect(seats()).toEqual([{ user_id: 'u-sam', phase: 'waiting', your_move: 0, players: 1 }]);
    const a = t.connect(sam);
    const b = t.connect(alex);
    await t.say(b, { t: 'join' });
    expect(seats()).toEqual([
      { user_id: 'u-alex', phase: 'playing', your_move: 0, players: 2 },
      { user_id: 'u-sam', phase: 'playing', your_move: 1, players: 2 },
    ]);
    await t.say(a, { t: 'move', cell: 4, ply: 0 });
    expect(seats()).toEqual([
      { user_id: 'u-alex', phase: 'playing', your_move: 1, players: 2 },
      { user_id: 'u-sam', phase: 'playing', your_move: 0, players: 2 },
    ]);
    await t.say(a, { t: 'resign' });
    expect(seats()).toEqual([
      { user_id: 'u-alex', phase: 'over', your_move: 0, players: 2 },
      { user_id: 'u-sam', phase: 'over', your_move: 0, players: 2 },
    ]);
  });

  it('tells only the sender what was wrong, with the latest board', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const a = t.connect(sam);
    const b = t.connect(alex);
    await t.say(b, { t: 'join' });
    const before = a.got.length;
    await t.say(b, { t: 'move', cell: 4, ply: 0 });
    expect(b.got.slice(-2)).toEqual([{ t: 'error', message: 'It’s not your turn.' }, expect.objectContaining({ t: 'state' })]);
    expect(a.got.length).toBe(before);
    await t.host.message(b, 'garbage');
    expect(t.last(b)).toEqual({ t: 'error', message: 'That message didn’t make sense.' });
  });

  it('writes both players’ records when a round ends', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const a = t.connect(sam);
    const b = t.connect(alex);
    await t.say(b, { t: 'join' });
    for (const [s, cell, ply] of [[a, 0, 0], [b, 3, 1], [a, 1, 2], [b, 4, 3], [a, 2, 4]] as const) await t.say(s, { t: 'move', cell, ply });
    expect(t.raw.prepare('select game, user_id, kind, variant, level, opponent_id, outcome, mark, moves from tack_records order by user_id').all()).toEqual([
      { game: 'online:abcdefghjk:1', user_id: 'u-alex', kind: 'online', variant: 'classic', level: null, opponent_id: 'u-sam', outcome: 'loss', mark: 'O', moves: 5 },
      { game: 'online:abcdefghjk:1', user_id: 'u-sam', kind: 'online', variant: 'classic', level: null, opponent_id: 'u-alex', outcome: 'win', mark: 'X', moves: 5 },
    ]);
    expect(t.host.data!.unreported).toEqual([]);
    expect(t.raw.prepare('select status, turn from tack_games').get()).toEqual({ status: 'finished', turn: null });
  });

  it('keeps the records and tries again when the database is down', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const a = t.connect(sam);
    const b = t.connect(alex);
    await t.say(b, { t: 'join' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    t.failWrites(true);
    await t.say(a, { t: 'resign' });
    expect(t.retries).toEqual([T.getTime() + RETRY_MS]);
    expect(t.host.data!.unreported).toHaveLength(2);
    expect(t.raw.prepare('select count(*) as n from tack_records').get()).toEqual({ n: 0 });
    // Players still see the game go on while the database is down.
    expect(t.lastGame(b).ending).toEqual({ winner: 'O', reason: 'resigned' });
    t.failWrites(false);
    await t.host.report(); // the alarm
    await t.host.report(); // twice changes nothing
    expect(t.raw.prepare('select user_id, outcome from tack_records order by user_id').all()).toEqual([
      { user_id: 'u-alex', outcome: 'win' },
      { user_id: 'u-sam', outcome: 'loss' },
    ]);
    expect(t.host.data!.unreported).toEqual([]);
    spy.mockRestore();
  });

  it('never lets an older write overwrite the lobby’s newer copy', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    t.raw.prepare("update tack_games set version = 99, status = 'cancelled'").run();
    const b = t.connect(alex);
    await t.say(b, { t: 'join' });
    expect(t.raw.prepare('select status, version from tack_games').get()).toEqual({ status: 'cancelled', version: 99 });
  });

  it('updates the watcher count when someone leaves', async () => {
    const t = setup();
    await t.host.create({ id: 'abcdefghjk', variant: 'classic', host: sam, hostPlaysX: true });
    const a = t.connect(sam);
    t.connect(null);
    expect(t.lastGame(a).watching).toBe(1);
    t.sockets.pop();
    t.host.left();
    expect(t.lastGame(a).watching).toBe(0);
  });
});

// ---- The API ---------------------------------------------------------------------

const user = (s: Seat): WebeckeUser => ({ id: s.id, email: `${s.name.toLowerCase()}@example.com`, name: `${s.name} Example`, picture: s.picture, groups: [], role: 'member' });

/** The API with a real database, and Durable Objects stood in for by TackHosts. */
function api() {
  const { db, raw } = testDb();
  const hosts = new Map<string, TackHost>();
  const forwarded: { id: string; headers: Headers }[] = [];
  const hostFor = (id: string) => {
    let h = hosts.get(id);
    if (!h) {
      let saved: GameData | null = null;
      h = new TackHost({ load: () => saved, save: (d) => (saved = d), sockets: () => [], db, retryAt: () => {}, now: () => new Date() });
      hosts.set(id, h);
    }
    return h;
  };
  const TACK_GAMES = {
    idFromName: (name: string) => name,
    get: (id: string) => ({
      create: (input: Parameters<TackHost['create']>[0]) => hostFor(id).create(input),
      fetch: async (_url: string, init: RequestInit) => {
        forwarded.push({ id, headers: new Headers(init.headers) });
        return new Response('socket', { status: 200 });
      },
    }),
  };
  const env = { DB: db, TACK_GAMES } as unknown as Env;
  const call = async (method: string, path: string, who: Seat | null, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await handleTack(
      new Request(`https://games.webecke.dev${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }),
      env,
      who && user(who),
    );
    return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? ((await res.json()) as Record<string, unknown>) : await res.text() };
  };
  return { call, raw, hosts, forwarded, hostFor };
}

const finishedClassic = [0, 3, 1, 4, 2]; // X wins the top row

describe('the Tack API', () => {
  it('starts a game for someone signed in, and lists it in the lobby', async () => {
    const t = api();
    expect((await t.call('POST', '/api/tack/games', null, { variant: 'classic', side: 'X' })).status).toBe(401);
    expect((await t.call('POST', '/api/tack/games', sam, { variant: 'huge', side: 'X' })).status).toBe(400);
    expect((await t.call('POST', '/api/tack/games', sam, { variant: 'classic', side: 'Z' })).status).toBe(400);
    const made = await t.call('POST', '/api/tack/games', sam, { variant: 'ultimate', side: 'O' });
    expect(made.status).toBe(201);
    const id = (made.body as { id: string }).id;
    expect(id).toMatch(/^[a-z2-9]{10}$/);
    expect(t.hosts.get(id)!.data).toMatchObject({ variant: 'ultimate', xSeat: 1, seats: [sam] });

    const forSam = (await t.call('GET', '/api/tack/games', sam)).body as unknown as Lobby;
    expect(forSam.mine).toEqual([expect.objectContaining({ id, status: 'waiting', you: 'O', players: { X: null, O: { name: 'Sam', picture: sam.picture } } })]);
    expect(forSam.waiting).toEqual([]);
    const forAlex = (await t.call('GET', '/api/tack/games', alex)).body as unknown as Lobby;
    expect(forAlex.mine).toEqual([]);
    expect(forAlex.waiting).toEqual([expect.objectContaining({ id, you: null })]);
    const signedOut = (await t.call('GET', '/api/tack/games', null)).body as unknown as Lobby;
    expect(signedOut.waiting).toHaveLength(1);
    expect(JSON.stringify(signedOut)).not.toContain('u-sam');
  });

  it('shows games being played, and hides old ones', async () => {
    const t = api();
    const id = ((await t.call('POST', '/api/tack/games', sam, { variant: 'classic', side: 'X' })).body as { id: string }).id;
    const s = { user: alex, send: () => {} };
    await t.hostFor(id).message(s, JSON.stringify({ t: 'join' }));
    expect(((await t.call('GET', '/api/tack/games', kim)).body as unknown as Lobby).live).toEqual([expect.objectContaining({ id, turn: 'X', status: 'active' })]);
    expect(((await t.call('GET', '/api/tack/games', alex)).body as unknown as Lobby).mine).toEqual([expect.objectContaining({ id, you: 'O' })]);
    // A game nobody has moved in for days still shows, to watch…
    t.raw.prepare('update tack_games set updated_at = ?').run(new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString());
    expect(((await t.call('GET', '/api/tack/games', kim)).body as unknown as Lobby).live).toHaveLength(1);
    // …but not one from long ago.
    t.raw.prepare("update tack_games set updated_at = '2020-01-01T00:00:00.000Z', created_at = '2020-01-01T00:00:00.000Z'").run();
    const old = (await t.call('GET', '/api/tack/games', alex)).body as unknown as Lobby;
    expect([...old.mine, ...old.waiting, ...old.live]).toEqual([]);
  });

  it('limits how many games one person has going', async () => {
    const t = api();
    for (let i = 0; i < 20; i++) expect((await t.call('POST', '/api/tack/games', sam, { variant: 'classic', side: 'random' })).status).toBe(201);
    const over = await t.call('POST', '/api/tack/games', sam, { variant: 'classic', side: 'X' });
    expect(over.status).toBe(429);
  });

  it('connects a socket only to a game that exists, passing on who’s signed in and nothing else', async () => {
    const t = api();
    const id = ((await t.call('POST', '/api/tack/games', sam, { variant: 'classic', side: 'X' })).body as { id: string }).id;
    const ws = { upgrade: 'websocket', cookie: 'secret=1', [PLAYER_HEADER]: JSON.stringify({ id: 'u-forged', name: 'Forged' }) };
    expect((await t.call('GET', `/api/tack/games/${id}/socket`, sam)).status).toBe(426);
    expect((await t.call('GET', '/api/tack/games/zzzzzzzzzz/socket', sam, undefined, ws)).status).toBe(404);
    expect((await t.call('GET', '/api/tack/games/NOTANID/socket', sam, undefined, ws)).status).toBe(404);
    expect((await t.call('GET', `/api/tack/games/${id}/socket`, alex, undefined, ws)).status).toBe(200);
    expect((await t.call('GET', `/api/tack/games/${id}/socket`, null, undefined, ws)).status).toBe(200);
    const [asAlex, anonymous] = t.forwarded;
    expect(asAlex!.id).toBe(id);
    expect(readSeat(asAlex!.headers.get(PLAYER_HEADER))).toEqual(alex);
    expect(asAlex!.headers.get('cookie')).toBe(null);
    expect(asAlex!.headers.get('upgrade')).toBe('websocket');
    // Someone not signed in can't pass themselves off as anyone.
    expect(anonymous!.headers.get(PLAYER_HEADER)).toBe(null);
  });

  it('records a finished game against the computer, once, after checking it', async () => {
    const t = api();
    const game = { id: '6f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5a', variant: 'classic', level: 'hard', mark: 'O', moves: finishedClassic };
    expect((await t.call('POST', '/api/tack/computer', null, game)).status).toBe(401);
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, level: 'impossible' })).status).toBe(400);
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, id: 'not-a-uuid' })).status).toBe(400);
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, moves: [0, 0] })).body).toEqual({ error: 'Those moves aren’t allowed.' });
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, moves: [0, 3] })).body).toEqual({ error: 'That game isn’t over.' });
    expect((await t.call('POST', '/api/tack/computer', sam, game)).body).toEqual({ outcome: 'loss' });
    expect((await t.call('POST', '/api/tack/computer', sam, game)).body).toEqual({ outcome: 'loss' });
    // Forfeiting: only a game that's still on, and it's a loss.
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, forfeit: true })).body).toEqual({ error: 'That game was already over.' });
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, forfeit: 'yes' })).status).toBe(400);
    const gaveUp = { ...game, id: '6f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5d', variant: 'ultimate', level: 'medium', moves: [40, 36], forfeit: true };
    expect((await t.call('POST', '/api/tack/computer', sam, gaveUp)).body).toEqual({ outcome: 'loss' });
    expect((await t.call('POST', '/api/tack/computer', sam, { ...gaveUp, id: '6f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5e', moves: [40, 40] })).status).toBe(400);
    await t.call('POST', '/api/tack/computer', sam, { ...game, id: '6f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5b', mark: 'X' });
    await t.call('POST', '/api/tack/computer', sam, { ...game, id: '6f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5c', level: 'easy', mark: 'X' });
    expect(t.raw.prepare("select count(*) as n from tack_records where kind = 'computer'").get()).toEqual({ n: 4 });

    expect((await t.call('GET', '/api/tack/records', null)).status).toBe(401);
    const records = (await t.call('GET', '/api/tack/records', sam)).body as unknown as Records;
    expect(records.computer.classic.hard).toEqual({ wins: 1, losses: 1, draws: 0 });
    expect(records.computer.classic.easy).toEqual({ wins: 1, losses: 0, draws: 0 });
    expect(records.computer.ultimate.hard).toEqual({ wins: 0, losses: 0, draws: 0 });
    expect(records.computer.ultimate.medium).toEqual({ wins: 0, losses: 1, draws: 0 });
    expect(records.online.classic).toEqual({ wins: 0, losses: 0, draws: 0 });
    expect(((await t.call('GET', '/api/tack/records', alex)).body as unknown as Records).computer.classic.hard).toEqual({ wins: 0, losses: 0, draws: 0 });
  });

  it('keeps a claimed game (played signed out) only when it wasn’t lost', async () => {
    const t = api();
    const game = { id: '7f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5a', variant: 'classic', level: 'hard', mark: 'O', moves: finishedClassic, claimed: true };
    // X wins finishedClassic: playing O, it's a loss, so it isn't kept.
    expect((await t.call('POST', '/api/tack/computer', sam, game)).body).toEqual({ outcome: 'loss', kept: false });
    const gaveUp = { ...game, id: '7f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5b', variant: 'ultimate', moves: [40, 36], forfeit: true };
    expect((await t.call('POST', '/api/tack/computer', sam, gaveUp)).body).toEqual({ outcome: 'loss', kept: false });
    expect(t.raw.prepare("select count(*) as n from tack_records where kind = 'computer'").get()).toEqual({ n: 0 });
    // A win is kept.
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, id: '7f1c2a4e-1b2c-4d3e-8f9a-0b1c2d3e4f5c', mark: 'X' })).body).toEqual({ outcome: 'win' });
    expect(((await t.call('GET', '/api/tack/records', sam)).body as unknown as Records).computer.classic.hard).toEqual({ wins: 1, losses: 0, draws: 0 });
    // Anything but `true` isn't a claim.
    expect((await t.call('POST', '/api/tack/computer', sam, { ...game, claimed: 'yes' })).status).toBe(400);
  });

  it('counts online records by board and by opponent', async () => {
    const t = api();
    const play = async (variant: 'classic' | 'ultimate', against: Seat, samWins: boolean) => {
      const id = ((await t.call('POST', '/api/tack/games', sam, { variant, side: 'X' })).body as { id: string }).id;
      const h = t.hostFor(id);
      const a = { user: sam, send: () => {} };
      const b = { user: against, send: () => {} };
      await h.message(b, JSON.stringify({ t: 'join' }));
      await h.message(samWins ? b : a, JSON.stringify({ t: 'resign' }));
    };
    await play('classic', alex, true);
    await play('classic', alex, false);
    await play('ultimate', alex, true);
    await play('classic', kim, true);
    const r = (await t.call('GET', '/api/tack/records', sam)).body as unknown as Records;
    expect(r.online.classic).toEqual({ wins: 2, losses: 1, draws: 0 });
    expect(r.online.ultimate).toEqual({ wins: 1, losses: 0, draws: 0 });
    expect(r.opponents).toEqual([
      { id: 'u-alex', wins: 2, losses: 1, draws: 0 },
      { id: 'u-kim', wins: 1, losses: 0, draws: 0 },
    ]);
    const forAlex = (await t.call('GET', '/api/tack/records', alex)).body as unknown as Records;
    expect(forAlex.online.classic).toEqual({ wins: 1, losses: 1, draws: 0 });
  });

  it('answers 404 for anything else', async () => {
    const t = api();
    expect((await t.call('DELETE', '/api/tack/games', sam)).status).toBe(404);
    expect((await t.call('GET', '/api/tack/nope', sam)).status).toBe(404);
  });
});
