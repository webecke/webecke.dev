// The shared table for table games (shared/table/table.ts), its Durable Object's work
// (worker/table/host.ts) and its API (worker/table/api.ts), played with Rune Duel.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { applyMessage, createTable, nextAlarm, timeout, view, type Change, type Person, type TableData } from '../shared/table/table';
import { isCode, parseClientMessage, type ClientMessage, type ServerMessage, type TableView } from '../shared/table/online';
import type { Ctx } from '../shared/table/rules';
import type { State as RuneState } from '../shared/runes';
import { TableHost, RETRY_MS, type Socket } from '../worker/table/host';
import { handleTable } from '../worker/table/api';
import { KIND_HEADER, PLAYER_HEADER, readPerson } from '../worker/venue/wire';
import type { Env } from '../worker/env';
import { testDb } from './d1';

const T = Date.parse('2026-12-14T12:00:00Z');
const ann: Person = { id: 'u-ann', name: 'Ann', picture: null };
const ben: Person = { id: 'u-ben', name: 'Ben', picture: null };
const cat: Person = { id: 'u-cat', name: 'Cat', picture: null };
const dan: Person = { id: 'u-dan', name: 'Dan', picture: null };
const eve: Person = { id: 'u-eve', name: 'Eve', picture: null };

let seed = 5;
const ctx = (now = T): Ctx => ({ now, rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 });

function ok(c: Change): TableData {
  if ('error' in c) throw new Error(c.error);
  return c.data;
}
const send = (d: TableData, who: Person | null, m: ClientMessage, now = T) => applyMessage(d, who, m, ctx(now));
const run = (d: TableData, who: Person | null, ...ms: ClientMessage[]) => ms.reduce((x, m) => ok(send(x, who, m)), d);

function table(...people: Person[]): TableData {
  let d = createTable({ code: 'BCDF', game: 'runes', host: ann, ctx: ctx() });
  for (const p of people) d = ok(send(d, p, { t: 'join' }));
  return d;
}

describe('the lobby', () => {
  it('seats the host, then whoever joins, up to the game’s most', () => {
    let d = table(ben, cat, dan);
    expect(d.seats.map((s) => (s.kind === 'person' ? s.person.name : s.name))).toEqual(['Ann', 'Ben', 'Cat', 'Dan']);
    expect(send(d, eve, { t: 'join' })).toEqual({ error: 'The table is full.' });
    expect(send(d, null, { t: 'join' })).toEqual({ error: 'Sign in to take a seat.' });
    // Joining twice changes nothing.
    expect(ok(send(d, ben, { t: 'join' }))).toBe(d);
    d = run(d, ben, { t: 'leave' });
    expect(d.seats).toHaveLength(3);
    expect(send(d, ann, { t: 'leave' })).toEqual({ error: 'You’re hosting. Close the table instead.' });
  });

  it('lets only the host add computer players, change settings, remove seats and start', () => {
    let d = table(ben);
    expect(send(d, ben, { t: 'bot', level: 'hard' })).toEqual({ error: 'Only the host can add computer players.' });
    d = run(d, ann, { t: 'bot', level: 'hard' }, { t: 'bot', level: 'easy' });
    expect(d.seats.map((s) => s.kind)).toEqual(['person', 'person', 'bot', 'bot']);
    expect(send(d, ann, { t: 'bot', level: 'easy' })).toEqual({ error: 'The table is full.' });
    // A person joining a full table takes a computer player's seat.
    d = run(d, cat, { t: 'join' });
    expect(d.seats.map((s) => s.kind)).toEqual(['person', 'person', 'person', 'bot']);
    expect(send(d, ben, { t: 'options', options: { clock: 20 } })).toEqual({ error: 'Only the host can change the settings.' });
    expect(send(d, ann, { t: 'options', options: { clock: 99 } })).toEqual({ error: 'Those settings aren’t valid.' });
    d = run(d, ann, { t: 'options', options: { clock: 20 } });
    expect(d.options).toEqual({ clock: 20 });
    expect(send(d, ann, { t: 'remove', seat: 0 })).toEqual({ error: 'There’s nobody in that seat.' });
    d = run(d, ann, { t: 'remove', seat: 3 });
    expect(d.seats).toHaveLength(3);
    expect(send(d, ben, { t: 'start' })).toEqual({ error: 'Only the host can start the game.' });
  });

  it('needs enough players to start', () => {
    const d = table();
    expect(send(d, ann, { t: 'start' })).toMatchObject({ error: expect.stringMatching(/at least 2/) });
    expect(ok(send(run(d, ann, { t: 'bot', level: 'easy' }), ann, { t: 'start' })).phase).toBe('playing');
  });
});

