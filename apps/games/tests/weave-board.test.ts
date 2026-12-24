// Spellweave's leaderboards: the stats a save gives, how each board ranks, and the API
// against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { BOARD_SIZE } from '../shared/boards';
import { rankWeave, weaveStats, type WeaveStats } from '../shared/weave-board';
import type { Progress } from '../shared/weave-save';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { handleWeave } from '../worker/weave';
import { testDb } from './d1';

const person = (name: string): WebeckeUser => ({ id: 'dev:' + name + '@example.com', name, email: name + '@example.com', picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat, dot] = [person('ann'), person('ben'), person('cat'), person('dot')];

const stats = (s: Partial<WeaveStats>): WeaveStats => ({ level: 2, won: 1, stars: 1, perfect: 0, score: 100, ...s });

describe('Spellweave leaderboard: stats from a save', () => {
  it('counts the level you are on, levels won, stars, 3-star levels and total score', () => {
    const p: Progress = { stars: [3, 2, 0, 1], best: [5000, 4000, 0, 2500] };
    expect(weaveStats(p)).toEqual({ level: 3, won: 3, stars: 6, perfect: 1, score: 11_500 });
  });

  it('starts on level 1 with nothing won', () => {
    expect(weaveStats({ stars: [], best: [] })).toEqual({ level: 1, won: 0, stars: 0, perfect: 0, score: 0 });
  });
});

describe('Spellweave leaderboard: ranking', () => {
  const rows = [
    { userId: 'a', stats: stats({ level: 5, stars: 9, score: 1000 }) },
    { userId: 'b', stats: stats({ level: 5, stars: 12, score: 900 }) },
    { userId: 'c', stats: stats({ level: 3, stars: 9, score: 5000 }) },
    { userId: 'd', stats: stats({ level: 1, won: 0, stars: 0, score: 0 }) },
  ];

  it('ranks each board by its own number first, then the others', () => {
    expect(rankWeave(rows, 'level', 'a').entries.map((e) => e.userId)).toEqual(['b', 'a', 'c']);
    expect(rankWeave(rows, 'stars', 'a').entries.map((e) => e.userId)).toEqual(['b', 'a', 'c']);
    expect(rankWeave(rows, 'score', 'a').entries.map((e) => e.userId)).toEqual(['c', 'a', 'b']);
  });

  it('leaves out anyone who has not won a level, and says where you are', () => {
    const board = rankWeave(rows, 'score', 'b');
    expect(board.players).toBe(3);
    expect(board.me).toMatchObject({ userId: 'b', rank: 3 });
    expect(rankWeave(rows, 'level', 'd').me).toBeNull();
  });

  it('sends the top of the board, and you even when you are further down', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ userId: `u${String(i).padStart(2, '0')}`, stats: stats({ level: 20 - i }) }));
    const board = rankWeave(many, 'level', 'u14');
    expect(board.entries).toHaveLength(BOARD_SIZE);
    expect(board.me).toMatchObject({ userId: 'u14', rank: 15 });
  });

  it('breaks a full tie the same way every time', () => {
    const tied = [
      { userId: 'z', stats: stats({}) },
      { userId: 'y', stats: stats({}) },
    ];
    expect(rankWeave(tied, 'level', 'z').entries.map((e) => e.userId)).toEqual(['y', 'z']);
  });
});

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  const save = (user: WebeckeUser, data: unknown, id = 'weave') =>
    raw.prepare('insert into game_saves (user_id, save_id, data, rev, saved_at) values (?, ?, ?, 1, ?)').run(user.id, id, typeof data === 'string' ? data : JSON.stringify(data), '2026-12-24T12:00:00Z');
  const get = async (user: WebeckeUser | null, path: string, method = 'GET') => {
    const res = await handleWeave(new Request('https://games.webecke.dev' + path, { method }), env, user);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  return { save, get };
}

describe('Spellweave leaderboard: the API', () => {
  it('turns away anyone not signed in', async () => {
    const { save, get } = setup();
    save(ann, { stars: [3], best: [100] });
    expect((await get(null, '/api/weave/leaders/level')).status).toBe(401);
  });

  it('is reached through the Worker, which signs nobody in by itself', async () => {
    const { db } = testDb();
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const env = { DB: db, ASSETS: { fetch: async () => new Response('page') }, WEBECKE_DEV_USER: 'anonymous' } as unknown as Env;
    const res = await worker.fetch!(new Request('http://localhost:8787/api/weave/leaders/level') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(res.status).toBe(401);
  });

  it('ranks everyone’s Spellweave saves, with account ids and no names or emails', async () => {
    const { save, get } = setup();
    save(ann, { stars: [3, 3, 2], best: [9000, 8000, 7000] });
    save(ben, { stars: [1, 1, 1, 1], best: [100, 100, 100, 100] });
    save(cat, { stars: [], best: [] }); // Nothing won: not on the board.
    save(dot, { stars: [3], best: [1] }, 'maki'); // Another game's save.
    const { status, body } = await get(ann, '/api/weave/leaders/level');
    expect(status).toBe(200);
    expect(body.entries).toEqual([
      { userId: ben.id, rank: 1, level: 5, won: 4, stars: 4, perfect: 0, score: 400 },
      { userId: ann.id, rank: 2, level: 4, won: 3, stars: 8, perfect: 2, score: 24_000 },
    ]);
    expect(body.me).toMatchObject({ userId: ann.id, rank: 2 });
    expect(body.players).toBe(2);
    expect(JSON.stringify(body)).not.toMatch(/"name"|"email"|"picture"/);
    expect((await get(ann, '/api/weave/leaders/stars')).body.entries[0].userId).toBe(ann.id);
    expect((await get(ann, '/api/weave/leaders/score')).body.entries[0].userId).toBe(ann.id);
  });

  it('reads a broken or odd save as nothing won', async () => {
    const { save, get } = setup();
    save(ann, 'not json');
    save(ben, { stars: [9, -1, 'x'], best: [1e30] });
    const { body } = await get(ann, '/api/weave/leaders/level');
    expect(body.entries.map((e: { userId: string }) => e.userId)).toEqual([ben.id]);
    expect(body.entries[0].stars).toBe(3); // Clipped to three.
  });

  it('answers only the boards it has', async () => {
    const { get } = setup();
    expect((await get(ann, '/api/weave/leaders/fastest')).status).toBe(404);
    expect((await get(ann, '/api/weave/leaders/level', 'POST')).status).toBe(404);
  });

  it('leaves the old arcade board where it was', async () => {
    const { get } = setup();
    const { status, body } = await get(ann, '/api/weave/boards/best');
    expect(status).toBe(200);
    expect(body).toMatchObject({ board: 'best', entries: [] });
  });
});
