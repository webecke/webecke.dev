// Waddles' leaderboard API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { handleApi } from '../worker/api';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const NOW = new Date('2026-12-13T18:00:00Z');
const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat] = [person('ann'), person('ben'), person('cat')];

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  let tick = 0;
  /** Each call a second later than the last, so ties have an order. */
  const api = async (user: WebeckeUser | null, path: string, body?: unknown) => {
    const now = new Date(NOW.getTime() + 1000 * tick++);
    const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    const res = await handleApi(new Request(`https://games.webecke.dev${path}`, init), env, user, now);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const solve = (user: WebeckeUser, round: string, seconds: number, extra: Record<string, unknown> = {}) =>
    api(user, '/api/waddle/solves', { round, seconds, mode: 'lives', lives: 3, hinted: false, ...extra });
  return { api, solve, raw };
}

describe('who can use it', () => {
  it('turns away anyone not signed in, without touching the database', async () => {
    const { api, raw } = setup();
    for (const [path, body] of [['/api/waddle/solves', { round: 'level:1', seconds: 5, mode: 'lives', lives: 3, hinted: false }], ['/api/waddle/progress', { solved: 3 }], ['/api/waddle/boards/furthest', undefined]] as const) {
      expect((await api(null, path, body)).status, path).toBe(401);
    }
    expect(raw.prepare('select count(*) as n from waddle_progress').get()).toEqual({ n: 0 });
    expect(raw.prepare('select count(*) as n from waddle_times').get()).toEqual({ n: 0 });
  });

  it('is reached through the Worker, which signs nobody in by itself', async () => {
    const { db } = testDb();
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const env = { DB: db, ASSETS: { fetch: async () => new Response('page') }, WEBECKE_DEV_USER: 'anonymous' } as unknown as Env;
    const res = await worker.fetch!(new Request('http://localhost:8787/api/waddle/boards/furthest') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(res.status).toBe(401);
  });

  it('records the signed-in person, whatever the body says', async () => {
    const { api, raw } = setup();
    await api(ann, '/api/waddle/solves', { round: 'level:1', seconds: 9, mode: 'lives', lives: 3, hinted: false, userId: ben.id });
    expect(raw.prepare('select user_id from waddle_times').all()).toEqual([{ user_id: ann.id }]);
  });
});

describe('solves', () => {
  it('puts a 3-lives level solve on its board and counts the level as reached', async () => {
    const { solve } = setup();
    const { status, body } = await solve(ann, 'level:4', 42);
    expect(status).toBe(200);
    expect(body).toEqual({ counted: true, solved: 4, best: 42, rank: 1, rankWithout: 1 });
  });

  it('keeps each person’s fastest time', async () => {
    const { solve } = setup();
    await solve(ann, 'level:1', 30);
    expect((await solve(ann, 'level:1', 40)).body).toMatchObject({ best: 30 });
    expect((await solve(ann, 'level:1', 20)).body).toMatchObject({ best: 20 });
  });

  it('leaves relaxed and hinted solves off the time board, but still counts the level', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'level:2', 10, { mode: 'relaxed', lives: 0 })).body).toEqual({ counted: false, reason: 'relaxed', solved: 2 });
    expect((await solve(ann, 'level:3', 10, { hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 3 });
    // A faster hinted run doesn't replace an honest time either.
    await solve(ben, 'level:1', 50);
    expect((await solve(ben, 'level:1', 5, { hinted: true })).body).toMatchObject({ counted: false, best: 50 });
  });

  it('counts a 3-lives round however many lives were lost', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'level:2', 40, { lives: 1 })).body).toMatchObject({ counted: true, rank: 1 });
    expect((await solve(ben, 'level:2', 30, { lives: 2 })).body).toMatchObject({ counted: true, rank: 1 });
    expect((await solve(cat, 'daily:2026-12-13', 50, { lives: 1 })).body).toMatchObject({ counted: true, rank: 1 });
  });

  it('counts super penguin solves, kept apart from runs without it', async () => {
    const { solve, raw } = setup();
    expect((await solve(ann, 'level:4', 10, { superPenguin: true })).body).toEqual({ counted: true, solved: 4, best: 10, rank: 1 });
    // A slower run without super penguin doesn't replace the super time, and is kept too.
    expect((await solve(ann, 'level:4', 30)).body).toEqual({ counted: true, solved: 4, best: 10, rank: 1, rankWithout: 1 });
    // Pages from before super penguin send no such field: those are runs without it.
    expect((await solve(ann, 'level:4', 25, { superPenguin: false })).body).toMatchObject({ best: 10, rankWithout: 1 });
    expect(raw.prepare('select super, seconds from waddle_times order by super').all()).toEqual([
      { super: 0, seconds: 25 },
      { super: 1, seconds: 10 },
    ]);
    // A hinted super penguin run still doesn't count.
    expect((await solve(ben, 'level:4', 5, { superPenguin: true, hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 4 });
  });

  it('takes daily times only around the day itself', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'daily:2026-12-13', 60)).body).toMatchObject({ counted: true, rank: 1 });
    expect((await solve(ann, 'daily:2026-12-14', 60)).body).toMatchObject({ counted: true }); // a phone already past midnight
    expect((await solve(ann, 'daily:2026-12-01', 60)).body).toEqual({ counted: false, reason: 'closed', solved: 0 });
  });

  it('refuses reports that don’t add up', async () => {
    const { api } = setup();
    const ok = { round: 'level:1', seconds: 9, mode: 'lives', lives: 2, hinted: false };
    for (const wrong of [
      { round: 'level:0' },
      { round: 'level:abc' },
      { round: 'daily:2026-02-30' },
      { round: 'other:1' },
      { seconds: 0 },
      { seconds: 1.5 },
      { seconds: 90_000 },
      { mode: 'easy' },
      { lives: 0 },
      { lives: 4 },
      { hinted: 'no' },
      { superPenguin: 'yes' },
      { superPenguin: null },
    ]) {
      expect((await api(ann, '/api/waddle/solves', { ...ok, ...wrong })).status, JSON.stringify(wrong)).toBe(400);
    }
    expect((await api(ann, '/api/waddle/solves', ok)).status).toBe(200);
  });
});

