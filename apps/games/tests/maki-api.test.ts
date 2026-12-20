// Maki Loop's leaderboard API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { TICK_MS, botPlay, replay, type Tap } from '../shared/maki';
import { MAX_LEVEL_REACHED, MAX_TAPS, MAX_TICKS } from '../shared/maki-board';
import { makiLevel } from '../shared/maki-levels';
import { seededRandom } from '../shared/waddle';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { handleMaki } from '../worker/maki';
import { testDb } from './d1';

const NOW = new Date('2026-12-18T18:00:00Z');
const person = (name: string): WebeckeUser => ({ id: 'dev:' + name + '@example.com', name, email: name + '@example.com', picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat] = [person('ann'), person('ben'), person('cat')];

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  let tick = 0;
  const api = async (user: WebeckeUser | null, path: string, body?: unknown) => {
    const now = new Date(NOW.getTime() + 1000 * tick++);
    const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) };
    const res = await handleMaki(new Request('https://games.webecke.dev' + path, init), env, user, now);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const share = (user: WebeckeUser, reached: unknown) => api(user, '/api/maki/progress', { reached });
  const rows = () => raw.prepare('select user_id, level_reached, reached_at from maki_progress order by user_id').all();
  const clear = (user: WebeckeUser, round: unknown, taps: unknown) => api(user, '/api/maki/clears', { round, taps });
  const times = () => raw.prepare('select user_id, round, ticks, cleared_at from maki_times order by round, user_id').all();
  return { api, share, rows, clear, times };
}

describe('Maki Loop leaderboard: who can use it', () => {
  it('turns away anyone not signed in, without touching the database', async () => {
    const { api, rows } = setup();
    expect((await api(null, '/api/maki/progress', { reached: 3 })).status).toBe(401);
    expect((await api(null, '/api/maki/boards/levels')).status).toBe(401);
    expect(rows()).toEqual([]);
  });

  it('is reached through the Worker, which signs nobody in by itself', async () => {
    const { db } = testDb();
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const env = { DB: db, ASSETS: { fetch: async () => new Response('page') }, WEBECKE_DEV_USER: 'anonymous' } as unknown as Env;
    const res = await worker.fetch!(new Request('http://localhost:8787/api/maki/boards/levels') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(res.status).toBe(401);
  });

  it('records the signed-in person, whatever the body says', async () => {
    const { api, rows } = setup();
    await api(ann, '/api/maki/progress', { reached: 5, userId: ben.id });
    expect(rows()).toEqual([{ user_id: ann.id, level_reached: 5, reached_at: '2026-12-18T18:00:00.000Z' }]);
  });
});

describe('Maki Loop leaderboard: progress', () => {
  it('starts at level 1, and sharing level 1 writes no row', async () => {
    const { share, rows } = setup();
    expect((await share(ann, 1)).body).toEqual({ reached: 1 });
    expect(rows()).toEqual([]);
  });

  it('only goes up, and keeps when you first got there', async () => {
    const { share, rows } = setup();
    expect((await share(ann, 4)).body).toEqual({ reached: 4 });
    // Another phone that's further behind gets the account's back.
    expect((await share(ann, 2)).body).toEqual({ reached: 4 });
    expect(rows()).toEqual([{ user_id: ann.id, level_reached: 4, reached_at: '2026-12-18T18:00:00.000Z' }]);
    expect((await share(ann, 30)).body).toEqual({ reached: 30 });
    expect(rows()).toEqual([{ user_id: ann.id, level_reached: 30, reached_at: '2026-12-18T18:00:02.000Z' }]);
  });

  it('goes on past 24, since levels never run out', async () => {
    const { share } = setup();
    expect((await share(ann, 250)).body).toEqual({ reached: 250 });
    expect((await share(ann, MAX_LEVEL_REACHED)).body).toEqual({ reached: MAX_LEVEL_REACHED });
  });

  it('turns down a level that isn’t a whole number in range', async () => {
    const { api, share, rows } = setup();
    for (const reached of [0, -1, 1.5, MAX_LEVEL_REACHED + 1, '3', null, undefined]) expect((await share(ann, reached)).status, String(reached)).toBe(400);
    expect((await api(ann, '/api/maki/progress', 'not json')).status).toBe(400);
    expect(rows()).toEqual([]);
  });

  it('has nothing else', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/maki/boards/best')).status).toBe(404);
    expect((await api(ann, '/api/maki/boards/level:0')).status).toBe(404);
    expect((await api(ann, '/api/maki/boards/daily:2026-02-30')).status).toBe(404);
    expect((await api(ann, '/api/maki/boards/level:1/x')).status).toBe(404);
    expect((await api(ann, '/api/maki/boards/%E0%A4%A')).status).toBe(404);
    expect((await api(ann, '/api/maki/clears')).status).toBe(404);
    expect((await api(ann, '/api/maki/progress')).status).toBe(404);
    expect((await api(ann, '/api/maki/nope')).status).toBe(404);
  });
});