describe('playing', () => {
  it('takes moves only from the seat whose move it is, and keeps picks secret', () => {
    let d = run(table(ben), ann, { t: 'start' });
    expect(d.round).toBe(1);
    expect(send(d, cat, { t: 'move', move: { rune: 'spark', target: 0 } })).toEqual({ error: 'You’re watching this game.' });
    expect(send(d, ann, { t: 'move', move: { rune: 'nope' } })).toEqual({ error: 'That move didn’t make sense.' });
    expect(send(d, ann, { t: 'move', move: { rune: 'storm', target: 1 } })).toMatchObject({ error: expect.stringMatching(/mana/) });
    d = run(d, ann, { t: 'move', move: { rune: 'ward', target: null } });
    expect(send(d, ann, { t: 'move', move: { rune: 'spark', target: 1 } })).toEqual({ error: 'It’s not your move.' });
    const benSees = view(d, ben.id, new Set(), 0, T);
    expect(JSON.stringify(benSees)).not.toContain('ward');
    expect(benSees.you).toBe(1);
    expect(benSees.seats.map((s) => s.toAct)).toEqual([false, true]);
    // No account ids reach any page.
    expect(JSON.stringify(view(d, null, new Set(), 0, T))).not.toContain('u-');
    expect(JSON.stringify(benSees)).not.toContain('u-');
    d = run(d, ben, { t: 'move', move: { rune: 'spark', target: 0 } });
    expect((d.state as RuneState).round).toBe(2);
  });

  it('computer players move as soon as it’s their turn, and a game against them finishes', () => {
    let d = run(table(), ann, { t: 'bot', level: 'medium' }, { t: 'bot', level: 'hard' }, { t: 'start' });
    // The bots picked already; it waits on Ann.
    expect(view(d, ann.id, new Set(), 0, T).seats.map((s) => s.toAct)).toEqual([true, false, false]);
    for (let i = 0; i < 80 && d.phase === 'playing'; i++) {
      const s = d.state as RuneState;
      if (s.wizards[0]!.fell !== null) break;
      d = run(d, ann, { t: 'move', move: { rune: 'focus', target: null } });
    }
    expect(d.phase).toBe('over');
    expect(d.places).not.toBeNull();
    expect(d.unreported).toEqual([{ key: `BCDF:${d.createdAt}:1`, game: 'runes', userId: 'u-ann', place: d.places![0], seats: 3, bots: 2, finishedAt: expect.any(String) }]);
  });

  it('giving up in a duel hands the win to the other wizard', () => {
    const d = run(table(ben), ann, { t: 'start' }, { t: 'resign' });
    expect(d.phase).toBe('over');
    expect(d.places).toEqual([2, 1]);
    expect(d.unreported.map((r) => [r.userId, r.place])).toEqual([
      ['u-ann', 2],
      ['u-ben', 1],
    ]);
  });

  it('giving up in a melee finishes you last, and the rest play on', () => {
    let d = run(table(ben, cat), ann, { t: 'start' });
    d = run(d, cat, { t: 'resign' });
    expect(d.phase).toBe('playing');
    expect(view(d, null, new Set(), 0, T).seats[2]!.resigned).toBe(true);
    expect(send(d, cat, { t: 'move', move: { rune: 'focus', target: null } })).toEqual({ error: 'It’s not your move.' });
    // Ann storms Ben until he falls.
    for (let i = 0; i < 40 && d.phase === 'playing'; i++) {
      const s = d.state as RuneState;
      const rune = s.wizards[0]!.mana >= 1 ? 'spark' : 'focus';
      d = run(d, ann, { t: 'move', move: { rune, target: rune === 'spark' ? 1 : null } });
      if (d.phase === 'playing') d = run(d, ben, { t: 'move', move: { rune: 'focus', target: null } });
    }
    expect(d.places).toEqual([1, 2, 3]);
  });

  it('a round clock runs out on the alarm', () => {
    let d = run(table(ben), ann, { t: 'options', options: { clock: 20 } }, { t: 'start' });
    expect(nextAlarm(d)).toBe(T + 20_000);
    expect(timeout(d, ctx(T + 19_000))).toBeNull();
    d = ok(timeout(d, ctx(T + 20_000))!);
    expect((d.state as RuneState).round).toBe(2);
    expect(nextAlarm(d)).toBe(T + 40_000);
  });

  it('plays again when everyone asks, the seats moving round', () => {
    let d = run(table(ben), ann, { t: 'start' }, { t: 'resign' });
    expect(send(d, cat, { t: 'again' })).toEqual({ error: 'Only players can ask for another game.' });
    d = run(d, ann, { t: 'again' });
    expect(d.phase).toBe('over');
    expect(view(d, null, new Set(), 0, T).seats.map((s) => s.again)).toEqual([true, false]);
    d = run(d, ben, { t: 'again' });
    expect(d.phase).toBe('playing');
    expect(d.round).toBe(2);
    expect(d.seats.map((s) => (s.kind === 'person' ? s.person.name : ''))).toEqual(['Ben', 'Ann']);
    expect(d.unreported).toHaveLength(2);
  });

  it('the host can take the table back to the lobby, or close it', () => {
    let d = run(table(ben), ann, { t: 'start' });
    expect(send(d, ann, { t: 'cancel' })).toMatchObject({ error: expect.any(String) });
    d = run(d, ann, { t: 'resign' }, { t: 'lobby' });
    expect(d.phase).toBe('lobby');
    d = run(d, ann, { t: 'cancel' });
    expect(send(d, ben, { t: 'join' })).toEqual({ error: 'This table was closed.' });
  });
});

