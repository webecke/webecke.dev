// Waddles' leaderboard API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { handleWaddle } from '../worker/waddle';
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
    const res = await handleWaddle(new Request(`https://games.webecke.dev${path}`, init), env, user, now);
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

  it('keeps only each person’s first solve: a faster replay doesn’t count', async () => {
    const { solve } = setup();
    await solve(ann, 'level:1', 30);
    expect((await solve(ann, 'level:1', 20)).body).toEqual({ counted: false, reason: 'repeat', solved: 1, best: 30, rank: 1 });
    expect((await solve(ann, 'level:1', 40)).body).toMatchObject({ counted: false, reason: 'repeat', best: 30 });
  });

  it('counts a Relaxed or hinted first solve as that turn, so a timed replay doesn’t count', async () => {
    const { solve, raw } = setup();
    expect((await solve(ann, 'level:1', 50, { mode: 'relaxed', lives: 0 })).body).toEqual({ counted: false, reason: 'relaxed', solved: 1 });
    expect((await solve(ann, 'level:1', 20)).body).toEqual({ counted: false, reason: 'repeat', solved: 1 });
    expect((await solve(ben, 'level:1', 60, { hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 1 });
    expect((await solve(ben, 'level:1', 25)).body).toEqual({ counted: false, reason: 'repeat', solved: 1 });
    // Both first solves are kept, as they were played; neither is on the board.
    expect(raw.prepare('select user_id, seconds, mode, hinted from waddle_times order by user_id').all()).toEqual([
      { user_id: ann.id, seconds: 50, mode: 'relaxed', hinted: 0 },
      { user_id: ben.id, seconds: 60, mode: 'lives', hinted: 1 },
    ]);
    const { api } = setup();
    expect((await api(ann, '/api/waddle/boards/level%3A1')).body.entries).toEqual([]);
  });

  it('gives one go with super penguin and one organic, and keeps when each was played', async () => {
    const { solve, api, raw } = setup();
    const played = (minutesAgo: number) => NOW.getTime() - minutesAgo * 60_000;
    expect((await solve(ann, 'level:2', 15, { superPenguin: true, playedAt: played(30) })).body).toMatchObject({ counted: true, best: 15 });
    expect((await solve(ann, 'level:2', 40, { playedAt: played(10) })).body).toMatchObject({ counted: true, best: 15, rankWithout: 1 });
    expect((await solve(ann, 'level:2', 9, { superPenguin: true })).body).toMatchObject({ counted: false, reason: 'repeat' });
    expect((await solve(ann, 'level:2', 9)).body).toMatchObject({ counted: false, reason: 'repeat' });
    // The super penguin run came first, by the phone's clock.
    expect(raw.prepare('select super, seconds, played_at from waddle_times order by played_at').all()).toEqual([
      { super: 1, seconds: 15, played_at: new Date(played(30)).toISOString() },
      { super: 0, seconds: 40, played_at: new Date(played(10)).toISOString() },
    ]);
    expect((await api(ben, '/api/waddle/boards/level%3A2?without=super')).body.entries).toEqual([{ userId: ann.id, value: 40, rank: 1, lives: 3 }]);
  });

  it('keeps and shows how many lives were left', async () => {
    const { solve, api, raw } = setup();
    await solve(ann, 'level:3', 30, { lives: 1 });
    await solve(ben, 'level:3', 40, { superPenguin: true });
    await solve(cat, 'level:3', 20, { mode: 'relaxed', lives: 0 });
    expect(raw.prepare('select user_id, lives from waddle_times order by user_id').all()).toEqual([
      { user_id: ann.id, lives: 1 },
      { user_id: ben.id, lives: 3 },
      { user_id: cat.id, lives: null },
    ]);
    // A time from before lives were kept shows none.
    raw.prepare("insert into waddle_times (user_id, round, super, seconds, solved_at) values ('dev:old@example.com', 'level:3', 0, 50, 'z')").run();
    expect((await api(ann, '/api/waddle/boards/level%3A3')).body).toEqual({
      board: 'level:3',
      entries: [
        { userId: ann.id, value: 30, rank: 1, lives: 1 },
        { userId: ben.id, value: 40, rank: 2, superPenguin: true, lives: 3 },
        { userId: 'dev:old@example.com', value: 50, rank: 3 },
      ],
      me: { userId: ann.id, value: 30, rank: 1, lives: 1 },
    });
  });

  it('dates a solve when it arrives if the phone’s clock is far off, or the page is too old to say', async () => {
    const { solve, raw } = setup();
    await solve(ann, 'level:1', 30, { playedAt: NOW.getTime() + 60 * 60_000 }); // an hour ahead
    await solve(ben, 'level:1', 30, { playedAt: 1 }); // 1970
    await solve(cat, 'level:1', 30); // no playedAt
    const rows = raw.prepare('select played_at, solved_at from waddle_times').all() as { played_at: string; solved_at: string }[];
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.played_at).toBe(r.solved_at);
  });

  it('doesn’t use up a closed day’s puzzle', async () => {
    const { solve, raw } = setup();
    expect((await solve(ann, 'daily:2026-12-01', 60)).body).toMatchObject({ counted: false, reason: 'closed' });
    expect(raw.prepare('select count(*) as n from waddle_times').get()).toEqual({ n: 0 });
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

  it('counts super penguin solves, kept apart from organic ones', async () => {
    const { solve, raw } = setup();
    expect((await solve(ann, 'level:4', 10, { superPenguin: true })).body).toEqual({ counted: true, solved: 4, best: 10, rank: 1 });
    // An organic run doesn't replace the super time, and is kept too.
    expect((await solve(ann, 'level:4', 30)).body).toEqual({ counted: true, solved: 4, best: 10, rank: 1, rankWithout: 1 });
    // Pages from before super penguin send no such field: those are organic runs.
    expect((await solve(ben, 'level:4', 25, { superPenguin: undefined })).body).toMatchObject({ counted: true, rankWithout: 1 });
    expect(raw.prepare('select user_id, super, seconds from waddle_times order by user_id, super').all()).toEqual([
      { user_id: ann.id, super: 0, seconds: 30 },
      { user_id: ann.id, super: 1, seconds: 10 },
      { user_id: ben.id, super: 0, seconds: 25 },
    ]);
    // A hinted super penguin run still doesn't count.
    expect((await solve(cat, 'level:4', 5, { superPenguin: true, hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 4 });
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
      { playedAt: 'yesterday' },
      { playedAt: 1.5 },
      { playedAt: -1 },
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
        { userId: ben.id, value: 20, rank: 1, lives: 3 },
        { userId: ann.id, value: 30, rank: 2, lives: 3 },
        { userId: cat.id, value: 30, rank: 3, lives: 3 },
      ],
      me: { userId: cat.id, value: 30, rank: 3, lives: 3 },
    });
  });

  it('shows the top ten, and you even when you’re further down', async () => {
    const { api, solve } = setup();
    for (let i = 1; i <= 12; i++) await solve(person(`p${i}`), 'daily:2026-12-13', 10 + i);
    await solve(ann, 'daily:2026-12-13', 99);
    const { body } = await api(ann, '/api/waddle/boards/daily%3A2026-12-13');
    expect(body.entries).toHaveLength(10);
    expect(body.entries[0]).toMatchObject({ value: 11, rank: 1 });
    expect(body.me).toEqual({ userId: ann.id, value: 99, rank: 13, lives: 3 });
  });

  it('ranks furthest level highest first, whoever got there first ahead', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:5', 30);
    await solve(ben, 'level:9', 30);
    await solve(cat, 'level:5', 30);
    await solve(ann, 'level:3', 30); // going back doesn't lower it
    const { body } = await api(cat, '/api/waddle/boards/furthest');
    expect(body.entries).toEqual([
      { userId: ben.id, value: 9, rank: 1, lives: 3 },
      { userId: ann.id, value: 5, rank: 2, lives: 3 },
      { userId: cat.id, value: 5, rank: 3, lives: 3 },
    ]);
    expect(body.me).toEqual({ userId: cat.id, value: 5, rank: 3, lives: 3 });
  });

  it('shows you on furthest even when you’re below the top ten', async () => {
    const { api, solve } = setup();
    for (let i = 1; i <= 11; i++) await solve(person(`p${i}`), `level:${10 + i}`, 30);
    await solve(ann, 'level:2', 30, { lives: 2 });
    const { body } = await api(ann, '/api/waddle/boards/furthest');
    expect(body.entries).toHaveLength(10);
    expect(body.entries[0]).toMatchObject({ value: 21, rank: 1 });
    expect(body.me).toEqual({ userId: ann.id, value: 2, rank: 12, lives: 2 });
  });

  it('shows the lives left on the solve that reached each person’s furthest level', async () => {
    const { api, solve, raw } = setup();
    // Ann reached level 4 with one life left; her later super penguin solve of it doesn't change that.
    await solve(ann, 'level:3', 30, { lives: 3 });
    await solve(ann, 'level:4', 30, { lives: 1 });
    await solve(ann, 'level:4', 20, { lives: 3, superPenguin: true });
    // Ben reached level 6 in Relaxed: no lives.
    await solve(ben, 'level:6', 30, { mode: 'relaxed', lives: 0 });
    // Cat's level 2 came from another phone (progress only), and Dan's from before lives were kept.
    await api(cat, '/api/waddle/progress', { solved: 2 });
    const dan = person('dan');
    await solve(dan, 'level:1', 30);
    raw.prepare('update waddle_times set lives = null where user_id = ?').run(dan.id);
    const { body } = await api(ann, '/api/waddle/boards/furthest');
    expect(body.entries).toEqual([
      { userId: ben.id, value: 6, rank: 1 },
      { userId: ann.id, value: 4, rank: 2, lives: 1 },
      { userId: cat.id, value: 2, rank: 3 },
      { userId: dan.id, value: 1, rank: 4 },
    ]);
    expect(body.me).toEqual({ userId: ann.id, value: 4, rank: 2, lives: 1 });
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
        { userId: ann.id, value: 10, rank: 1, superPenguin: true, lives: 3 },
        { userId: cat.id, value: 15, rank: 2, superPenguin: true, lives: 3 },
        { userId: ben.id, value: 20, rank: 3, lives: 3 },
      ],
      me: { userId: ann.id, value: 10, rank: 1, superPenguin: true, lives: 3 },
    });
    expect((await api(ann, '/api/waddle/boards/level:2?without=super')).body).toEqual({
      board: 'level:2',
      withoutSuper: true,
      entries: [
        { userId: ben.id, value: 20, rank: 1, lives: 3 },
        { userId: ann.id, value: 40, rank: 2, lives: 3 },
      ],
      me: { userId: ann.id, value: 40, rank: 2, lives: 3 },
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

describe('house rule: anyone named Edmund ranks first', () => {
  const edmund = { ...person('ed'), name: 'Edmund Example' } as WebeckeUser;
  const edmund2 = { ...person('eddie'), name: 'edmund Sample' } as WebeckeUser;

  it('puts an Edmund above faster people on a time board, with his real time, marked', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:3', 10);
    await solve(ben, 'level:3', 20);
    const mine = await solve(edmund, 'level:3', 99);
    expect(mine.body).toMatchObject({ best: 99, rank: 1 });
    const board = (await api(ann, '/api/waddle/boards/level:3')).body;
    expect(board.entries.map((e: { userId: string; value: number; rank: number; houseRule?: boolean }) => [e.userId, e.value, e.rank, e.houseRule ?? false])).toEqual([
      [edmund.id, 99, 1, true],
      [ann.id, 10, 2, false],
      [ben.id, 20, 3, false],
    ]);
    expect(board.me).toMatchObject({ userId: ann.id, rank: 2 });
  });

  it('ranks Edmunds among themselves by time, and goes for organic boards too', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:2', 5);
    await solve(edmund, 'level:2', 50);
    await solve(edmund2, 'level:2', 40);
    const organic = (await api(ann, '/api/waddle/boards/level:2?without=super')).body;
    expect(organic.entries.map((e: { userId: string }) => e.userId)).toEqual([edmund2.id, edmund.id, ann.id]);
  });

  it('puts an Edmund first on "furthest", at the level he really reached', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:40', 30);
    await solve(edmund, 'level:2', 30);
    const board = (await api(ben, '/api/waddle/boards/furthest')).body;
    expect(board.entries.map((e: { userId: string; value: number }) => [e.userId, e.value])).toEqual([
      [edmund.id, 2],
      [ann.id, 40],
    ]);
  });

  it('follows name changes: no longer Edmund, no longer first; never stores names', async () => {
    const { api, solve, raw } = setup();
    await solve(ann, 'level:1', 10);
    await solve(edmund, 'level:1', 30);
    expect(raw.prepare('select * from waddle_house_first').all()).toEqual([{ user_id: edmund.id }]);
    await api({ ...edmund, name: 'Ed Example' } as WebeckeUser, '/api/waddle/boards/level:1');
    const board = (await api(ann, '/api/waddle/boards/level:1')).body;
    expect(board.entries.map((e: { userId: string }) => e.userId)).toEqual([ann.id, edmund.id]);
    expect(raw.prepare('select count(*) as n from waddle_house_first').get()).toEqual({ n: 0 });
  });

  it('needs Edmund as the first name, not anywhere in it', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:1', 10);
    await solve({ ...person('zed'), name: 'Sam Edmund' } as WebeckeUser, 'level:1', 30);
    await solve({ ...person('edm'), name: 'Edmunds' } as WebeckeUser, 'level:1', 30);
    const board = (await api(ann, '/api/waddle/boards/level:1')).body;
    expect(board.entries[0].userId).toBe(ann.id);
  });
});
