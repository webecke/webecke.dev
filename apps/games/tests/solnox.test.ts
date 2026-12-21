import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { readLevel, type Level, type LevelDef, type Role } from '../shared/solnox/level';
import { LEVELS, LEVEL_DEFS } from '../shared/solnox/levels';
import { DEAD, SLOTS, TEAM_COLORS, cantStart, colorOf, parseClientMessage, parsePos, teamsReady, type Pos, type RoomView, type ServerMessage } from '../shared/solnox/online';
import { BODY_H, BODY_W, STEP, hazard, newBody, step, type Body, type Input } from '../shared/solnox/physics';
import { GATE_SECONDS, checkDone, crawlerAt, deviceRect, gemsOf, newWorld, pressPlates, pullLever, reachFlag, spawnPoint, takeGem, wantsOn } from '../shared/solnox/world';
import { handleSolnox } from '../worker/solnox/api';
import { SolnoxHost, type SolnoxData, type Socket } from '../worker/solnox/host';
import { PAGE_HEADER } from '../worker/solnox/venue';
import type { Env } from '../worker/env';
import { KIND_HEADER, PLAYER_HEADER, readPerson } from '../worker/venue/wire';
import { testDb } from './d1';
import { solve } from './solnox-solver';

/** A little test room: two starts, both doors, a pool of each, brambles, and each bridge. */
const ROOM: LevelDef = {
  name: 'Test room',
  blurb: '',
  rows: [
    '##############',
    '#............#',
    '#............#',
    '#............#',
    '#............#',
    '#12..*+.F.A.B#',
    '###snxLN######',
    '##############',
  ],
  things: [
    { kind: 'lever', id: 'a', x: 1, y: 4 },
    { kind: 'lever', id: 'b', x: 9, y: 4 },
    { kind: 'plate', id: 'p', x: 8, y: 5 },
    { kind: 'gate', x: 12, y: 1, w: 1, h: 3, by: ['a', 'b'] },
    { kind: 'gate', x: 11, y: 1, w: 1, h: 3, by: ['p'] },
  ],
};
const room = readLevel(ROOM);
const NONE: Input = { left: false, right: false, jump: false };
const JUMP: Input = { left: false, right: false, jump: true };
/** A body standing on the floor of the tile at column x, row y (its feet in that tile). */
const standing = (x: number, y: number) => ({ x: x + 0.15, y: y + 1 - BODY_H, w: BODY_W, h: BODY_H });

/** Steps a body for `seconds`, with the same input each step. */
function run(level: Level, body: Body, role: Role, input: Input, seconds: number, onStep?: (b: Body) => void) {
  const world = newWorld(level);
  for (let t = 0; t < seconds; t += STEP) {
    step(level, world, body, role, input, t * 1000);
    onStep?.(body);
  }
}