describe('messages from the page', () => {
  it('takes only messages it knows', () => {
    expect(parseClientMessage('{"t":"move","move":{"rune":"spark","target":1}}')).toEqual({ t: 'move', move: { rune: 'spark', target: 1 } });
    expect(parseClientMessage('{"t":"bot","level":"hard"}')).toEqual({ t: 'bot', level: 'hard' });
    for (const bad of ['{"t":"bot","level":"godlike"}', '{"t":"remove","seat":-1}', '{"t":"nope"}', 'x', '{"t":"move"}', null]) expect(parseClientMessage(bad)).toBeNull();
    expect(parseClientMessage('x'.repeat(9000))).toBeNull();
  });
});

// ---------- The Durable Object's work ----------

function fakeSocket(user: Person | null) {
  const got: ServerMessage[] = [];
  const s: Socket = { user, send: (m) => got.push(JSON.parse(m) as ServerMessage) };
  const last = () => got.filter((m): m is Extract<ServerMessage, { t: 'state' }> => m.t === 'state').at(-1)?.game as TableView | undefined;
  return { s, got, last };
}

function hostWith(db: D1Database, now = { t: T }) {
  let data: TableData | null = null;
  const sockets: Socket[] = [];
  const alarm = { at: null as number | null };
  let s = 3;
  const host = new TableHost({
    load: () => (data ? structuredClone(data) : null),
    save: (d) => (data = structuredClone(d)),
    sockets: () => sockets,
    db,
    alarmAt: (when) => (alarm.at = when),
    now: () => new Date(now.t),
    rand: () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646,
  });
  return { host, sockets, alarm, now, data: () => data };
}

const MONTH = 30 * 24 * 60 * 60 * 1000;

