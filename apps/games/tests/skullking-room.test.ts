// Watching a Skull King score: the room (shared/skullking-room.ts), its place in a venue
// (worker/skullking/venue.ts) and its API (worker/skullking/api.ts), on real SQLite.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { ALL_SETS, MAX_PLAYERS, DEFAULT_RULES, emptyRound, newLedger, parseLedger, type Ledger } from '../shared/skullking';
import { MAX_MESSAGE, MAX_ROOMS, ROOM_FOR_MS, parseMessage, type RoomData, type RoomMessage, type RoomView } from '../shared/skullking-room';
import type { Person } from '../shared/venue';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { SkullKingHost, skullkingKind } from '../worker/skullking/venue';
import { whereIs } from '../worker/venue/codes';
import type { Socket } from '../worker/venue/host';
import { KIND_HEADER, PLAYER_HEADER, readPerson, type VenueTools } from '../worker/venue/wire';
import { testDb } from './d1';

const ann: Person = { id: 'u-ann', name: 'Ann', picture: null };
const ben: Person = { id: 'u-ben', name: 'Ben', picture: null };
const annUser = { id: 'u-ann', name: 'Ann Example', email: 'ann@example.com', picture: null } as unknown as WebeckeUser;

const game = (id = 'g1'): Ledger => newLedger({ names: ['Ann', 'Ben', 'Cat'], firstDealer: 0, plan: 'standard', rules: DEFAULT_RULES, now: 1, id });

async function room() {
  const { db, raw } = testDb();
  let saved: RoomData | null = null;
  let now = Date.parse('2026-12-24T12:00:00Z');
  const sockets: (Socket & { got: { t: string; game?: RoomView; message?: string }[] })[] = [];
  const host = new SkullKingHost({
    load: () => saved,
    save: (d) => void (saved = d),
    sockets: () => sockets,
    db,
    alarmAt: () => {},
    now: () => new Date(now),
    rand: () => 0.5,
  });
  const join = (user: Person | null) => {
    const s = { user, got: [] as { t: string; game?: RoomView; message?: string }[], send: (m: string) => void s.got.push(JSON.parse(m)) };
    sockets.push(s);
    host.welcome(s);
    return s;
  };
  expect(await host.create({ code: 'BCDFGH', host: ann })).toBe(true);
  return { db, raw, host, join, data: () => saved!, later: (ms: number) => void (now += ms), now: () => new Date(now), say: (s: Socket, m: RoomMessage) => host.message(s, JSON.stringify(m)) };
}

describe('a score’s room', () => {
  it('shows everyone the score as the score keeper changes it', async () => {
    const r = await room();
    const keeper = r.join(ann);
    const watcher = r.join(null);
    expect(watcher.got.at(-1)!.game).toEqual({ code: 'BCDFGH', host: 'Ann', yours: false, ledger: null, watching: 1, ended: false });
    expect(keeper.got.at(-1)!.game).toMatchObject({ yours: true, watching: 1 });
    await r.say(keeper, { t: 'score', ledger: game() });
    expect(watcher.got.at(-1)!.game!.ledger).toEqual(game());
    // Someone who joins late gets it straight away, and the next game comes to the same room.
    expect(r.join(ben).got.at(-1)!.game!.ledger).toEqual(game());
    await r.say(keeper, { t: 'score', ledger: game('g2') });
    expect(watcher.got.at(-1)!.game!.ledger!.id).toBe('g2');
    expect(JSON.stringify(watcher.got)).not.toContain('u-ann');
  });

  it('lets only the score keeper change or close it', async () => {
    const r = await room();
    await r.say(r.join(ann), { t: 'score', ledger: game() });
    for (const who of [ben, null]) {
      const s = r.join(who);
      await r.say(s, { t: 'score', ledger: game('evil') });
      await r.say(s, { t: 'end' });
      expect(s.got.filter((m) => m.t === 'error')).toHaveLength(2);
    }
    expect(r.data().ledger!.id).toBe('g1');
    expect(r.data().endedAt).toBeNull();
  });

  it('writes nothing when the phone sends the same score again', async () => {
    const r = await room();
    const keeper = r.join(ann);
    await r.say(keeper, { t: 'score', ledger: game() });
    const { version } = r.data();
    await r.say(keeper, { t: 'score', ledger: game() });
    expect(r.data().version).toBe(version);
  });

  it('closes for everyone, frees its code, and takes no more scores', async () => {
    const r = await room();
    const keeper = r.join(ann);
    const watcher = r.join(null);
    expect(await whereIs(r.db, 'BCDFGH', r.now())).toBe('skullking');
    await r.say(keeper, { t: 'end' });
    expect(watcher.got.at(-1)!.game!.ended).toBe(true);
    expect(await whereIs(r.db, 'BCDFGH', r.now())).toBeNull();
    await r.say(keeper, { t: 'score', ledger: game() });
    expect(keeper.got.some((m) => m.t === 'error')).toBe(true);
    expect(r.data().ledger).toBeNull();
  });

  it('keeps its code for a day after the last change', async () => {
    const r = await room();
    r.later(ROOM_FOR_MS - 1);
    expect(await r.host.create({ code: 'BCDFGH', host: ben })).toBe(false);
    expect(await whereIs(r.db, 'BCDFGH', r.now())).toBe('skullking');
    r.later(1);
    expect(await whereIs(r.db, 'BCDFGH', r.now())).toBeNull();
    expect(await r.host.create({ code: 'BCDFGH', host: ben })).toBe(true);
    expect(r.raw.prepare('select host_id from skullking_rooms').all()).toEqual([{ host_id: 'u-ben' }]);
  });

  it('tells the venue how long it holds the code', () => {
    let d: Partial<RoomData> | null = null;
    const kind = skullkingKind({ load: () => d } as unknown as VenueTools);
    expect(kind.holdsUntil()).toBeNull();
    d = { updatedAt: '2026-12-24T00:00:00.000Z', endedAt: null };
    expect(kind.holdsUntil()).toBe(Date.parse('2026-12-25T00:00:00Z'));
    d = { ...d, endedAt: '2026-12-24T00:00:00.000Z' };
    expect(kind.holdsUntil()).toBe(Date.parse('2026-12-24T00:00:00Z'));
  });

  it('refuses messages that make no sense, and takes the biggest real game', () => {
    for (const raw of [null, 'nope', 'null', '{}', '{"t":"score"}', '{"t":"score","ledger":{"v":1}}', JSON.stringify({ t: 'score', ledger: game('x'.repeat(41)) }), ' '.repeat(MAX_MESSAGE) + '{"t":"end"}'])
      expect(parseMessage(raw)).toBeNull();
    const names = Array.from({ length: MAX_PLAYERS }, () => '“'.repeat(16));
    const big = newLedger({ names, firstDealer: 0, plan: 'custom', custom: Array(20).fill(9), rules: { ...DEFAULT_RULES, sets: ALL_SETS }, now: 1, id: 'big' });
    const full = { ...big, rounds: Array.from({ length: 20 }, () => ({ ...emptyRound(MAX_PLAYERS), loot: [[0, 1], [2, 3]] })), draft: null };
    expect(parseLedger(full)).not.toBeNull();
    expect(parseMessage(JSON.stringify({ t: 'score', ledger: full }))).not.toBeNull();
  });
});

