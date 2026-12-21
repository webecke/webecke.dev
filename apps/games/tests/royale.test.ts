// Goat Royale: the brawl (running, charging, rams, falls, the end), the computer goats, and party mode (the venue and its API).
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { COUNTDOWN, IDLE, ISLAND_START, LIVES, TIME_LIMIT, botInput, newBrain, newRoyale, step, type Input, type RoyaleState } from '../shared/royale';
import { NO_SHOW, isCode, parsePadMessage, parseTvMessage, type ServerMessage } from '../shared/royale-online';
import { RoyaleHost, type RoyaleData, type Socket } from '../worker/royale/host';
import { handleRoyale } from '../worker/royale/api';
import { PAD_HEADER, PERSON_HEADER, ROLE_HEADER, readPerson } from '../worker/royale/venue';
import { KIND_HEADER } from '../worker/venue/wire';
import type { Env } from '../worker/env';
import { testDb } from './d1';

const DT = 1 / 120;
/** Runs the brawl for `secs` with these inputs (a function of time, or fixed). */
function run(s: RoyaleState, secs: number, inputs: Input[] | ((t: number) => Input[])) {
  const events: RoyaleState['events'] = [];
  for (let t = 0; t < secs; t += DT) {
    s.events = [];
    step(s, typeof inputs === 'function' ? inputs(t) : inputs, DT);
    events.push(...s.events);
  }
  return events;
}
/** A fight already going, with nothing in the way. */
function fight(goats = 2): RoyaleState {
  const s = newRoyale(goats, 7);
  s.rocks = [];
  s.cloverIn = 999;
  run(s, COUNTDOWN + DT, []);
  return s;
}
const place = (s: RoyaleState, i: number, x: number, y: number, face = 0) => Object.assign(s.goats[i]!, { x, y, face, vx: 0, vy: 0 });

describe('the brawl', () => {
  it('counts down, then lets goats run where their sticks point', () => {
    const s = newRoyale(2, 1);
    const x0 = s.goats[0]!.x;
    run(s, 1, [{ x: 1, y: 0, b: false }, IDLE]);
    expect(s.goats[0]!.x).toBe(x0);
    run(s, COUNTDOWN, []);
    expect(s.phase).toBe('fight');
    run(s, 0.5, [{ x: 1, y: 0, b: false }, IDLE]);
    expect(s.goats[0]!.x).toBeGreaterThan(x0 + 30);
  });

  it('winds up while the button is held and charges on letting go, harder the longer', () => {
    const dist = (hold: number) => {
      const s = fight();
      place(s, 0, -60, 0, 0);
      place(s, 1, 0, 100);
      run(s, hold, [{ x: 0, y: 0, b: true }, IDLE]);
      const events = run(s, 0.8, [IDLE, IDLE]);
      expect(events.some((e) => e.k === 'dash')).toBe(true);
      return s.goats[0]!.x + 60;
    };
    expect(dist(0.7)).toBeGreaterThan(dist(0.1) + 30);
  });

  it('sends a rammed goat flying, further the dizzier it is, and credits the knock-out', () => {
    const fly = (daze: number) => {
      const s = fight();
      place(s, 0, -40, 0, 0);
      place(s, 1, -10, 0);
      s.goats[1]!.daze = daze;
      run(s, 0.5, [{ x: 0, y: 0, b: true }, IDLE]);
      const events = run(s, 1.2, [IDLE, IDLE]);
      expect(events.find((e) => e.k === 'hit')).toMatchObject({ goat: 1, by: 0 });
      return { s, events };
    };
    const calm = fly(0);
    const dizzy = fly(120);
    expect(calm.s.goats[1]!.fall).toBeNull();
    expect(calm.s.goats[1]!.daze).toBeGreaterThan(0);
    expect(dizzy.events.find((e) => e.k === 'fall')).toEqual({ k: 'fall', goat: 1, by: 0 });
    expect(dizzy.s.goats[1]!.lives).toBe(LIVES - 1);
    expect(dizzy.s.goats[0]!.kos).toBe(1);
  });

  it('brings a fallen goat back in the middle, clear-headed and safe for a moment', () => {
    const s = fight();
    place(s, 1, ISLAND_START + 5, 0);
    s.goats[1]!.daze = 80;
    const events = run(s, 3, [IDLE, IDLE]);
    expect(events.filter((e) => e.k === 'fall')).toEqual([{ k: 'fall', goat: 1, by: null }]);
    expect(events.some((e) => e.k === 'back')).toBe(true);
    const g = s.goats[1]!;
    expect(g.fall).toBeNull();
    expect(Math.hypot(g.x, g.y)).toBeLessThan(ISLAND_START * 0.4);
    expect(g.daze).toBe(0);
  });

  it('bonks a goat that charges into a rock', () => {
    const s = fight();
    s.rocks = [{ x: 0, y: 0, r: 12 }];
    place(s, 0, -50, 0, 0);
    run(s, 0.4, [{ x: 0, y: 0, b: true }, IDLE]);
    const events = run(s, 0.6, [IDLE, IDLE]);
    expect(events).toContainEqual({ k: 'bonk', goat: 0 });
  });

  it('crumbles the island, and ends with the last goat standing first', () => {
    const s = fight(3);
    run(s, 50, []);
    expect(s.island).toBeLessThan(ISLAND_START);
    s.goats[1]!.lives = 0;
    s.goats[2]!.lives = 1;
    place(s, 2, 200, 0);
    run(s, 1.5, []);
    expect(s.phase).toBe('over');
    expect(s.places).toEqual([1, 3, 2]);
  });

  it('ends at the time limit: most lives, then most knock-outs', () => {
    const s = fight(3);
    s.goats[0]!.lives = 2;
    s.goats[1]!.kos = 2;
    s.goats[2]!.kos = 1;
    s.t = TIME_LIMIT - DT / 2;
    run(s, DT * 2, []);
    expect(s.places).toEqual([3, 1, 2]);
  });
});

