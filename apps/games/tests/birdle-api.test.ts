// Birdle's leader-bird API, against a real SQLite database with migrations/ applied.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { answerFor } from '../shared/birdle';
import { ANSWERS, GUESSES } from '../shared/birdle-words';
import { handleBirdle } from '../worker/birdle';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const NOW = new Date('2026-12-14T18:00:00Z');
const DAY = '2026-12-14';
const ANSWER = answerFor(DAY, ANSWERS);
/** Valid guesses that aren't the day's word. */
const WRONG = [...GUESSES].filter((w) => w !== ANSWER).slice(0, 6);
const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat, dan] = [person('ann'), person('ben'), person('cat'), person('dan')];
const won = (tries: number) => [...WRONG.slice(0, tries - 1), ANSWER];

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  let tick = 0;
  const api = async (user: WebeckeUser | null, path: string, body?: unknown, now?: Date) => {
    const at = now ?? new Date(NOW.getTime() + 1000 * tick++);
    const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    const res = await handleBirdle(new Request(`https://games.webecke.dev${path}`, init), env, user, at);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const send = (user: WebeckeUser, guesses: string[], extra: Record<string, unknown> = {}) => api(user, '/api/birdle/results', { day: DAY, guesses, ...extra });
  return { api, send, raw };
}

describe('who can use it', () => {
  it('turns away anyone not signed in, without touching the database', async () => {
    const { api, raw } = setup();
    expect((await api(null, '/api/birdle/results', { day: DAY, guesses: won(1) })).status).toBe(401);
    expect((await api(null, `/api/birdle/boards/daily:${DAY}`)).status).toBe(401);
    expect((await api(null, '/api/birdle/boards/wins')).status).toBe(401);
    expect(raw.prepare('select count(*) as n from birdle_results').get()).toEqual({ n: 0 });
  });

  it('is reached through the Worker, which signs nobody in by itself', async () => {
    const { db } = testDb();
    const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
    const env = { DB: db, ASSETS: { fetch: async () => new Response('page') }, WEBECKE_DEV_USER: 'anonymous' } as unknown as Env;
    const res = await worker.fetch!(new Request('http://localhost:8787/api/birdle/boards/wins') as Request<unknown, IncomingRequestCfProperties>, env, ctx);
    expect(res.status).toBe(401);
  });

  it('records the signed-in person, whatever the body says', async () => {
    const { api, raw } = setup();
    await api(ann, '/api/birdle/results', { day: DAY, guesses: won(2), userId: ben.id, won: true, tries: 1 });
    expect(raw.prepare('select user_id, won, tries from birdle_results').all()).toEqual([{ user_id: ann.id, won: 1, tries: 2 }]);
  });
});

describe('a day played signed out, claimed by whoever signed in next', () => {
  it('counts a win', async () => {
    const { send, raw } = setup();
    expect((await send(ann, won(3), { claimed: true })).body).toEqual({ counted: true, rank: 1 });
    expect(raw.prepare('select won, tries from birdle_results').all()).toEqual([{ won: 1, tries: 3 }]);
  });

  it('leaves out a loss, which would only set them back, and keeps their go at the day', async () => {
    const { send, raw } = setup();
    expect((await send(ann, WRONG, { claimed: true })).body).toEqual({ counted: false, reason: 'claimed-loss' });
    expect(raw.prepare('select count(*) as n from birdle_results').get()).toEqual({ n: 0 });
    // Their own go at the word still counts.
    expect((await send(ann, won(2))).body).toEqual({ counted: true, rank: 1 });
  });

  it('refuses a claimed flag that isn’t true', async () => {
    const { send } = setup();
    expect((await send(ann, won(1), { claimed: 'yes' })).status).toBe(400);
  });
});

