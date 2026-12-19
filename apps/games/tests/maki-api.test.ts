// Maki Loop's leaderboard API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { MAX_LEVEL_REACHED } from '../shared/maki-board';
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
  return { api, share, rows };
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
