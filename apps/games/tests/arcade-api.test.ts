// The arcade games' leaderboard API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { isArcadeGame, plausible } from '../shared/arcade';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import worker from '../worker/index';
import { testDb } from './d1';

const NOW = new Date('2026-12-14T18:00:00Z');
const DAY = '2026-12-14';
const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat] = [person('ann'), person('ben'), person('cat')];

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  let tick = 0;
  const api = async (user: WebeckeUser | null, path: string, body?: unknown, now?: Date) => {
    const at = now ?? new Date(NOW.getTime() + 1000 * tick++);
    const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    const res = await routeApi(new Request(`https://games.webecke.dev${path}`, init), env, user, at);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  /** A run of Dungeon Dash, or of the game in `run`, sent to that game's address. */
  const send = (user: WebeckeUser, run: Record<string, unknown>, now?: Date) =>
    api(user, `/api/${isArcadeGame(run.game) ? run.game : 'dash'}/scores`, { game: 'dash', day: DAY, score: 500, reached: 4, seconds: 120, ...run }, now);
  return { api, send, raw };
}

describe('who can use it', () => {
  it('turns away anyone not signed in, without touching the database', async () => {
    const { api, raw } = setup();
    expect((await api(null, '/api/dash/scores', { day: DAY, score: 1, reached: 1, seconds: 1 })).status).toBe(401);
    expect((await api(null, `/api/dash/boards/daily:${DAY}`)).status).toBe(401);
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
  });

  it('is reached through the Worker, which signs nobody in by itself', async () => {
    const { db } = testDb();
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const env = { DB: db, ASSETS: { fetch: async () => new Response('page') }, WEBECKE_DEV_USER: 'anonymous' } as unknown as Env;
    const res = await worker.fetch!(new Request('http://localhost:8787/api/parry/boards/best') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(res.status).toBe(401);
  });

  it('records the signed-in person, whatever the body says', async () => {
    const { send, raw } = setup();
    await send(ann, { userId: ben.id });
    expect(raw.prepare('select user_id, game, day, score, reached, seconds from arcade_scores').all()).toEqual([{ user_id: ann.id, game: 'dash', day: DAY, score: 500, reached: 4, seconds: 120 }]);
  });
});

describe('runs', () => {
  it('keeps each person’s best run of the day', async () => {
    const { send, raw } = setup();
    expect((await send(ann, { score: 300 })).body).toEqual({ counted: true, rank: 1 });
    expect((await send(ann, { score: 200 })).body).toEqual({ counted: false, reason: 'lower', rank: 1 });
    expect((await send(ann, { score: 300 })).body).toMatchObject({ counted: false, reason: 'lower' });
    expect((await send(ann, { score: 900, reached: 7 })).body).toEqual({ counted: true, rank: 1 });
    expect(raw.prepare('select score, reached from arcade_scores').all()).toEqual([{ score: 900, reached: 7 }]);
  });

  it('keeps each game and day apart', async () => {
    const { send, raw } = setup();
    await send(ann, { score: 100 });
    await send(ann, { game: 'parry', score: 100, reached: 10, seconds: 30 });
    await send(ann, { game: 'slinger', score: 100, reached: 2, seconds: 30 });
    await send(ann, { game: 'tiles', score: 100, reached: 60, seconds: 30 });
    await send(ann, { day: '2026-12-13', score: 50 });
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 5 });
  });

  it('takes a day only from the day before to the day after', async () => {
    const { send, raw } = setup();
    expect((await send(ann, { day: '2026-12-15' })).body).toMatchObject({ counted: true });
    expect((await send(ann, { day: '2026-12-11' })).body).toEqual({ counted: false, reason: 'closed' });
    expect(raw.prepare('select day from arcade_scores').all()).toEqual([{ day: '2026-12-15' }]);
  });

  it('turns away runs that don’t make sense', async () => {
    const { send, raw } = setup();
    for (const run of [
      { game: 'tetris' },
      { day: '2026-02-30' },
      { score: -1 },
      { score: 1.5 },
      { score: '500' },
      { reached: 0 },
      { seconds: 0 },
      { seconds: 2 * 24 * 60 * 60 },
      { score: 99_999_999 },
      { game: 'parry', reached: 500, seconds: 10 },
      { game: 'slinger', reached: 40, seconds: 30 },
      { playedAt: 'yesterday' },
    ]) {
      expect((await send(ann, run)).status, JSON.stringify(run)).toBe(400);
    }
    expect(raw.prepare('select count(*) as n from arcade_scores').get()).toEqual({ n: 0 });
  });

  it('uses the phone’s time for when it was played, within reason', async () => {
    const { send, raw } = setup();
    await send(ann, { playedAt: NOW.getTime() - 60_000 }, NOW);
    await send(ben, { playedAt: NOW.getTime() + 24 * 3600_000 }, NOW);
    expect(raw.prepare('select user_id, played_at from arcade_scores order by user_id').all()).toEqual([
      { user_id: ann.id, played_at: new Date(NOW.getTime() - 60_000).toISOString() },
      { user_id: ben.id, played_at: NOW.toISOString() },
    ]);
  });
});