describe('Sol & Nox’s levels', () => {
  it('all read, with both doors, starts and some gems for each', () => {
    expect(LEVELS.length).toBe(LEVEL_DEFS.length);
    for (const level of LEVELS) {
      expect(level.gems.some((g) => g.role === 0), level.name).toBe(true);
      expect(level.gems.some((g) => g.role === 1), level.name).toBe(true);
      expect(level.flags.length, level.name).toBeGreaterThan(0);
    }
  });

  it('says what’s wrong with a level that doesn’t read', () => {
    expect(() => readLevel({ ...ROOM, rows: ROOM.rows.map((r) => r.replace('A', '.')) })).toThrow(/both doors/);
    expect(() => readLevel({ ...ROOM, rows: [...ROOM.rows.slice(0, -1), '###'] })).toThrow(/wide/);
    expect(() => readLevel({ ...ROOM, things: [{ kind: 'gate', x: 1, y: 1, w: 1, h: 1, by: ['zz'] }] })).toThrow(/isn't there/);
  });

  // The search plays each level with the real physics; plates count as held by the partner.
  it.each(LEVELS.map((level, i) => [i + 1, level] as const))('level %i can be finished by both, with every gem, flag, plate and lever reachable', (_, level) => {
    const sol = solve(level, 0);
    const nox = solve(level, 1);
    expect(sol.door, 'Sol reaches the door').toBe(true);
    expect(nox.door, 'Nox reaches the door').toBe(true);
    level.gems.forEach((g, i) => expect((g.role === 0 ? sol : nox).gems.has(i), `gem at ${g.x},${g.y}`).toBe(true));
    level.flags.forEach((f, i) => expect(sol.flags.has(i) || nox.flags.has(i), `flag at ${f.x},${f.y}`).toBe(true));
    for (const p of level.plates) expect(sol.plates.has(p.id) || nox.plates.has(p.id), `plate ${p.id}`).toBe(true);
    for (const l of level.levers) expect(sol.levers.has(l.id) || nox.levers.has(l.id), `lever ${l.id}`).toBe(true);
  }, 60_000);
});

describe('moving', () => {
  it('jumps about three tiles high, and lands back where it started', () => {
    const b = newBody(standing(1, 5).x, standing(1, 5).y);
    run(room, b, 0, NONE, 0.2);
    expect(b.ground).toBe(true);
    const floor = b.y;
    let top = floor;
    run(room, b, 0, JUMP, 1.2, (x) => (top = Math.min(top, x.y)));
    expect(floor - top).toBeGreaterThan(2.6);
    expect(floor - top).toBeLessThan(3.2);
    expect(b.y).toBeCloseTo(floor, 5);
  });

  it('lets each one stand on their own bridge and fall through the other’s', () => {
    const drop = (x: number, role: Role) => {
      const b = newBody(x + 0.15, 2);
      run(room, b, role, NONE, 1);
      return b.y + BODY_H;
    };
    expect(drop(6, 0)).toBeCloseTo(6, 3); // Sol on the light bridge
    expect(drop(6, 1)).toBeCloseTo(7, 3); // Nox through it
    expect(drop(7, 1)).toBeCloseTo(6, 3);
    expect(drop(7, 0)).toBeCloseTo(7, 3);
  });

  it('can’t walk through ground', () => {
    const b = newBody(standing(1, 5).x, standing(1, 5).y);
    run(room, b, 0, { left: true, right: false, jump: false }, 1);
    expect(b.x).toBeCloseTo(1, 5);
  });

  it('burns Nox in sunlight, swallows Sol in shadow, and brambles and beetles get both', () => {
    const inPool = (x: number) => ({ x: x + 0.15, y: 7 - BODY_H, w: BODY_W, h: BODY_H });
    expect(hazard(room, 0, inPool(3), 0)).toBeNull();
    expect(hazard(room, 1, inPool(3), 0)).toBe('sun');
    expect(hazard(room, 0, inPool(4), 0)).toBe('shadow');
    expect(hazard(room, 1, inPool(4), 0)).toBeNull();
    expect(hazard(room, 0, inPool(5), 0)).toBe('bramble');
    expect(hazard(room, 1, inPool(5), 0)).toBe('bramble');
    expect(hazard(room, 0, { ...inPool(1), y: room.h + 2 }, 0)).toBe('fall');
    const beetles = LEVELS.find((l) => l.crawlers.length)!;
    const c = crawlerAt(beetles.crawlers[0]!, 1234);
    expect(hazard(beetles, 0, { x: c.x, y: c.y + c.h - BODY_H, w: BODY_W, h: BODY_H }, 1234)).toBe('beetle');
  });
});

describe('the world’s rules', () => {
  it('flips a gate with either of its levers, like a stairwell light, and only from beside one', () => {
    const w = newWorld(room);
    expect(pullLever(room, w, 'a', standing(6, 5), 0)).toBe(false); // too far
    expect(pullLever(room, w, 'a', standing(1, 5), 0)).toBe(true);
    expect(wantsOn(w, ['a', 'b'])).toBe(true);
    expect(pullLever(room, w, 'b', standing(9, 5), 100)).toBe(true);
    expect(wantsOn(w, ['a', 'b'])).toBe(false);
    expect(pullLever(room, w, 'a', standing(1, 5), 200)).toBe(true);
    expect(deviceRect(room, w, 0, 200).h).toBe(3);
    expect(deviceRect(room, w, 0, 200 + GATE_SECONDS * 500).h).toBeCloseTo(1.5);
    expect(deviceRect(room, w, 0, 200 + GATE_SECONDS * 1000).h).toBe(0);
  });

  it('holds a gate open while someone stands on its plate', () => {
    const w = newWorld(room);
    expect(pressPlates(room, w, [standing(1, 5)], 0)).toBe(false);
    expect(pressPlates(room, w, [standing(1, 5), standing(8, 5)], 0)).toBe(true);
    expect(w.plates.p).toBe(true);
    expect(w.devices[1]!.on).toBe(true);
    expect(pressPlates(room, w, [standing(1, 5)], 1000)).toBe(true);
    expect(w.devices[1]!.on).toBe(false);
  });

  it('gives each gem once, to its own color only', () => {
    const w = newWorld(room);
    const sun = room.gems.findIndex((g) => g.role === 0);
    const moon = room.gems.findIndex((g) => g.role === 1);
    expect(takeGem(room, w, sun, 2, 1, standing(5, 5))).toBe(false); // Nox can't take Sol's
    expect(takeGem(room, w, sun, 2, 0, standing(1, 5))).toBe(false); // too far
    expect(takeGem(room, w, sun, 2, 0, standing(5, 5))).toBe(true);
    expect(takeGem(room, w, sun, 3, 0, standing(5, 5))).toBe(false); // gone
    expect(takeGem(room, w, moon, 3, 1, standing(6, 5))).toBe(true);
    expect(gemsOf(w, 2)).toBe(1);
    expect(gemsOf(w, 3)).toBe(1);
  });

  it('moves a team’s checkpoint forward only, and brings them back there', () => {
    const w = newWorld(room);
    expect(spawnPoint(room, w, 0, 0, BODY_H).x).toBeCloseTo(1.15);
    expect(reachFlag(room, w, 0, 0, standing(1, 5))).toBe(false);
    expect(reachFlag(room, w, 0, 0, standing(8, 5))).toBe(true);
    expect(reachFlag(room, w, 0, 0, standing(8, 5))).toBe(false);
    expect(w.flags).toEqual([0, -1, -1, -1]);
    const back = spawnPoint(room, w, 0, 1, BODY_H);
    expect(back.x).toBeGreaterThan(8);
    expect(back.y + BODY_H).toBeCloseTo(6);
  });

  it('finishes a team only when both stand in their own doors', () => {
    const w = newWorld(room);
    expect(checkDone(room, w, 1, standing(10, 5), standing(10, 5), 500)).toBe(false);
    expect(checkDone(room, w, 1, standing(12, 5), standing(10, 5), 500)).toBe(false);
    expect(checkDone(room, w, 1, standing(10, 5), standing(12, 5), 500)).toBe(true);
    expect(w.done).toEqual([null, 500, null, null]);
    expect(checkDone(room, w, 1, standing(10, 5), standing(12, 5), 900)).toBe(false);
  });
});

describe('Sol & Nox’s messages', () => {
  it('reads what a page sends, and nothing else', () => {
    expect(parseClientMessage('{"t":"sit","slot":7}')).toEqual({ t: 'sit', slot: 7 });
    expect(parseClientMessage(`{"t":"sit","slot":${SLOTS}}`)).toBeNull();
    expect(parseClientMessage('{"t":"level","level":0}')).toBeNull();
    expect(parseClientMessage(`{"t":"level","level":${LEVELS.length}}`)).toEqual({ t: 'level', level: LEVELS.length });
    expect(parseClientMessage('{"t":"pos","s":[1.23456,2,3,4,2]}')).toEqual({ t: 'pos', s: [1.235, 2, 3, 4, 2] });
    expect(parseClientMessage('{"t":"pos","s":[1,2,3,4]}')).toBeNull();
    expect(parsePos([1, 2, 3, 4, 1.5])).toBeNull();
    expect(parsePos([1e9, 2, 3, 4, 0])).toBeNull();
    expect(parseClientMessage('{"t":"lever","id":"' + 'x'.repeat(21) + '"}')).toBeNull();
    expect(parseClientMessage('{"t":"boom"}')).toBeNull();
    expect(parseClientMessage('nope')).toBeNull();
    expect(parseClientMessage(' '.repeat(2001))).toBeNull();
  });

  it('starts only when every team that has anyone has both a Sol and a Nox', () => {
    const seats = (...filled: number[]) => Array.from({ length: SLOTS }, (_, i) => filled.includes(i));
    expect(cantStart(seats())).toMatch(/Sit down/);
    expect(cantStart(seats(0))).toBe('Sunflower & Midnight needs a Nox.');
    expect(cantStart(seats(0, 1, 3))).toBe('Bumblebee & Indigo needs a Sol.');
    expect(cantStart(seats(0, 1))).toBeNull();
    expect(cantStart(seats(4, 5, 6, 7))).toBeNull();
    expect(teamsReady(seats(0, 1, 6, 7))).toEqual([0, 3]);
  });

  it('gives every team its own shade of day and night', () => {
    expect(TEAM_COLORS.map((c) => c.sol.name)).toEqual(['Sunflower', 'Bumblebee', 'Marigold', 'Lemon']);
    expect(new Set(TEAM_COLORS.flatMap((_, t) => [colorOf(t, 0), colorOf(t, 1)])).size).toBe(8);
  });
});

function venue() {
  let data: SolnoxData | null = null;
  let now = 1_000_000;
  const open: (Socket & { got: ServerMessage[] })[] = [];
  const host = new SolnoxHost({ load: () => data, save: (d) => (data = structuredClone(d)), sockets: () => open, now: () => now });
  const connect = (page: string, person: Socket['person'] = null) => {
    const s = { page, person, host: host.isHost(person), got: [] as ServerMessage[], send: (m: string) => s.got.push(JSON.parse(m) as ServerMessage) };
    open.push(s);
    host.welcome(s);
    return s;
  };
  const say = (s: Socket, m: object) => host.message(s, JSON.stringify(m));
  const view = (s: { got: ServerMessage[] }): RoomView => (s.got.filter((m) => m.t === 'state').at(-1) as Extract<ServerMessage, { t: 'state' }>).game;
  const world = (s: { got: ServerMessage[] }) => (s.got.filter((m) => m.t === 'world').at(-1) as Extract<ServerMessage, { t: 'world' }> | undefined)?.w;
  return { host, connect, say, view, world, data: () => data, later: (ms: number) => (now += ms), open };
}
const ann = { id: 'u-ann', name: 'Ann', picture: null };
const page = (c: string) => c.repeat(16);
/** Where a body standing at this tile is, as a page sends it. */
const at = (x: number, y: number, flags = 2): Pos => [x + 0.15, y + 1 - BODY_H, 0, 0, flags];

/** A room with Ann (host, Sol) and Bob (Nox) on the first team, playing `level`. */
function playing(level = 1) {
  const v = venue();
  v.host.create({ code: 'BCDF', hostId: 'u-ann' });
  const a = v.connect(page('a'), ann);
  const b = v.connect(page('b'));
  v.say(a, { t: 'sit', slot: 0 });
  v.say(b, { t: 'sit', slot: 1 });
  if (level !== 1) v.say(a, { t: 'level', level });
  v.say(a, { t: 'start' });
  return { v, a, b };
}

describe('the online venue', () => {
  it('opens a room for a day, with its opener as host', () => {
    const v = venue();
    expect(v.host.exists()).toBe(false);
    expect(v.host.create({ code: 'BCDF', hostId: 'u-ann' })).toBe(true);
    expect(v.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(false);
    expect(v.host.isHost(ann)).toBe(true);
    expect(v.host.isHost(null)).toBe(false);
    v.later(25 * 60 * 60 * 1000);
    expect(v.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(true);
  });

  it('lets people pick their partner by sitting beside them, and keeps a seat across a reconnect', () => {
    const v = venue();
    v.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const a = v.connect(page('a'), ann);
    const b = v.connect(page('b'));
    v.say(a, { t: 'sit', slot: 4 });
    v.say(b, { t: 'sit', slot: 4 });
    expect(b.got.at(-1)).toMatchObject({ t: 'error', message: 'That seat is taken.' });
    v.say(b, { t: 'sit', slot: 5 }); // Ann's Nox: the same team
    expect(v.view(a).seats.map((s) => s?.name ?? null)).toEqual([null, null, null, null, 'Ann', '', null, null]);
    expect(v.view(a).seats[4]!.host).toBe(true);
    expect(v.view(b).you).toBe(5);
    v.say(b, { t: 'sit', slot: 3 }); // moves, never sits twice
    expect(v.view(b).seats.filter(Boolean).length).toBe(2);
    v.open.splice(v.open.indexOf(b), 1);
    v.host.left();
    expect(v.view(a).seats[3]!.online).toBe(false);
    const back = v.connect(page('b'));
    expect(v.view(back).you).toBe(3);
    // Pages never learn each other's ids.
    expect(JSON.stringify(a.got)).not.toContain(page('b'));
    expect(JSON.stringify(back.got)).not.toContain(page('a'));
  });

  it('lets only the host pick the level and start, and only with whole teams', () => {
    const v = venue();
    v.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const a = v.connect(page('a'), ann);
    const b = v.connect(page('b'));
    v.say(a, { t: 'sit', slot: 0 });
    v.say(a, { t: 'start' });
    expect(a.got.at(-1)).toEqual({ t: 'error', message: 'Sunflower & Midnight needs a Nox.' });
    v.say(b, { t: 'sit', slot: 1 });
    v.say(b, { t: 'level', level: 3 });
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
    v.say(b, { t: 'start' });
    expect(v.view(a).lobby.phase).toBe('lobby');
    v.say(a, { t: 'level', level: 3 });
    v.say(a, { t: 'start' });
    expect(v.view(b).lobby).toMatchObject({ phase: 'play', level: 3, round: 1, teams: [0] });
    expect(v.world(b)).toEqual(newWorld(LEVELS[2]!));
    // Nobody changes seats in the middle of a level.
    v.say(b, { t: 'stand' });
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
  });

  it('passes each page’s position on to everyone else, and presses plates from it', () => {
    const level = LEVELS.findIndex((l) => l.plates.length) + 1;
    const { v, a, b } = playing(level);
    const plate = LEVELS[level - 1]!.plates[0]!;
    const watcher = v.connect(page('w'));
    v.say(b, { t: 'pos', s: at(plate.x, plate.y) });
    expect(a.got.at(-1)).toMatchObject({ t: 'world' });
    expect(v.world(a)!.plates[plate.id]).toBe(true);
    expect(a.got.filter((m) => m.t === 'p').at(-1)).toMatchObject({ t: 'p', i: 1, s: at(plate.x, plate.y) });
    expect(watcher.got.some((m) => m.t === 'p')).toBe(true);
    expect(b.got.some((m) => m.t === 'p')).toBe(false);
    // Dead, or gone, presses nothing.
    v.say(b, { t: 'pos', s: at(plate.x, plate.y, DEAD) });
    expect(v.world(a)!.plates[plate.id]).toBe(false);
    v.say(b, { t: 'pos', s: at(plate.x, plate.y) });
    v.open.splice(v.open.indexOf(b), 1);
    v.host.left();
    expect(v.world(a)!.plates[plate.id]).toBe(false);
    // A watcher's positions go nowhere.
    const before = a.got.length;
    v.say(watcher, { t: 'pos', s: at(plate.x, plate.y) });
    expect(a.got.length).toBe(before);
  });

  it('gives a gem only to someone standing at it, and says no by sending the world back', () => {
    const { v, a } = playing();
    const level = LEVELS[0]!;
    const i = level.gems.findIndex((g) => g.role === 0);
    const gem = level.gems[i]!;
    v.say(a, { t: 'pos', s: at(level.starts[0].x, level.starts[0].y) });
    v.say(a, { t: 'gem', i });
    expect(v.world(a)!.gems[i]).toBe(-1);
    v.say(a, { t: 'pos', s: at(gem.x, gem.y) });
    v.say(a, { t: 'gem', i });
    expect(v.world(a)!.gems[i]).toBe(0);
    v.say(a, { t: 'died' });
    expect(v.world(a)!.deaths[0]).toBe(1);
  });

  it('ends the level once every team is through its doors, and goes back to the lobby', () => {
    const v = venue();
    v.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const [a, b, c, d] = [v.connect(page('a'), ann), v.connect(page('b')), v.connect(page('c')), v.connect(page('d'))];
    [a, b, c, d].forEach((s, i) => v.say(s, { t: 'sit', slot: [0, 1, 6, 7][i] }));
    v.say(a, { t: 'start' });
    expect(v.view(a).lobby.teams).toEqual([0, 3]);
    const { doors } = LEVELS[0]!;
    const sol = at(doors[0].x, doors[0].y);
    const nox = at(doors[1].x, doors[1].y);
    v.say(a, { t: 'pos', s: sol });
    v.later(30_000);
    v.say(b, { t: 'pos', s: nox });
    expect(v.world(c)!.done).toEqual([30_000, null, null, null]);
    expect(v.view(c).lobby.phase).toBe('play');
    // A finished team can't change anything any more.
    v.say(a, { t: 'died' });
    expect(v.world(c)!.deaths[0]).toBe(0);
    v.say(c, { t: 'pos', s: sol });
    v.later(5_000);
    v.say(d, { t: 'pos', s: nox });
    expect(v.view(a).lobby.phase).toBe('results');
    expect(v.world(a)!.done).toEqual([30_000, null, null, 35_000]);
    v.say(b, { t: 'lobby' });
    expect(b.got.at(-1)).toMatchObject({ t: 'error' });
    v.say(a, { t: 'lobby' });
    expect(v.view(a).lobby.phase).toBe('lobby');
    expect(v.data()!.world).toBeNull();
    // Someone who opens the room later in a level gets the world too.
    v.say(a, { t: 'start' });
    const late = v.connect(page('e'));
    expect(v.world(late)).toEqual(newWorld(LEVELS[0]!));
    expect(v.view(late).lobby.round).toBe(2);
  });

  it('says there’s no room when there isn’t one', () => {
    const v = venue();
    const s = v.connect(page('a'));
    expect(s.got).toEqual([{ t: 'gone' }]);
  });
});

describe('Sol & Nox’s API', () => {
  const user: WebeckeUser = { id: 'u-ann', email: 'ann@example.com', name: 'Ann Example', picture: null, groups: [], role: 'member' };
  function apiEnv() {
    const { db, raw } = testDb();
    const hosts = new Map<string, ReturnType<typeof venue>>();
    const fetched: Headers[] = [];
    const env = {
      DB: db,
      VENUES: {
        idFromName: (name: string) => name,
        get: (code: string) => {
          if (!hosts.has(code)) hosts.set(code, venue());
          const v = hosts.get(code)!;
          return {
            create: (kind: string, input: { code: string; hostId: string }) => (expect(kind).toBe('solnox'), v.host.create(input)),
            fetch: async (_url: string, init: { headers: Headers }) => {
              expect(init.headers.get(KIND_HEADER)).toBe('solnox');
              fetched.push(init.headers);
              return new Response('socket');
            },
          };
        },
      },
    } as unknown as Env;
    return { env, raw, fetched };
  }
  const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleSolnox(new Request(`https://games.example.com${path}`, init), env, u);
  const upgrade = { headers: { upgrade: 'websocket' } };

  it('opens a room for someone signed in, finds it by code, and connects pages with their own id', async () => {
    const { env, fetched, raw } = apiEnv();
    expect((await call(env, '/api/solnox/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/solnox/games', user, { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(await (await call(env, `/api/solnox/games/${code}`, null)).json()).toEqual({ code });
    expect((await call(env, '/api/solnox/games/ZZZZ', null)).status).toBe(404);
    expect((await call(env, `/api/solnox/games/${code}/socket`, null, upgrade)).status).toBe(400);
    expect((await call(env, `/api/solnox/games/${code}/socket?page=${'p'.repeat(20)}`, null, upgrade)).status).toBe(200);
    expect(fetched.at(-1)!.get(PAGE_HEADER)).toBe('p'.repeat(20));
    expect(fetched.at(-1)!.get(PLAYER_HEADER)).toBeNull();
    await call(env, `/api/solnox/games/${code}/socket?page=${'p'.repeat(20)}`, user, upgrade);
    expect(readPerson(fetched.at(-1)!.get(PLAYER_HEADER))).toEqual({ id: 'u-ann', name: 'Ann', picture: null });
    // A day later it's gone.
    raw.prepare("update solnox_games set created_at = '2000-01-01T00:00:00.000Z'").run();
    expect((await call(env, `/api/solnox/games/${code}`, null)).status).toBe(404);
  });

  it('lets one person open only so many rooms a day', async () => {
    const { env } = apiEnv();
    for (let i = 0; i < 12; i++) expect((await call(env, '/api/solnox/games', user, { method: 'POST' })).status).toBe(201);
    expect((await call(env, '/api/solnox/games', user, { method: 'POST' })).status).toBe(429);
  });
});