describe('Maki Loop leaderboard: ranking', () => {
  it('is empty until someone clears a level', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/maki/boards/levels')).body).toEqual({ board: 'levels', entries: [], me: null });
  });

  it('ranks by farthest level reached, a tie to whoever got there first, and says where you are', async () => {
    const { api, share } = setup();
    await share(ann, 12);
    await share(ben, 40);
    await share(cat, 12);
    const board = await api(cat, '/api/maki/boards/levels');
    expect(board.body).toEqual({
      board: 'levels',
      entries: [
        { userId: ben.id, reached: 40, rank: 1 },
        { userId: ann.id, reached: 12, rank: 2 },
        { userId: cat.id, reached: 12, rank: 3 },
      ],
      me: { userId: cat.id, reached: 12, rank: 3 },
    });
  });

  it('shows the top 10, and you below them', async () => {
    const { api, share } = setup();
    for (let i = 0; i < 11; i++) await share(person('p' + i), 50 - i);
    await share(ann, 2);
    const board = await api(ann, '/api/maki/boards/levels');
    expect(board.body.entries).toHaveLength(10);
    expect(board.body.me).toEqual({ userId: ann.id, reached: 2, rank: 12 });
  });
});

/** Clears of a round the computer player found, slowest first: each with its taps and how many ticks it took. */
function clears(round: string, count = 3): { taps: Tap[]; ticks: number }[] {
  const level = makiLevel(round);
  const found = new Map<number, Tap[]>();
  for (let seed = 1; found.size < count && seed < 400; seed++) {
    const { state, taps } = botPlay(level, seededRandom(seed));
    if (state.status === 'won' && !found.has(state.tick)) found.set(state.tick, taps);
  }
  expect(found.size).toBe(count);
  return [...found].map(([ticks, taps]) => ({ ticks, taps })).sort((a, b) => b.ticks - a.ticks);
}