describe('boards', () => {
  it('ranks the day by score, then furthest, then first in, and shows you below the top', async () => {
    const { api, send } = setup();
    await send(ann, { score: 400, reached: 3 });
    await send(ben, { score: 400, reached: 5 });
    await send(cat, { score: 900 });
    await send(ann, { game: 'parry', score: 9999, reached: 40, seconds: 60 });
    const { body } = await api(ann, `/api/dash/boards/daily:${DAY}`);
    expect(body.entries.map((e: any) => [e.userId, e.rank, e.score, e.reached])).toEqual([
      [cat.id, 1, 900, 4],
      [ben.id, 2, 400, 5],
      [ann.id, 3, 400, 3],
    ]);
    expect(body.me).toMatchObject({ userId: ann.id, rank: 3 });
  });

  it('takes each person’s best day for all time', async () => {
    const { api, send } = setup();
    await send(ann, { day: '2026-12-13', score: 700 });
    await send(ann, { score: 100 });
    await send(ben, { score: 600 });
    const { body } = await api(ben, '/api/dash/boards/best');
    expect(body.entries.map((e: any) => [e.userId, e.rank, e.score])).toEqual([
      [ann.id, 1, 700],
      [ben.id, 2, 600],
    ]);
    expect(body.me).toMatchObject({ userId: ben.id, rank: 2 });
  });

  it('shows nobody yet, and no such board', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/slinger/boards/best')).body).toEqual({ board: 'best', entries: [], me: null });
    expect((await api(ann, '/api/chess/boards/best')).status).toBe(404);
    expect((await api(ann, '/api/dash/boards/daily:2026-13-01')).status).toBe(404);
  });
});

describe('addresses', () => {
  it('gives each game its own, and takes the game in the body only if it matches', async () => {
    const { send, api, raw } = setup();
    expect((await api(ann, '/api/tiles/scores', { day: DAY, score: 50, reached: 50, seconds: 60 })).body).toEqual({ counted: true, rank: 1 });
    expect((await api(ann, '/api/parry/scores', { game: 'dash', day: DAY, score: 50, reached: 5, seconds: 60 })).status).toBe(400);
    await send(ben, {});
    expect(raw.prepare('select user_id, game from arcade_scores order by game').all()).toEqual([
      { user_id: ben.id, game: 'dash' },
      { user_id: ann.id, game: 'tiles' },
    ]);
    expect((await api(ann, '/api/tiles/boards/best')).body.entries).toHaveLength(1);
    expect((await api(ann, '/api/tiles/boards/best/more')).status).toBe(404);
    expect((await api(ann, '/api/tiles/nothing')).status).toBe(404);
  });

  it('still answers the old /api/arcade/ ones, for pages loaded before they moved', async () => {
    const { api, raw } = setup();
    expect((await api(null, '/api/arcade/scores', { game: 'dash', day: DAY, score: 1, reached: 1, seconds: 1 })).status).toBe(401);
    expect((await api(ann, '/api/arcade/scores', { game: 'slinger', day: DAY, score: 300, reached: 3, seconds: 90 })).body).toEqual({ counted: true, rank: 1 });
    expect(raw.prepare('select user_id, game, score from arcade_scores').all()).toEqual([{ user_id: ann.id, game: 'slinger', score: 300 }]);
    const { body } = await api(ann, '/api/arcade/boards/slinger/best');
    expect(body).toMatchObject({ board: 'best', me: { userId: ann.id, rank: 1, score: 300 } });
    expect((await api(ann, '/api/arcade/scores', { game: 'tetris', day: DAY, score: 1, reached: 1, seconds: 1 })).status).toBe(400);
    expect((await api(ann, '/api/arcade/boards/chess/best')).status).toBe(404);
  });

  it('turns away a body that isn’t JSON on the old address', async () => {
    const env = { DB: testDb().db } as unknown as Env;
    const res = await routeApi(new Request('https://games.webecke.dev/api/arcade/scores', { method: 'POST', body: '{nope' }), env, ann, NOW);
    expect(res.status).toBe(400);
  });
});

describe('plausible', () => {
  it('lets real runs through', () => {
    expect(plausible('dash', 0, 1, 5)).toBe(true);
    expect(plausible('dash', 4200, 12, 900)).toBe(true);
    expect(plausible('parry', 0, 0, 3)).toBe(true);
    expect(plausible('parry', 18_000, 150, 120)).toBe(true);
    expect(plausible('slinger', 6000, 6, 150)).toBe(true);
    expect(plausible('tiles', 0, 0, 2)).toBe(true);
    expect(plausible('tiles', 2400, 300, 60)).toBe(true);
    expect(plausible('tiles', 5000, 300, 60)).toBe(false);
    expect(plausible('tiles', 300, 300, 5)).toBe(false);
  });
});