describe('the computer goats', () => {
  it('finish a brawl, and hard beats easy', () => {
    let hard = 0;
    for (let g = 0; g < 10; g++) {
      const s = newRoyale(2, g + 1);
      const brains = [newBrain(g % 2 ? 'hard' : 'easy', g), newBrain(g % 2 ? 'easy' : 'hard', g + 50)];
      for (let t = 0; t < 200 && s.phase !== 'over'; t += DT) step(s, brains.map((b, i) => botInput(s, i, b, DT)), DT);
      expect(s.phase).toBe('over');
      if (s.places![g % 2 ? 0 : 1] === 1) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(8);
  });
});

// ---------- Online ----------

describe('messages', () => {
  it('reads a phone’s controls, clamped, and nothing else', () => {
    expect(parsePadMessage('{"t":"in","x":3,"y":-0.5,"b":true}')).toEqual({ t: 'in', x: 1, y: -0.5, b: true });
    expect(parsePadMessage('{"t":"in","x":"1","y":0,"b":true}')).toBeNull();
    expect(parsePadMessage('{"t":"start"}')).toEqual({ t: 'start' });
    expect(parsePadMessage('{"t":"show"}')).toBeNull();
    expect(parsePadMessage('nope')).toBeNull();
  });

  it('reads what the TV shows, and keeps it to four goats', () => {
    const show = { phase: 'fight', goats: [{ lives: 2, kos: 1, daze: 40.4, bot: false }, null, { lives: 3, kos: 0, daze: 0, bot: true }, null], places: null, bots: 'hard', brawl: 1766000000000 };
    expect(parseTvMessage(JSON.stringify({ t: 'show', show }))).toEqual({ t: 'show', show: { ...show, goats: [{ lives: 2, kos: 1, daze: 40, bot: false }, null, { lives: 3, kos: 0, daze: 0, bot: true }, null] } });
    // A brawl number that isn't one reads as none yet.
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, brawl: 'x' } }))?.show.brawl).toBe(0);
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, brawl: -3 } }))?.show.brawl).toBe(0);
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, goats: [null] } }))).toBeNull();
    expect(parseTvMessage(JSON.stringify({ t: 'show', show: { ...show, phase: 'party' } }))).toBeNull();
  });
});