describe('Maki Loop times: a clear', () => {
  it('turns away anyone not signed in', async () => {
    const { api, times } = setup();
    const [c] = clears('level:1', 1);
    expect((await api(null, '/api/maki/clears', { round: 'level:1', taps: c!.taps })).status).toBe(401);
    expect((await api(null, '/api/maki/boards/level:1')).status).toBe(401);
    expect(times()).toEqual([]);
  });

  it('is timed by replaying its taps, whatever else the body says, for the signed-in person', async () => {
    const { api, times } = setup();
    const [c] = clears('level:3', 1);
    const res = await api(ann, '/api/maki/clears', { round: 'level:3', taps: c!.taps, ms: 1, ticks: 1, userId: ben.id });
    expect(res).toEqual({ status: 200, body: { ms: c!.ticks * TICK_MS, best: c!.ticks * TICK_MS } });
    expect(times()).toEqual([{ user_id: ann.id, round: 'level:3', ticks: c!.ticks, cleared_at: '2026-12-18T18:00:00.000Z' }]);
  });

  it('keeps only your fastest, and when you first set it', async () => {
    const { clear, times } = setup();
    const [slow, mid, fast] = clears('level:2');
    expect((await clear(ann, 'level:2', mid!.taps)).body).toEqual({ ms: mid!.ticks * TICK_MS, best: mid!.ticks * TICK_MS });
    // Slower: kept out, and the best comes back.
    expect((await clear(ann, 'level:2', slow!.taps)).body).toEqual({ ms: slow!.ticks * TICK_MS, best: mid!.ticks * TICK_MS });
    // The same time again doesn't move when it was set.
    await clear(ann, 'level:2', mid!.taps);
    expect(times()).toEqual([{ user_id: ann.id, round: 'level:2', ticks: mid!.ticks, cleared_at: '2026-12-18T18:00:00.000Z' }]);
    expect((await clear(ann, 'level:2', fast!.taps)).body).toEqual({ ms: fast!.ticks * TICK_MS, best: fast!.ticks * TICK_MS });
    expect(times()).toEqual([{ user_id: ann.id, round: 'level:2', ticks: fast!.ticks, cleared_at: '2026-12-18T18:00:03.000Z' }]);
  });

  it('turns down taps that don’t clear the round, and taps from another round', async () => {
    const { clear, times } = setup();
    const [c] = clears('level:4', 1);
    // All but the last tap: the round isn't done.
    expect(replay(makiLevel('level:4'), c!.taps.slice(0, -1)).status).not.toBe('won');
    expect((await clear(ann, 'level:4', c!.taps.slice(0, -1))).status).toBe(400);
    expect((await clear(ann, 'level:5', c!.taps)).status).toBe(400);
    expect(times()).toEqual([]);
  });

  it('turns down a round or taps that aren’t real', async () => {
    const { api, clear, times } = setup();
    const [c] = clears('level:1', 1);
    for (const round of ['level:0', 'level:100000', 'level:01', 'daily:2026-02-30', 'daily:today', 'levels', '', null, 3]) {
      expect((await clear(ann, round, c!.taps)).status, String(round)).toBe(400);
    }
    const backwards: Tap[] = [...c!.taps].reverse();
    const late: Tap[] = [[MAX_TICKS + 1, 0]];
    const tooMany: Tap[] = Array.from({ length: MAX_TAPS + 1 }, () => [0, 0]);
    for (const taps of [[], backwards, late, tooMany, [[1.5, 0]], [[0, -1]], [[0, 32]], [[0]], [['0', 0]], 'taps', null]) {
      expect((await clear(ann, 'level:1', taps)).status, JSON.stringify(taps).slice(0, 40)).toBe(400);
    }
    expect((await api(ann, '/api/maki/clears', 'not json')).status).toBe(400);
    expect(times()).toEqual([]);
  });

  it('takes a day’s rush only while that day is open', async () => {
    const { clear, times } = setup();
    // NOW is 2026-12-18 in UTC; phones a day either side still count.
    for (const day of ['2026-12-17', '2026-12-18', '2026-12-19']) {
      const [c] = clears(`daily:${day}`, 1);
      expect((await clear(ann, `daily:${day}`, c!.taps)).status, day).toBe(200);
    }
    const [old] = clears('daily:2026-12-10', 1);
    expect((await clear(ann, 'daily:2026-12-10', old!.taps)).status).toBe(400);
    expect(times()).toHaveLength(3);
  });
});

describe('Maki Loop times: a round’s board', () => {
  it('is empty until someone clears it', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/maki/boards/level:7')).body).toEqual({ board: 'level:7', entries: [], me: null });
  });

  it('ranks the fastest first, a tie to whoever set it first, each round on its own, and says where you are', async () => {
    const { api, clear } = setup();
    const [slow, , fast] = clears('level:2');
    await clear(cat, 'level:2', slow!.taps);
    await clear(ann, 'level:2', fast!.taps);
    await clear(ben, 'level:2', fast!.taps);
    await clear(ben, 'level:1', clears('level:1', 1)[0]!.taps);
    const ms = (c: { ticks: number }) => c.ticks * TICK_MS;
    // The address may come encoded, as the page sends it.
    const board = await api(cat, '/api/maki/boards/level%3A2');
    expect(board.body).toEqual({
      board: 'level:2',
      entries: [
        { userId: ann.id, ms: ms(fast!), rank: 1 },
        { userId: ben.id, ms: ms(fast!), rank: 2 },
        { userId: cat.id, ms: ms(slow!), rank: 3 },
      ],
      me: { userId: cat.id, ms: ms(slow!), rank: 3 },
    });
    expect((await api(ann, '/api/maki/boards/level:1')).body.entries).toEqual([{ userId: ben.id, ms: expect.any(Number), rank: 1 }]);
  });

  it('shows the top 10, and you below them', async () => {
    const { api, clear } = setup();
    const found = clears('level:1', 2);
    for (let i = 0; i < 11; i++) await clear(person('p' + i), 'level:1', found[1]!.taps);
    await clear(ann, 'level:1', found[0]!.taps);
    const board = await api(ann, '/api/maki/boards/level:1');
    expect(board.body.entries).toHaveLength(10);
    expect(board.body.me).toEqual({ userId: ann.id, ms: found[0]!.ticks * TICK_MS, rank: 12 });
  });

  it('shows a day’s rush after the day has closed', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/maki/boards/daily:2026-11-01')).status).toBe(200);
  });
});