describe('the table’s Durable Object', () => {
  it('runs a game over sockets, writes the table’s rows and records it', async () => {
    const { db, raw } = testDb();
    const h = hostWith(db);
    expect(await h.host.create({ code: 'BCDF', game: 'runes', host: ann, reuseAfterMs: MONTH })).toBe(true);
    expect(await h.host.create({ code: 'BCDF', game: 'runes', host: ben, reuseAfterMs: MONTH })).toBe(false);
    expect(raw.prepare('select code, game, phase, players from table_games').all()).toEqual([{ code: 'BCDF', game: 'runes', phase: 'lobby', players: 1 }]);

    const a = fakeSocket(ann);
    const b = fakeSocket(ben);
    const w = fakeSocket(null);
    for (const x of [a, b, w]) {
      h.sockets.push(x.s);
      h.host.welcome(x.s);
    }
    await h.host.message(b.s, '{"t":"join"}');
    expect(a.last()!.seats.map((s) => [s.name, s.online])).toEqual([
      ['Ann', true],
      ['Ben', true],
    ]);
    expect(w.last()!.watching).toBe(1);
    await h.host.message(b.s, '{"t":"start"}');
    expect(b.got.at(-2)).toEqual({ t: 'error', message: 'Only the host can start the game.' });
    await h.host.message(a.s, '{"t":"start"}');
    expect(raw.prepare('select user_id, phase, your_move from seats order by user_id').all()).toEqual([
      { user_id: 'u-ann', phase: 'playing', your_move: 1 },
      { user_id: 'u-ben', phase: 'playing', your_move: 1 },
    ]);
    await h.host.message(a.s, JSON.stringify({ t: 'move', move: { rune: 'ward', target: null } }));
    expect(raw.prepare('select user_id, your_move from seats order by user_id').all()).toEqual([
      { user_id: 'u-ann', your_move: 0 },
      { user_id: 'u-ben', your_move: 1 },
    ]);
    await h.host.message(b.s, '{"t":"resign"}');
    expect(a.last()!.phase).toBe('over');
    expect(raw.prepare('select user_id, place, seats, bots from table_records order by user_id').all()).toEqual([
      { user_id: 'u-ann', place: 1, seats: 2, bots: 0 },
      { user_id: 'u-ben', place: 2, seats: 2, bots: 0 },
    ]);
    expect(h.data()!.unreported).toEqual([]);
  });

  it('keeps records when the database is down, and tries again a minute later', async () => {
    const { db, raw } = testDb();
    let down = false;
    const flaky = { ...db, prepare: db.prepare.bind(db), batch: (s: D1PreparedStatement[]) => (down ? Promise.reject(new Error('down')) : db.batch(s)) } as D1Database;
    const h = hostWith(flaky);
    await h.host.create({ code: 'BCDF', game: 'runes', host: ann, reuseAfterMs: MONTH });
    const a = fakeSocket(ann);
    h.sockets.push(a.s);
    await h.host.message(a.s, '{"t":"bot","level":"easy"}');
    await h.host.message(a.s, '{"t":"start"}');
    down = true;
    await h.host.message(a.s, '{"t":"resign"}');
    expect(h.data()!.unreported).toHaveLength(1);
    expect(h.alarm.at).toBe(T + RETRY_MS);
    down = false;
    h.now.t = T + RETRY_MS;
    await h.host.tick();
    expect(h.data()!.unreported).toEqual([]);
    expect(raw.prepare('select user_id, place, bots from table_records').all()).toEqual([{ user_id: 'u-ann', place: 2, bots: 1 }]);
    expect(h.alarm.at).toBeNull();
  });

  it('answers a page with no table with “gone”', () => {
    const { db } = testDb();
    const h = hostWith(db);
    const a = fakeSocket(ann);
    h.host.welcome(a.s);
    expect(a.got).toEqual([{ t: 'gone' }]);
  });

  it('reads only a well-formed person from its header', () => {
    expect(readPerson('{"id":"u-ann","name":"Ann","picture":null}')).toEqual(ann);
    expect(readPerson('{"name":"Ann"}')).toBeNull();
    expect(readPerson('{')).toBeNull();
    expect(readPerson(null)).toBeNull();
  });
});

// ---------- The API ----------

const user = (name: string): WebeckeUser => ({ id: `u-${name.toLowerCase()}`, email: `${name.toLowerCase()}@example.com`, name: `${name} Example`, picture: null, groups: [], role: 'member' });

function apiEnv() {
  const { db, raw } = testDb();
  const hosts = new Map<string, ReturnType<typeof hostWith>>();
  const sockets: { code: string; header: string | null }[] = [];
  const env = {
    DB: db,
    VENUES: {
      idFromName: (name: string) => name,
      get: (code: string) => {
        if (!hosts.has(code)) hosts.set(code, hostWith(db));
        const h = hosts.get(code)!;
        return {
          create: (kind: string, input: Parameters<TableHost['create']>[0]) => (expect(kind).toBe('table'), h.host.create(input)),
          fetch: async (_url: string, init: { headers: Headers }) => {
            expect(init.headers.get(KIND_HEADER)).toBe('table');
            sockets.push({ code, header: init.headers.get(PLAYER_HEADER) });
            return new Response('socket');
          },
        };
      },
    },
  } as unknown as Env;
  return { env, raw, sockets, hosts };
}

const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleTable('runes', new Request(`https://games.example.com${path}`, init), env, u);

