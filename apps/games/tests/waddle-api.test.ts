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
  /** A solve as a page sends it: played just as it arrives, unless `extra` says otherwise. */
  const solve = (user: WebeckeUser, round: string, seconds: number, extra: Record<string, unknown> = {}) =>
    api(user, '/api/waddle/solves', { round, seconds, mode: 'lives', lives: 3, hinted: false, playedAt: NOW.getTime() + 1000 * tick, ...extra });
  return { api, solve, raw };
}

describe('who can use it', () => {
  it('turns away anyone not signed in, without touching the database', async () => {
    const { api, raw } = setup();
    for (const [path, body] of [['/api/waddle/solves', { round: 'level:1', seconds: 5, mode: 'lives', lives: 3, hinted: false }], ['/api/waddle/progress', { solved: 3 }], ['/api/waddle/boards/furthest', undefined]] as const) {
      expect((await api(null, path, body)).status, path).toBe(401);
    }
    expect(raw.prepare('select count(*) as n from waddle_progress').get()).toEqual({ n: 0 });
    expect(raw.prepare('select count(*) as n from waddle_solves').get()).toEqual({ n: 0 });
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
    expect(raw.prepare('select user_id from waddle_solves').all()).toEqual([{ user_id: ann.id }]);
  });
});

describe('solves', () => {
  it('puts a 3-lives level solve on its board and counts the level as reached', async () => {
    const { solve } = setup();
    const { status, body } = await solve(ann, 'level:4', 42);
    expect(status).toBe(200);
    expect(body).toEqual({ counted: true, solved: 4, attempt: 1, best: 42, bestAttempt: 1, rank: 1, rankWithout: 1, firstRank: 1 });
  });

  it('keeps every solve as an attempt, and a faster one becomes your best', async () => {
    const { solve, raw } = setup();
    expect((await solve(ann, 'level:1', 30)).body).toEqual({ counted: true, solved: 1, attempt: 1, best: 30, bestAttempt: 1, rank: 1, rankWithout: 1, firstRank: 1 });
    expect((await solve(ann, 'level:1', 20)).body).toEqual({ counted: true, solved: 1, attempt: 2, best: 20, bestAttempt: 2, rank: 1, rankWithout: 1 });
    // A slower one is kept too, and your best stays.
    expect((await solve(ann, 'level:1', 40)).body).toEqual({ counted: true, solved: 1, attempt: 3, best: 20, bestAttempt: 2, rank: 1, rankWithout: 1 });
    expect(raw.prepare('select seconds from waddle_solves order by solved_at').all()).toEqual([{ seconds: 30 }, { seconds: 20 }, { seconds: 40 }]);
  });

  it('counts a Relaxed or hinted solve as an attempt, without a time', async () => {
    const { solve, api } = setup();
    expect((await solve(ann, 'level:1', 50, { mode: 'relaxed', lives: 0 })).body).toEqual({ counted: false, reason: 'relaxed', solved: 1, attempt: 1 });
    expect((await solve(ann, 'level:1', 20)).body).toEqual({ counted: true, solved: 1, attempt: 2, best: 20, bestAttempt: 2, rank: 1, rankWithout: 1 });
    expect((await solve(ben, 'level:1', 60, { hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 1, attempt: 1 });
    expect((await solve(ben, 'level:1', 25)).body).toMatchObject({ counted: true, attempt: 2, rank: 2 });
    // Neither got a time on their first try, so the first-try board is empty; the best-try board has both.
    expect((await api(ann, '/api/waddle/boards/level%3A1')).body.entries).toEqual([]);
    expect((await api(ann, '/api/waddle/boards/level%3A1?attempt=best')).body.entries).toEqual([
      { userId: ann.id, value: 20, rank: 1, lives: 3, attempt: 2 },
      { userId: ben.id, value: 25, rank: 2, lives: 3, attempt: 2 },
    ]);
  });

  it('numbers attempts with super penguin or without, in the order they were played', async () => {
    const { solve, api, raw } = setup();
    const played = (minutesAgo: number) => NOW.getTime() - minutesAgo * 60_000;
    // The organic solve arrives first, but the super penguin one was played first.
    expect((await solve(ann, 'level:2', 40, { playedAt: played(10) })).body).toMatchObject({ counted: true, attempt: 1 });
    expect((await solve(ann, 'level:2', 15, { superPenguin: true, playedAt: played(30) })).body).toMatchObject({ counted: true, attempt: 1, best: 15, bestAttempt: 1 });
    expect((await solve(ann, 'level:2', 9, { superPenguin: true })).body).toMatchObject({ counted: true, attempt: 3, best: 9, bestAttempt: 3 });
    expect(raw.prepare('select super, seconds, played_at from waddle_solves order by played_at').all()).toEqual([
      { super: 1, seconds: 15, played_at: new Date(played(30)).toISOString() },
      { super: 0, seconds: 40, played_at: new Date(played(10)).toISOString() },
      { super: 1, seconds: 9, played_at: expect.any(String) },
    ]);
    // Her first try used super penguin, so she isn't on the organic first-try board…
    expect((await api(ben, '/api/waddle/boards/level%3A2?without=super')).body.entries).toEqual([]);
    // …but her organic best is her 2nd try.
    expect((await api(ben, '/api/waddle/boards/level%3A2?without=super&attempt=best')).body.entries).toEqual([{ userId: ann.id, value: 40, rank: 1, lives: 3, attempt: 2 }]);
  });

  it('keeps a solve sent twice once', async () => {
    const { solve, raw } = setup();
    const playedAt = NOW.getTime() - 60_000;
    expect((await solve(ann, 'level:1', 30, { playedAt })).body).toMatchObject({ attempt: 1 });
    // Its answer was lost on the way back, so the phone sends it again.
    expect((await solve(ann, 'level:1', 30, { playedAt })).body).toMatchObject({ counted: true, attempt: 1, best: 30 });
    expect(raw.prepare('select count(*) as n from waddle_solves').get()).toEqual({ n: 1 });
    // Another solve with the same time is another attempt.
    expect((await solve(ann, 'level:1', 30)).body).toMatchObject({ attempt: 2 });
  });

  it('keeps and shows how many lives were left', async () => {
    const { solve, api, raw } = setup();
    await solve(ann, 'level:3', 30, { lives: 1 });
    await solve(ben, 'level:3', 40, { superPenguin: true });
    await solve(cat, 'level:3', 20, { mode: 'relaxed', lives: 0 });
    expect(raw.prepare('select user_id, lives from waddle_solves order by user_id').all()).toEqual([
      { user_id: ann.id, lives: 1 },
      { user_id: ben.id, lives: 3 },
      { user_id: cat.id, lives: null },
    ]);
    // A time from before lives were kept shows none.
    raw.prepare("insert into waddle_solves (user_id, round, solve_id, super, seconds, mode, solved_at) values ('dev:old@example.com', 'level:3', 'old:0', 0, 50, 'lives', 'z')").run();
    expect((await api(ann, '/api/waddle/boards/level%3A3')).body).toEqual({
      board: 'level:3',
      entries: [
        { userId: ann.id, value: 30, rank: 1, lives: 1, attempt: 1 },
        { userId: ben.id, value: 40, rank: 2, superPenguin: true, lives: 3, attempt: 1 },
        { userId: 'dev:old@example.com', value: 50, rank: 3, attempt: 1 },
      ],
      me: { userId: ann.id, value: 30, rank: 1, lives: 1, attempt: 1 },
    });
  });

  it('dates a solve when it arrives if the phone’s clock is far off, or the page is too old to say', async () => {
    const { solve, raw } = setup();
    await solve(ann, 'level:1', 30, { playedAt: NOW.getTime() + 60 * 60_000 }); // an hour ahead
    await solve(ben, 'level:1', 30, { playedAt: 1 }); // 1970
    await solve(cat, 'level:1', 30, { playedAt: undefined }); // no playedAt
    const rows = raw.prepare('select played_at, solved_at from waddle_solves').all() as { played_at: string; solved_at: string }[];
    expect(rows).toHaveLength(3);
    for (const r of rows) expect(r.played_at).toBe(r.solved_at);
  });

  it('doesn’t use up a closed day’s puzzle', async () => {
    const { solve, raw } = setup();
    expect((await solve(ann, 'daily:2026-12-01', 60)).body).toMatchObject({ counted: false, reason: 'closed' });
    expect(raw.prepare('select count(*) as n from waddle_solves').get()).toEqual({ n: 0 });
  });

  it('leaves relaxed and hinted solves off the time board, but still counts the level', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'level:2', 10, { mode: 'relaxed', lives: 0 })).body).toEqual({ counted: false, reason: 'relaxed', solved: 2, attempt: 1 });
    expect((await solve(ann, 'level:3', 10, { hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 3, attempt: 1 });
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
    expect((await solve(ann, 'level:4', 10, { superPenguin: true })).body).toEqual({ counted: true, solved: 4, attempt: 1, best: 10, bestAttempt: 1, rank: 1, firstRank: 1 });
    // An organic run doesn't replace the super time, and is kept too.
    expect((await solve(ann, 'level:4', 30)).body).toEqual({ counted: true, solved: 4, attempt: 2, best: 10, bestAttempt: 1, rank: 1, rankWithout: 1 });
    // Pages from before super penguin send no such field: those are organic runs.
    expect((await solve(ben, 'level:4', 25, { superPenguin: undefined })).body).toMatchObject({ counted: true, rankWithout: 1 });
    expect(raw.prepare('select user_id, super, seconds from waddle_solves order by user_id, super').all()).toEqual([
      { user_id: ann.id, super: 0, seconds: 30 },
      { user_id: ann.id, super: 1, seconds: 10 },
      { user_id: ben.id, super: 0, seconds: 25 },
    ]);
    // A hinted super penguin run still doesn't count.
    expect((await solve(cat, 'level:4', 5, { superPenguin: true, hinted: true })).body).toEqual({ counted: false, reason: 'hinted', solved: 4, attempt: 1 });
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

describe('solves played signed out, claimed by whoever signed in next', () => {
  it('are kept as tries when they come after every try you have', async () => {
    const { solve } = setup();
    await solve(ann, 'level:1', 30, { playedAt: NOW.getTime() - 60_000 });
    const { body } = await solve(ann, 'level:1', 20, { playedAt: NOW.getTime() + 60_000, claimed: true });
    expect(body).toMatchObject({ counted: true, attempt: 2, best: 20, bestAttempt: 2 });
  });

  it('are kept when you have no try of that round yet', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'level:2', 25, { claimed: true })).body).toMatchObject({ counted: true, attempt: 1, best: 25 });
  });

  it('never go in before a try you already have, so your first try stays first', async () => {
    const { solve, api, raw } = setup();
    await solve(ann, 'level:3', 40, { playedAt: NOW.getTime() });
    // A faster solve on this phone, played earlier by a guest, would become Ann's first try.
    const { body } = await solve(ann, 'level:3', 10, { playedAt: NOW.getTime() - 3_600_000, claimed: true });
    expect(body).toEqual({ counted: false, reason: 'earlier', solved: 3, best: 40, bestAttempt: 1, rank: 1 });
    expect(raw.prepare('select seconds from waddle_solves').all()).toEqual([{ seconds: 40 }]);
    expect((await api(ann, '/api/waddle/boards/level%3A3')).body.entries).toMatchObject([{ value: 40 }]);
  });

  it('still count the level toward furthest', async () => {
    const { solve } = setup();
    await solve(ann, 'level:5', 40, { playedAt: NOW.getTime() });
    await solve(ann, 'level:6', 40, { playedAt: NOW.getTime() });
    expect((await solve(ann, 'level:7', 10, { playedAt: NOW.getTime() - 3_600_000, claimed: true })).body).toMatchObject({ counted: true, solved: 7 });
    expect((await solve(ann, 'level:5', 10, { playedAt: NOW.getTime() - 3_600_000, claimed: true })).body).toMatchObject({ counted: false, solved: 7 });
  });

  it('only look at your own tries', async () => {
    const { solve } = setup();
    await solve(ben, 'level:1', 40, { playedAt: NOW.getTime() });
    expect((await solve(ann, 'level:1', 10, { playedAt: NOW.getTime() - 60_000, claimed: true })).body).toMatchObject({ counted: true, attempt: 1 });
  });

  it('takes an unclaimed solve as before, even when it was played earlier', async () => {
    const { solve } = setup();
    await solve(ann, 'level:1', 40, { playedAt: NOW.getTime() });
    expect((await solve(ann, 'level:1', 10, { playedAt: NOW.getTime() - 60_000 })).body).toMatchObject({ counted: true, attempt: 1 });
  });

  it('refuses a claimed flag that isn’t true', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'level:1', 10, { claimed: 'yes' })).status).toBe(400);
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
        { userId: ben.id, value: 20, rank: 1, lives: 3, attempt: 1 },
        { userId: ann.id, value: 30, rank: 2, lives: 3, attempt: 1 },
        { userId: cat.id, value: 30, rank: 3, lives: 3, attempt: 1 },
      ],
      me: { userId: cat.id, value: 30, rank: 3, lives: 3, attempt: 1 },
    });
  });

  it('shows the top ten, and you even when you’re further down', async () => {
    const { api, solve } = setup();
    for (let i = 1; i <= 12; i++) await solve(person(`p${i}`), 'daily:2026-12-13', 10 + i);
    await solve(ann, 'daily:2026-12-13', 99);
    const { body } = await api(ann, '/api/waddle/boards/daily%3A2026-12-13');
    expect(body.entries).toHaveLength(10);
    expect(body.entries[0]).toMatchObject({ value: 11, rank: 1 });
    expect(body.me).toEqual({ userId: ann.id, value: 99, rank: 13, lives: 3, attempt: 1 });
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
    // Ann reached level 4 with one life left; her later, better attempt doesn't change that.
    await solve(ann, 'level:3', 30, { lives: 3 });
    await solve(ann, 'level:4', 30, { lives: 1 });
    await solve(ann, 'level:4', 20, { lives: 3, superPenguin: true });
    // Ben reached level 6 in Relaxed: no lives.
    await solve(ben, 'level:6', 30, { mode: 'relaxed', lives: 0 });
    // Cat's level 2 came from another phone (progress only), and Dan's from before lives were kept.
    await api(cat, '/api/waddle/progress', { solved: 2 });
    const dan = person('dan');
    await solve(dan, 'level:1', 30);
    raw.prepare('update waddle_solves set lives = null where user_id = ?').run(dan.id);
    const { body } = await api(ann, '/api/waddle/boards/furthest');
    expect(body.entries).toEqual([
      { userId: ben.id, value: 6, rank: 1 },
      { userId: ann.id, value: 4, rank: 2, lives: 1 },
      { userId: cat.id, value: 2, rank: 3 },
      { userId: dan.id, value: 1, rank: 4 },
    ]);
    expect(body.me).toEqual({ userId: ann.id, value: 4, rank: 2, lives: 1 });
  });

  it('ranks each person’s first try, or on Best try their first and their best as two rows', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:2', 50, { lives: 2 });
    await solve(ann, 'level:2', 45, { mode: 'relaxed', lives: 0 });
    await solve(ann, 'level:2', 18, { lives: 1 });
    await solve(ann, 'level:2', 25);
    await solve(ben, 'level:2', 30);
    await solve(cat, 'level:2', 20, { hinted: true });
    await solve(cat, 'level:2', 22);
    expect((await api(ann, '/api/waddle/boards/level:2')).body).toEqual({
      board: 'level:2',
      entries: [
        { userId: ben.id, value: 30, rank: 1, lives: 3, attempt: 1 },
        { userId: ann.id, value: 50, rank: 2, lives: 2, attempt: 1 },
      ],
      me: { userId: ann.id, value: 50, rank: 2, lives: 2, attempt: 1 },
    });
    // Ann's best is her 3rd try (a Relaxed one counts as a try), so she's on it twice: that
    // and her first. Cat's first try was hinted, so only her best has a time to show; Ben's
    // first was his best.
    expect((await api(ann, '/api/waddle/boards/level:2?attempt=best')).body).toEqual({
      board: 'level:2',
      best: true,
      entries: [
        { userId: ann.id, value: 18, rank: 1, lives: 1, attempt: 3 },
        { userId: cat.id, value: 22, rank: 2, lives: 3, attempt: 2 },
        { userId: ben.id, value: 30, rank: 3, lives: 3, attempt: 1 },
        { userId: ann.id, value: 50, rank: 4, lives: 2, attempt: 1 },
      ],
      me: { userId: ann.id, value: 18, rank: 1, lives: 1, attempt: 3 },
    });
    // A slower try after the first changes nothing: still the first and the best.
    await solve(ann, 'level:2', 60);
    expect((await api(ann, '/api/waddle/boards/level:2?attempt=best')).body.entries.filter((e: { userId: string }) => e.userId === ann.id)).toHaveLength(2);
  });

  it('gives the earlier of two equal bests, so a later try that only ties the first adds no row', async () => {
    const { api, solve } = setup();
    await solve(ann, 'level:1', 20);
    await solve(ann, 'level:1', 20);
    const { body } = await api(ann, '/api/waddle/boards/level:1?attempt=best');
    expect(body.entries).toEqual([{ userId: ann.id, value: 20, rank: 1, lives: 3, attempt: 1 }]);
    expect(body.me).toEqual(body.entries[0]);
  });

  it('places you by your higher row, even when your other row is further up the list than the top', async () => {
    const { api, solve } = setup();
    for (let i = 1; i <= 11; i++) await solve(person(`p${i}`), 'level:1', 10 + i);
    await solve(ann, 'level:1', 90);
    await solve(ann, 'level:1', 5);
    const { body } = await api(ann, '/api/waddle/boards/level:1?attempt=best');
    expect(body.entries[0]).toEqual({ userId: ann.id, value: 5, rank: 1, lives: 3, attempt: 2 });
    expect(body.me).toEqual({ userId: ann.id, value: 5, rank: 1, lives: 3, attempt: 2 });
    // Her first try is 13th: off the top ten, and she's already on it.
    expect(body.entries).toHaveLength(10);
    // The win dialog's place is her best row too.
    expect((await solve(ann, 'level:1', 70)).body).toMatchObject({ attempt: 3, best: 5, bestAttempt: 2, rank: 1 });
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
        { userId: ann.id, value: 10, rank: 1, superPenguin: true, lives: 3, attempt: 1 },
        { userId: cat.id, value: 15, rank: 2, superPenguin: true, lives: 3, attempt: 1 },
        { userId: ben.id, value: 20, rank: 3, lives: 3, attempt: 1 },
      ],
      me: { userId: ann.id, value: 10, rank: 1, superPenguin: true, lives: 3, attempt: 1 },
    });
    // Ann's first try used super penguin, so only Ben is on the organic first-try board.
    expect((await api(ann, '/api/waddle/boards/level:2?without=super')).body).toEqual({
      board: 'level:2',
      withoutSuper: true,
      entries: [{ userId: ben.id, value: 20, rank: 1, lives: 3, attempt: 1 }],
      me: null,
    });
    // Her organic best is her 2nd try; her first had no organic time, so none shows beside it.
    expect((await api(ann, '/api/waddle/boards/level:2?without=super&attempt=best')).body).toEqual({
      board: 'level:2',
      withoutSuper: true,
      best: true,
      entries: [
        { userId: ben.id, value: 20, rank: 1, lives: 3, attempt: 1 },
        { userId: ann.id, value: 40, rank: 2, lives: 3, attempt: 2 },
      ],
      me: { userId: ann.id, value: 40, rank: 2, lives: 3, attempt: 2 },
    });
    // Only super penguin runs: not on the board without it.
    expect((await api(cat, '/api/waddle/boards/level:2?without=super&attempt=best')).body.me).toBeNull();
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

describe('Supers Penguin (taken out)', () => {
  it('refuses a solve from an old page that used it, writing nothing', async () => {
    const { api, solve, raw } = setup();
    expect((await solve(ann, 'level:5', 12, { supersPenguin: true })).status).toBe(400);
    expect((await solve(ann, 'level:5', 12, { supersPenguin: 'yes' })).status).toBe(400);
    expect(raw.prepare('select count(*) as n from waddle_solves').get()).toEqual({ n: 0 });
    expect(raw.prepare('select count(*) as n from waddle_progress').get()).toEqual({ n: 0 });
    expect((await api(ben, '/api/waddle/boards/level:5')).body.entries).toEqual([]);
  });

  it('still takes a solve that says it wasn’t used', async () => {
    const { solve } = setup();
    expect((await solve(ann, 'level:5', 12, { supersPenguin: false })).body).toMatchObject({ counted: true, best: 12, rank: 1 });
  });
});