describe('progress', () => {
  it('only ever moves forward, and answers with the account’s level', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/waddle/progress', { solved: 0 })).body).toEqual({ solved: 0 });
    expect((await api(ann, '/api/waddle/progress', { solved: 7 })).body).toEqual({ solved: 7 });
    expect((await api(ann, '/api/waddle/progress', { solved: 3 })).body).toEqual({ solved: 7 });
    expect((await api(ann, '/api/waddle/progress', { solved: -1 })).status).toBe(400);
  });
});

describe('the old /api/floes/ addresses', () => {
  it('still answer, for a page loaded before the game was renamed', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/floes/progress', { solved: 4 })).body).toEqual({ solved: 4 });
    expect((await api(ann, '/api/waddle/progress', { solved: 0 })).body).toEqual({ solved: 4 });
    expect((await api(ann, '/api/floes/boards/furthest')).status).toBe(200);
    expect((await api(ann, '/api/elsewhere/progress', { solved: 4 })).status).toBe(404);
  });
});

describe('boards', () => {
  it('ranks times fastest first, the earlier of two equal times first', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:1', 30);
    await solve(ben, 'level:1', 20);
    await solve(cat, 'level:1', 30);
    const { body } = await api(cat, '/api/waddle/boards/level:1');
    expect(body).toEqual({
      board: 'level:1',
      entries: [
        { userId: ben.id, value: 20, rank: 1 },
        { userId: ann.id, value: 30, rank: 2 },
        { userId: cat.id, value: 30, rank: 3 },
      ],
      me: { userId: cat.id, value: 30, rank: 3 },
    });
  });

  it('shows the top ten, and you even when you’re further down', async () => {
    const { api, solve } = setup();
    for (let i = 1; i <= 12; i++) await solve(person(`p${i}`), 'daily:2026-12-13', 10 + i);
    await solve(ann, 'daily:2026-12-13', 99);
    const { body } = await api(ann, '/api/waddle/boards/daily%3A2026-12-13');
    expect(body.entries).toHaveLength(10);
    expect(body.entries[0]).toMatchObject({ value: 11, rank: 1 });
    expect(body.me).toEqual({ userId: ann.id, value: 99, rank: 13 });
  });

  it('ranks furthest level highest first, whoever got there first ahead', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:5', 30);
    await solve(ben, 'level:9', 30);
    await solve(cat, 'level:5', 30);
    await solve(ann, 'level:3', 30); // going back doesn't lower it
    const { body } = await api(cat, '/api/waddle/boards/furthest');
    expect(body.entries).toEqual([
      { userId: ben.id, value: 9, rank: 1 },
      { userId: ann.id, value: 5, rank: 2 },
      { userId: cat.id, value: 5, rank: 3 },
    ]);
    expect(body.me).toEqual({ userId: cat.id, value: 5, rank: 3 });
  });

  it('shows every run, or only runs without super penguin', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:2', 10, { superPenguin: true });
    await solve(ann, 'level:2', 40);
    await solve(ben, 'level:2', 20);
    await solve(cat, 'level:2', 15, { superPenguin: true });
    expect((await api(ann, '/api/waddle/boards/level:2')).body).toEqual({
      board: 'level:2',
      entries: [
        { userId: ann.id, value: 10, rank: 1, superPenguin: true },
        { userId: cat.id, value: 15, rank: 2, superPenguin: true },
        { userId: ben.id, value: 20, rank: 3 },
      ],
      me: { userId: ann.id, value: 10, rank: 1, superPenguin: true },
    });
    expect((await api(ann, '/api/waddle/boards/level:2?without=super')).body).toEqual({
      board: 'level:2',
      withoutSuper: true,
      entries: [
        { userId: ben.id, value: 20, rank: 1 },
        { userId: ann.id, value: 40, rank: 2 },
      ],
      me: { userId: ann.id, value: 40, rank: 2 },
    });
    // Only super penguin runs: not on the board without it.
    expect((await api(cat, '/api/waddle/boards/level:2?without=super')).body.me).toBeNull();
  });

  it('has nobody on it yet, and no "me" until you are', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/waddle/boards/level:3')).body).toEqual({ board: 'level:3', entries: [], me: null });
  });

  it('knows only real boards', async () => {
    const { api } = setup();
    expect((await api(ann, '/api/waddle/boards/level:0')).status).toBe(404);
    expect((await api(ann, '/api/waddle/boards/everything')).status).toBe(404);
    expect((await api(ann, '/api/notes')).status).toBe(404);
  });
});