describe('a table game’s API', () => {
  it('opens a table for someone signed in and finds it by code, under its own game only', async () => {
    const { env, raw } = apiEnv();
    expect((await call(env, '/api/runes/tables', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/runes/tables', user('Ann'), { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/runes/tables/${code}`, null)).json()).toEqual({ code, game: 'runes', phase: 'lobby', players: 1 });
    expect((await call(env, '/api/runes/tables/ZZZZ', null)).status).toBe(404);
    // A table of another game isn't found here.
    raw.prepare("update table_games set game = 'other'").run();
    expect((await call(env, `/api/runes/tables/${code}`, null)).status).toBe(404);
  });

  it('opens WebSockets only to real tables, passing along only who’s signed in', async () => {
    const { env, sockets } = apiEnv();
    const { code } = (await (await call(env, '/api/runes/tables', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const upgrade = { headers: { upgrade: 'websocket', [PLAYER_HEADER]: '{"id":"u-evil","name":"Evil"}' } };
    expect((await call(env, '/api/runes/tables/ZZZZ/socket', null, upgrade)).status).toBe(404);
    expect((await call(env, `/api/runes/tables/${code}/socket`, null)).status).toBe(426);
    await call(env, `/api/runes/tables/${code}/socket`, null, upgrade);
    await call(env, `/api/runes/tables/${code}/socket`, user('Ben'), upgrade);
    expect(sockets).toEqual([
      { code, header: null },
      { code, header: JSON.stringify({ id: 'u-ben', name: 'Ben', picture: null }) },
    ]);
  });

  it('starts an invited game with the settings asked for, and refuses bad ones', async () => {
    const { env, hosts } = apiEnv();
    const invite = [{ id: 'u-ben', name: 'Ben', picture: null }];
    const open = (body: unknown) => call(env, '/api/runes/tables', user('Ann'), { method: 'POST', body: JSON.stringify(body) });
    const optionsOf = async (res: Response) => {
      expect(res.status).toBe(201);
      const { code } = (await res.json()) as { code: string };
      const s = fakeSocket(ben);
      const h = hosts.get(code)!;
      h.sockets.push(s.s);
      h.host.welcome(s.s);
      return s.last();
    };
    expect(await optionsOf(await open({ invite, options: { clock: 20 } }))).toMatchObject({ phase: 'playing', options: { clock: 20 } });
    expect(await optionsOf(await open({ invite }))).toMatchObject({ phase: 'playing', options: { clock: 0 } });
    for (const options of [{ clock: 99 }, null, 'fast']) expect((await open({ invite, options })).status, JSON.stringify(options)).toBe(400);
  });

  it('limits how many tables one person hosts at once', async () => {
    const { env } = apiEnv();
    for (let i = 0; i < 8; i++) expect((await call(env, '/api/runes/tables', user('Ann'), { method: 'POST' })).status).toBe(201);
    expect((await call(env, '/api/runes/tables', user('Ann'), { method: 'POST' })).status).toBe(429);
  });

  it('lists your unfinished tables, your move first, and your record', async () => {
    const { env, hosts } = apiEnv();
    expect((await call(env, '/api/runes/mine', null)).status).toBe(401);
    expect((await call(env, '/api/runes/records', null)).status).toBe(401);
    const { code } = (await (await call(env, '/api/runes/tables', user('Ann'), { method: 'POST' })).json()) as { code: string };
    const h = hosts.get(code)!;
    const a = fakeSocket(ann);
    const b = fakeSocket(ben);
    h.sockets.push(a.s, b.s);
    await h.host.message(b.s, '{"t":"join"}');
    await h.host.message(a.s, '{"t":"start"}');
    await h.host.message(a.s, JSON.stringify({ t: 'move', move: { rune: 'ward', target: null } }));
    expect(await (await call(env, '/api/runes/mine', user('Ben'))).json()).toEqual([{ code, phase: 'playing', players: 2, others: ['u-ann'], yourMove: true, updatedAt: expect.any(String) }]);
    expect(await (await call(env, '/api/runes/mine', user('Ann'))).json()).toMatchObject([{ code, others: ['u-ben'], yourMove: false }]);
    await h.host.message(b.s, '{"t":"resign"}');
    expect(await (await call(env, '/api/runes/mine', user('Ann'))).json()).toEqual([]);
    expect(await (await call(env, '/api/runes/records', user('Ann'))).json()).toEqual({ played: 1, won: 1, people: { played: 1, won: 1 }, bySeats: [{ seats: 2, played: 1, won: 1 }] });
    expect(await (await call(env, '/api/runes/records', user('Ben'))).json()).toMatchObject({ played: 1, won: 0 });
  });
});
