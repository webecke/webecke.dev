// Star Slice's leaderboard API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT, MAX_LEVEL } from '../shared/starslice/levels';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { handleStarslice } from '../worker/starslice';
import { testDb } from './d1';

const NOW = new Date('2026-12-17T18:00:00Z');
const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat] = [person('ann'), person('ben'), person('cat')];

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  let tick = 0;
  /** Each call a second later than the last, so ties have an order. */
  const api = async (user: WebeckeUser | null, path: string, body?: unknown) => {
    const now = new Date(NOW.getTime() + 1000 * tick++);
    const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) };
    const res = await handleStarslice(new Request(`https://games.webecke.dev${path}`, init), env, user, now);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const share = (user: WebeckeUser, done: unknown) => api(user, '/api/starslice/progress', { done });
  const rows = () => raw.prepare('select user_id, levels_done, reached_at from starslice_progress order by user_id').all();
  return { api, share, rows };
}

describe('who can use it', () => {
  it('turns away anyone not signed in, without touching the database', async () => {
    const { api, rows } = setup();
    expect((await api(null, '/api/starslice/progress', { done: 3 })).status).toBe(401);
    expect((await api(null, '/api/starslice/boards/levels')).status).toBe(401);
    expect(rows()).toEqual([]);
  });

  it('is reached through the Worker, which signs nobody in by itself', async () => {
    const { db } = testDb();
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const env = { DB: db, ASSETS: { fetch: async () => new Response('page') }, WEBECKE_DEV_USER: 'anonymous' } as unknown as Env;
    const res = await worker.fetch!(new Request('http://localhost:8787/api/starslice/boards/levels') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(res.status).toBe(401);
  });

  it('records the signed-in person, whatever the body says', async () => {
    const { api, rows } = setup();
    await api(ann, '/api/starslice/progress', { done: 2, userId: ben.id });
    expect(rows()).toEqual([{ user_id: ann.id, levels_done: 2, reached_at: '2026-12-17T18:00:00.000Z' }]);
  });
});

describe('progress', () => {
  it('starts at nothing, and sharing nothing writes no row', async () => {
    const { share, rows } = setup();
    expect((await share(ann, 0)).body).toEqual({ done: 0 });
    expect(rows()).toEqual([]);
  });

  it('only goes up, and keeps when you first got there', async () => {
    const { share, rows } = setup();
    expect((await share(ann, 3)).body).toEqual({ done: 3 });
    // Another phone that's further behind gets the account's back.
    expect((await share(ann, 1)).body).toEqual({ done: 3 });
    expect((await share(ann, 3)).body).toEqual({ done: 3 });
    expect(rows()).toEqual([{ user_id: ann.id, levels_done: 3, reached_at: '2026-12-17T18:00:00.000Z' }]);
    expect((await share(ann, 5)).body).toEqual({ done: 5 });
    expect(rows()).toEqual([{ user_id: ann.id, levels_done: 5, reached_at: '2026-12-17T18:00:03.000Z' }]);
  });

  it('turns down a count that isn’t a whole number of levels', async () => {
    const { api, share, rows } = setup();
    for (const done of [-1, 1.5, MAX_LEVEL + 1, '3', null, undefined]) expect((await share(ann, done)).status, String(done)).toBe(400);
    expect((await api(ann, '/api/starslice/progress', 'not json')).status).toBe(400);
    expect((await share(ann, LEVEL_COUNT)).body).toEqual({ done: LEVEL_COUNT });
    expect((await share(ann, 13)).body).toEqual({ done: 13 });
    expect((await share(ann, 150)).body).toEqual({ done: 150 });
    expect(rows()).toHaveLength(1);
  });

  it('has nothing else', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/starslice/boards/best')).status).toBe(404);
    expect((await api(ann, '/api/starslice/progress')).status).toBe(404);
    expect((await api(ann, '/api/starslice/nope')).status).toBe(404);
  });
});

describe('the leaderboard', () => {
  it('is empty until someone finishes a level', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/starslice/boards/levels')).body).toEqual({ board: 'levels', entries: [], me: null });
  });

  it('ranks by levels finished, a tie to whoever got there first, and says where you are', async () => {
    const { api, share } = setup();
    await share(ann, 4);
    await share(ben, 6);
    await share(cat, 4);
    const board = await api(cat, '/api/starslice/boards/levels');
    expect(board.body).toEqual({
      board: 'levels',
      entries: [
        { userId: ben.id, done: 6, rank: 1 },
        { userId: ann.id, done: 4, rank: 2 },
        { userId: cat.id, done: 4, rank: 3 },
      ],
      me: { userId: cat.id, done: 4, rank: 3 },
    });
  });

  it('shows the top 10, and you below them', async () => {
    const { api, share } = setup();
    for (let i = 0; i < 11; i++) await share(person(`p${i}`), LEVEL_COUNT - (i % 10));
    await share(ann, 1);
    const board = await api(ann, '/api/starslice/boards/levels');
    expect(board.body.entries).toHaveLength(10);
    expect(board.body.me).toEqual({ userId: ann.id, done: 1, rank: 12 });
  });
});