describe('results', () => {
  it('works out the result from the guesses', async () => {
    const { send, raw } = setup();
    expect((await send(ann, won(3), { seconds: 75 })).body).toEqual({ counted: true, rank: 1 });
    expect((await send(ben, WRONG)).body).toEqual({ counted: true, rank: 2 });
    expect(raw.prepare('select user_id, won, tries, seconds from birdle_results order by user_id').all()).toEqual([
      { user_id: ann.id, won: 1, tries: 3, seconds: 75 },
      { user_id: ben.id, won: 0, tries: 6, seconds: null },
    ]);
  });

  it('refuses guesses that are not words, too many, unfinished, or carry on after the answer', async () => {
    const { send, raw } = setup();
    for (const guesses of [['zzzzz', ANSWER], [...WRONG, ANSWER], WRONG.slice(0, 3), [ANSWER, WRONG[0]], [], 'crane', [ANSWER.toUpperCase()]]) {
      expect((await send(ann, guesses as string[])).status, JSON.stringify(guesses)).toBe(400);
    }
    expect((await send(ann, won(1), { seconds: 0 })).status).toBe(400);
    expect((await send(ann, won(1), { seconds: 1.5 })).status).toBe(400);
    expect(raw.prepare('select count(*) as n from birdle_results').get()).toEqual({ n: 0 });
  });

  it('refuses a day that is not a date', async () => {
    const { api } = setup();
    for (const day of ['2026-13-01', '2026-02-30', 'today', undefined]) {
      expect((await api(ann, '/api/birdle/results', { day, guesses: won(1) })).status, String(day)).toBe(400);
    }
  });

  it('keeps only the first result for a day', async () => {
    const { send, raw } = setup();
    await send(ann, WRONG);
    expect((await send(ann, won(1), { seconds: 5 })).body).toEqual({ counted: false, reason: 'repeat', rank: 1 });
    expect(raw.prepare('select won, tries from birdle_results').all()).toEqual([{ won: 0, tries: 6 }]);
  });

  it('takes no results for a day that is closed', async () => {
    const { api, raw } = setup();
    const old = '2026-12-12';
    const res = await api(ann, '/api/birdle/results', { day: old, guesses: [answerFor(old, ANSWERS)] });
    expect(res.body).toEqual({ counted: false, reason: 'closed' });
    expect(raw.prepare('select count(*) as n from birdle_results').get()).toEqual({ n: 0 });
  });

  it('dates a result by the phone, unless that is far off', async () => {
    const { send, raw } = setup();
    await send(ann, won(1), { playedAt: NOW.getTime() - 60_000 });
    await send(ben, won(1), { playedAt: NOW.getTime() + 24 * 3600_000 });
    const rows = raw.prepare('select user_id, played_at, solved_at from birdle_results order by user_id').all() as { played_at: string; solved_at: string }[];
    expect(rows[0]!.played_at).toBe(new Date(NOW.getTime() - 60_000).toISOString());
    expect(rows[1]!.played_at).toBe(rows[1]!.solved_at);
  });
});

describe('boards', () => {
  it('ranks a day by winning, then fewest tries, then fastest, then first in', async () => {
    const { send, api } = setup();
    await send(ann, WRONG, { seconds: 10 });
    await send(ben, won(4), { seconds: 200 });
    await send(cat, won(4), { seconds: 90 });
    await send(dan, won(4));
    const { body } = await api(ann, `/api/birdle/boards/daily:${DAY}`);
    expect(body.entries).toEqual([
      { userId: cat.id, rank: 1, won: true, tries: 4, seconds: 90 },
      { userId: ben.id, rank: 2, won: true, tries: 4, seconds: 200 },
      { userId: dan.id, rank: 3, won: true, tries: 4 },
      { userId: ann.id, rank: 4, won: false, tries: 6, seconds: 10 },
    ]);
    expect(body.me).toEqual({ userId: ann.id, rank: 4, won: false, tries: 6, seconds: 10 });
  });

  it('shows you below the top ten', async () => {
    const { send, api } = setup();
    for (let i = 0; i < 11; i++) await send(person(`p${i}`), won(2), { seconds: 10 + i });
    const { body } = await api(person('p10'), `/api/birdle/boards/daily:${DAY}`);
    expect(body.entries).toHaveLength(10);
    expect(body.me).toMatchObject({ rank: 11, seconds: 20 });
  });

  it('counts wins across days', async () => {
    const { api } = setup();
    const play = (user: WebeckeUser, day: string, tries: number | 'lost', now: string) => {
      const answer = answerFor(day, ANSWERS);
      const wrong = [...GUESSES].filter((w) => w !== answer).slice(0, 6);
      const guesses = tries === 'lost' ? wrong : [...wrong.slice(0, tries - 1), answer];
      return api(user, '/api/birdle/results', { day, guesses }, new Date(now));
    };
    await play(ann, '2026-12-13', 3, '2026-12-13T10:00:00Z');
    await play(ann, '2026-12-14', 5, '2026-12-14T10:00:00Z');
    await play(ben, '2026-12-13', 2, '2026-12-13T11:00:00Z');
    await play(ben, '2026-12-14', 2, '2026-12-14T11:00:00Z');
    await play(cat, '2026-12-14', 'lost', '2026-12-14T12:00:00Z');
    const { body } = await api(cat, '/api/birdle/boards/wins');
    expect(body.entries).toEqual([
      { userId: ben.id, rank: 1, wins: 2, played: 2, average: 2 },
      { userId: ann.id, rank: 2, wins: 2, played: 2, average: 4 },
      { userId: cat.id, rank: 3, wins: 0, played: 1 },
    ]);
    expect(body.me).toEqual({ userId: cat.id, rank: 3, wins: 0, played: 1 });
  });

  it('answers 404 for a board that does not exist', async () => {
    const { api } = setup();
    for (const b of ['furthest', 'daily:2026-02-30', 'level:1']) expect((await api(ann, `/api/birdle/boards/${b}`)).status, b).toBe(404);
  });
});