function partyGame() {
  let data: RoyaleData | null = null;
  let now = 1_000_000;
  const open: (Socket & { got: ServerMessage[] })[] = [];
  const host = new RoyaleHost({ load: () => data, save: (d) => (data = d), sockets: () => open, now: () => now });
  const connect = (role: 'tv' | 'pad', pad: string | null, person: Socket['person'] = null) => {
    const s = { role, pad, person, got: [] as ServerMessage[], send: (m: string) => s.got.push(JSON.parse(m) as ServerMessage) };
    open.push(s);
    host.welcome(s);
    return s;
  };
  const drop = (s: Socket) => {
    open.splice(open.indexOf(s as (typeof open)[number]), 1);
    host.left();
  };
  const lastView = (s: { got: ServerMessage[] }) => (s.got.filter((m) => m.t === 'view').at(-1) as Extract<ServerMessage, { t: 'view' }>).view;
  return { host, connect, drop, lastView, data: () => data, later: (ms: number) => (now += ms) };
}
const ann = { id: 'u-ann', name: 'Ann', picture: null };

describe('party mode', () => {
  it('lets only its opener be the TV, and anyone a phone', () => {
    const r = partyGame();
    expect(r.host.allows('pad', null)).toBe(false);
    expect(r.host.create({ code: 'BCDF', hostId: 'u-ann' })).toBe(true);
    expect(r.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(false);
    expect(r.host.allows('tv', ann)).toBe(true);
    expect(r.host.allows('tv', { ...ann, id: 'u-bob' })).toBe(false);
    expect(r.host.allows('tv', null)).toBe(false);
    expect(r.host.allows('pad', null)).toBe(true);
    // A day later the code can start a new game.
    r.later(25 * 60 * 60 * 1000);
    expect(r.host.create({ code: 'BCDF', hostId: 'u-bob' })).toBe(true);
  });

  it('seats phones in the first free slots, gives a phone its slot back, and turns away a fifth', () => {
    const r = partyGame();
    r.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const tv = r.connect('tv', null, ann);
    const pads = ['a', 'b', 'c', 'd', 'e'].map((k) => r.connect('pad', k.repeat(16), k === 'a' ? ann : null));
    expect(pads.map((p) => r.lastView(p).you)).toEqual([0, 1, 2, 3, null]);
    expect(r.lastView(tv).slots.map((s) => s?.name)).toEqual(['Ann', '', '', '']);
    r.drop(pads[1]!);
    expect(r.lastView(tv).slots[1]!.online).toBe(false);
    const back = r.connect('pad', 'b'.repeat(16));
    expect(r.lastView(back).you).toBe(1);
    // Leaving frees the slot; the fifth phone can then take it.
    r.host.message(pads[2]!, '{"t":"leave"}');
    r.host.message(pads[4]!, '{"t":"join"}');
    expect(r.lastView(pads[4]!).you).toBe(2);
    // Phones never learn each other's ids.
    expect(JSON.stringify(pads[0]!.got)).not.toContain('b'.repeat(16));
  });

  it('passes a phone’s controls and Start to the TV only, and what the TV shows to the phones', () => {
    const r = partyGame();
    r.host.create({ code: 'BCDF', hostId: 'u-ann' });
    const tv = r.connect('tv', null, ann);
    const pad = r.connect('pad', 'a'.repeat(16));
    const other = r.connect('pad', 'b'.repeat(16));
    r.host.message(other, '{"t":"in","x":0.5,"y":0,"b":true}');
    r.host.message(pad, '{"t":"start"}');
    expect(tv.got.filter((m) => m.t !== 'view')).toEqual([
      { t: 'in', slot: 1, x: 0.5, y: 0, b: true },
      { t: 'start', slot: 0 },
    ]);
    expect(pad.got.some((m) => m.t === 'in')).toBe(false);
    const show = { ...NO_SHOW, phase: 'fight' as const };
    r.host.message(tv, JSON.stringify({ t: 'show', show }));
    expect(r.lastView(pad).show.phase).toBe('fight');
    expect(r.data()!.show.phase).toBe('fight');
    // A phone can't pretend to be the TV.
    r.host.message(pad, JSON.stringify({ t: 'show', show: NO_SHOW }));
    expect(pad.got.at(-1)).toMatchObject({ t: 'error' });
  });

  it('says there’s no game when there isn’t one', () => {
    const r = partyGame();
    const pad = r.connect('pad', 'a'.repeat(16));
    expect(pad.got).toEqual([{ t: 'gone' }]);
  });
});

describe('Goat Royale’s API', () => {
  const user: WebeckeUser = { id: 'u-ann', email: 'ann@example.com', name: 'Ann Example', picture: null, groups: [], role: 'member' };
  function apiEnv() {
    const { db, raw } = testDb();
    const hosts = new Map<string, ReturnType<typeof partyGame>>();
    const fetched: Headers[] = [];
    const env = {
      DB: db,
      VENUES: {
        idFromName: (name: string) => name,
        get: (code: string) => {
          if (!hosts.has(code)) hosts.set(code, partyGame());
          const r = hosts.get(code)!;
          return {
            create: (kind: string, input: { code: string; hostId: string }) => (expect(kind).toBe('royale'), r.host.create(input)),
            fetch: async (_url: string, init: { headers: Headers }) => {
            expect(init.headers.get(KIND_HEADER)).toBe('royale');
              fetched.push(init.headers);
              return new Response('socket');
            },
          };
        },
      },
    } as unknown as Env;
    return { env, raw, fetched };
  }
  const call = (env: Env, path: string, u: WebeckeUser | null, init: RequestInit = {}) => handleRoyale(new Request(`https://games.example.com${path}`, init), env, u);
  const upgrade = { headers: { upgrade: 'websocket' } };

  it('starts a game for someone signed in and finds it by code', async () => {
    const { env } = apiEnv();
    expect((await call(env, '/api/royale/games', null, { method: 'POST' })).status).toBe(401);
    const res = await call(env, '/api/royale/games', user, { method: 'POST' });
    expect(res.status).toBe(201);
    const { code } = (await res.json()) as { code: string };
    expect(isCode(code)).toBe(true);
    expect(await (await call(env, `/api/royale/games/${code}`, null)).json()).toEqual({ code });
    expect((await call(env, '/api/royale/games/ZZZZ', null)).status).toBe(404);
  });

  it('connects the TV as its opener only, and phones with their own id, passing who they are', async () => {
    const { env, fetched } = apiEnv();
    const { code } = (await (await call(env, '/api/royale/games', user, { method: 'POST' })).json()) as { code: string };
    expect((await call(env, `/api/royale/games/${code}/socket?as=tv`, null, upgrade)).status).toBe(401);
    expect((await call(env, `/api/royale/games/${code}/socket`, null, upgrade)).status).toBe(400);
    expect((await call(env, `/api/royale/games/${code}/socket?pad=${'x'.repeat(20)}`, null, upgrade)).status).toBe(200);
    expect(fetched.at(-1)!.get(ROLE_HEADER)).toBe('pad');
    expect(fetched.at(-1)!.get(PAD_HEADER)).toBe('x'.repeat(20));
    expect(fetched.at(-1)!.get(PERSON_HEADER)).toBeNull();
    await call(env, `/api/royale/games/${code}/socket?as=tv`, user, upgrade);
    expect(fetched.at(-1)!.get(ROLE_HEADER)).toBe('tv');
    expect(readPerson(fetched.at(-1)!.get(PERSON_HEADER))).toEqual({ id: 'u-ann', name: 'Ann', picture: null });
  });

  it('forgets a game after a day', async () => {
    const { env, raw } = apiEnv();
    const { code } = (await (await call(env, '/api/royale/games', user, { method: 'POST' })).json()) as { code: string };
    raw.prepare("update royale_games set created_at = '2000-01-01T00:00:00.000Z'").run();
    expect((await call(env, `/api/royale/games/${code}`, null)).status).toBe(404);
  });
});