describe('the rooms API', () => {
  function api() {
    const { db, raw } = testDb();
    const opened: { name: string; kind: string; input: unknown }[] = [];
    const seen: Request[] = [];
    const VENUES = {
      idFromName: (name: string) => name,
      get: (name: string) => ({
        create: async (kind: string, input: unknown) => (opened.push({ name, kind, input }), true),
        fetch: async (url: string, init?: RequestInit) => (seen.push(new Request(url, init)), new Response('ok')),
      }),
    };
    const env = { DB: db, VENUES } as unknown as Env;
    const call = (path: string, init: RequestInit = {}, user: WebeckeUser | null = null) => routeApi(new Request(`https://games.example.com/api/skullking/${path}`, init), env, user);
    const row = (code: string, ageMs = 0, ended = false) => {
      const at = new Date(Date.now() - ageMs).toISOString();
      raw.prepare('insert into skullking_rooms (code, host_id, version, created_at, updated_at, ended_at) values (?, ?, 1, ?, ?, ?)').run(code, 'u-ann', at, at, ended ? at : null);
    };
    return { call, opened, seen, row };
  }
  const ws = { headers: { upgrade: 'websocket' } };

  it('opens a room for someone signed in, up to the limit', async () => {
    const a = api();
    expect((await a.call('rooms', { method: 'POST' })).status).toBe(401);
    expect(a.opened).toEqual([]);
    const res = await a.call('rooms', { method: 'POST' }, annUser);
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(a.opened).toEqual([{ name: code, kind: 'skullking', input: { code, host: ann } }]);
    a.row('BBBBBB', 0, true); // closed, and long gone: neither counts
    a.row('CCCCCC', ROOM_FOR_MS + 1000);
    for (let i = 0; i < MAX_ROOMS; i++) a.row(`DDDDD${'BCDFGHJK'[i]}`);
    expect((await a.call('rooms', { method: 'POST' }, annUser)).status).toBe(429);
  });

  it('lets anyone watch an open room, and wakes nothing for any other code', async () => {
    const a = api();
    a.row('BCDFGH');
    a.row('BBBBBB', 0, true);
    a.row('CCCCCC', ROOM_FOR_MS + 1000);
    for (const code of ['BBBBBB', 'CCCCCC', 'DDDDDD', 'AEIOUA']) expect((await a.call(`rooms/${code}/socket`, ws)).status).toBe(404);
    expect(a.seen).toHaveLength(0);
    expect((await a.call('rooms/BCDFGH/socket')).status).toBe(426);
    expect((await a.call('rooms/BCDFGH/socket', { headers: { ...ws.headers, [PLAYER_HEADER]: JSON.stringify(ann) } })).status).toBe(200);
    expect(a.seen[0]!.headers.get(KIND_HEADER)).toBe('skullking');
    // A browser can't claim to be the score keeper: only the Worker says who's signed in.
    expect(a.seen[0]!.headers.get(PLAYER_HEADER)).toBeNull();
    await a.call('rooms/BCDFGH/socket', ws, annUser);
    expect(readPerson(a.seen[1]!.headers.get(PLAYER_HEADER))?.id).toBe('u-ann');
  });
});
