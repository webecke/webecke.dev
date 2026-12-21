/// <reference types="node" />
// Play counts: the periods, the API against a real SQLite database with migrations/
// applied, that every game counts its plays, and what the phone remembers.
import type { WebeckeUser } from '@webecke/sdk';
import { describe, expect, it } from 'vitest';
import { MAX_PLAYS_A_DAY, periodLabel, periodRange, playDay, shiftPeriod } from '../shared/plays';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_IDS } from '../shared/games';
import { TABLE_GAME_IDS } from '../shared/table/games';
import { firstTime } from '../src/plays';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { testDb } from './d1';

// 11am in Utah on Sunday, Dec 20, 2026.
const NOW = new Date('2026-12-20T18:00:00Z');
const person = (name: string, role = 'member'): WebeckeUser =>
  ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role }) as unknown as WebeckeUser;
const [ann, ben] = [person('ann'), person('ben')];
const admin = person('dad', 'admin');
const PHONE_1 = '11111111-1111-4111-8111-111111111111';
const PHONE_2 = '22222222-2222-4222-8222-222222222222';

describe('periods', () => {
  it('dates a play by the day in Utah', () => {
    expect(playDay(new Date('2026-12-21T05:00:00Z'))).toBe('2026-12-20'); // 10pm the night before
    expect(playDay(new Date('2026-12-21T07:30:00Z'))).toBe('2026-12-21');
    expect(playDay(new Date('2026-07-04T05:30:00Z'))).toBe('2026-07-03'); // daylight time
  });

  it('runs weeks Sunday to Saturday, and months by the calendar', () => {
    expect(periodRange('day', '2026-12-20')).toEqual({ from: '2026-12-20', to: '2026-12-20' });
    expect(periodRange('week', '2026-12-20')).toEqual({ from: '2026-12-20', to: '2026-12-26' });
    expect(periodRange('week', '2026-12-19')).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(periodRange('week', '2027-01-01')).toEqual({ from: '2026-12-27', to: '2027-01-02' });
    expect(periodRange('month', '2026-12-20')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodRange('month', '2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('steps a period back and forward', () => {
    expect(shiftPeriod('day', '2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftPeriod('week', '2026-12-23', -1)).toBe('2026-12-13');
    expect(shiftPeriod('week', '2026-12-23', 1)).toBe('2026-12-27');
    expect(shiftPeriod('month', '2026-03-31', -1)).toBe('2026-02-01');
    expect(shiftPeriod('month', '2026-12-20', 1)).toBe('2027-01-01');
  });

  it('names each period', () => {
    expect(periodLabel('day', '2026-12-20')).toBe('Sun, Dec 20, 2026');
    expect(periodLabel('week', '2026-12-20')).toBe('Dec 20 – 26, 2026');
    expect(periodLabel('week', '2026-12-01')).toBe('Nov 29 – Dec 5, 2026');
    expect(periodLabel('week', '2027-01-01')).toBe('Dec 27, 2026 – Jan 2, 2027');
    expect(periodLabel('month', '2026-12-20')).toBe('December 2026');
  });
});

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  const call = async (user: WebeckeUser | null, path: string, body?: unknown, now = NOW) => {
    const init: RequestInit = body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    const res = await routeApi(new Request(`https://games.webecke.dev${path}`, init), env, user, now);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const play = (user: WebeckeUser | null, game: string, device?: string, now = NOW) => call(user, '/api/plays', { game, device }, now);
  const stats = (query = '') => call(admin, `/api/plays/stats${query}`);
  const rows = () => raw.prepare('select day, game, player, registered from plays order by rowid').all();
  return { call, play, stats, rows, raw };
}

describe('sending a play', () => {
  it('keeps the signed-in person, or the phone when nobody is signed in', async () => {
    const { play, rows } = setup();
    expect((await play(ann, 'waddle', PHONE_1)).body).toEqual({ counted: true });
    expect((await play(null, 'birdle', PHONE_2)).body).toEqual({ counted: true });
    expect(rows()).toEqual([
      { day: '2026-12-20', game: 'waddle', player: `u:${ann.id}`, registered: 1 },
      { day: '2026-12-20', game: 'birdle', player: `d:${PHONE_2}`, registered: 0 },
    ]);
  });

  it('turns away a made-up game, and a signed-out play with no phone id', async () => {
    const { play, rows } = setup();
    expect((await play(ann, 'notagame')).status).toBe(400);
    expect((await play(ann, 'plays')).status).toBe(400);
    expect((await play(null, 'waddle')).status).toBe(400);
    expect((await play(null, 'waddle', 'not-a-uuid')).status).toBe(400);
    expect((await play(null, 'waddle', `d:${ann.id}`)).status).toBe(400);
    expect(rows()).toEqual([]);
  });

  it('takes no more than the daily cap from one person for one game', async () => {
    const { play, rows } = setup();
    for (let i = 0; i < MAX_PLAYS_A_DAY; i++) expect((await play(ben, 'dash')).body.counted).toBe(true);
    expect((await play(ben, 'dash')).body).toEqual({ counted: false });
    // Another game, another person and the next day still count.
    expect((await play(ben, 'tiles')).body.counted).toBe(true);
    expect((await play(ann, 'dash')).body.counted).toBe(true);
    expect((await play(ben, 'dash', undefined, new Date('2026-12-21T18:00:00Z'))).body.counted).toBe(true);
    expect(rows()).toHaveLength(MAX_PLAYS_A_DAY + 3);
  });
});

describe('the stats', () => {
  it('are for admins only', async () => {
    const { call, play } = setup();
    await play(ann, 'waddle');
    expect((await call(null, '/api/plays/stats')).status).toBe(401);
    expect((await call(ann, '/api/plays/stats')).status).toBe(403);
    expect((await call(admin, '/api/plays/stats')).status).toBe(200);
  });

  it('count plays and different people, signed in and all together', async () => {
    const { play, stats } = setup();
    await play(ann, 'waddle');
    await play(ann, 'waddle');
    await play(ann, 'birdle');
    await play(ben, 'waddle');
    await play(null, 'waddle', PHONE_1);
    await play(null, 'waddle', PHONE_1);
    await play(null, 'birdle', PHONE_2);
    const { body } = await stats('?period=day&day=2026-12-20');
    expect(body.period).toBe('day');
    expect(body.from).toBe('2026-12-20');
    // ann, ben, phone 1 and phone 2: ann played two games but is one user.
    expect(body.all).toEqual({ plays: 7, registeredPlays: 4, users: 4, registeredUsers: 2 });
    const byGame = Object.fromEntries(body.games.map(({ game, ...c }: { game: string }) => [game, c]));
    expect(byGame).toEqual({
      waddle: { plays: 5, registeredPlays: 3, users: 3, registeredUsers: 2 },
      birdle: { plays: 2, registeredPlays: 1, users: 2, registeredUsers: 1 },
    });
    // Nobody's id goes back to the page.
    expect(JSON.stringify(body)).not.toContain('example.com');
    expect(JSON.stringify(body)).not.toContain(PHONE_1);
  });

  it('count only the days in the period asked for', async () => {
    const { play, stats } = setup();
    await play(ann, 'waddle', undefined, new Date('2026-12-19T18:00:00Z')); // Saturday, last week
    await play(ann, 'waddle'); // Sunday
    await play(ben, 'waddle', undefined, new Date('2026-12-26T18:00:00Z')); // Saturday
    await play(ben, 'waddle', undefined, new Date('2027-01-01T18:00:00Z'));
    expect((await stats('?period=day&day=2026-12-20')).body.all.plays).toBe(1);
    expect((await stats('?period=week&day=2026-12-23')).body.all).toEqual({ plays: 2, registeredPlays: 2, users: 2, registeredUsers: 2 });
    expect((await stats('?period=month&day=2026-12-05')).body.all.plays).toBe(3);
    // No period or day: this week.
    const now = (await stats()).body;
    expect([now.period, now.from, now.to]).toEqual(['week', '2026-12-20', '2026-12-26']);
  });

  it('turn away a period or day that is not one', async () => {
    const { stats } = setup();
    expect((await stats('?period=year')).status).toBe(400);
    expect((await stats('?period=day&day=2026-02-30')).status).toBe(400);
  });

  it('delete plays more than about a year old when they load', async () => {
    const { play, stats, rows } = setup();
    await play(ann, 'waddle', undefined, new Date('2025-10-01T18:00:00Z'));
    await play(ann, 'waddle', undefined, new Date('2026-01-01T18:00:00Z'));
    await stats();
    expect(rows()).toEqual([{ day: '2026-01-01', game: 'waddle', player: `u:${ann.id}`, registered: 1 }]);
  });
});

describe('popular games', () => {
  it('are the games most people played this past week, for anyone, as ids only', async () => {
    const { call, play } = setup();
    const lastWeek = new Date('2026-12-13T18:00:00Z'); // 8 days ago: left out
    for (const p of [PHONE_1, PHONE_2]) await play(null, 'tack', p, lastWeek);
    await play(ann, 'birdle');
    await play(ann, 'birdle');
    await play(ann, 'birdle');
    await play(ann, 'maki', undefined, new Date('2026-12-14T18:00:00Z')); // 6 days ago: counts
    await play(ben, 'maki');
    await play(null, 'chess', PHONE_1);
    await play(null, 'chess', PHONE_2);
    const res = await call(null, '/api/plays/popular');
    expect(res.status).toBe(200);
    // Maki and Chess: two people and two plays each, so the app's order; then Birdle (one
    // person, three plays); the rest filled in the app's order.
    expect(res.body).toEqual(['maki', 'chess', 'birdle', 'waddle', 'rounds']);
    expect(JSON.stringify(res.body)).not.toMatch(/example\.com|1111/);
  });

  it('are the first five games when nobody has played', async () => {
    const { call } = setup();
    expect((await call(null, '/api/plays/popular')).body).toEqual(GAME_IDS.slice(0, 5));
  });
});

describe('every game', () => {
  it('counts its plays: each calls trackPlay or usePlayStart with its own id', () => {
    const src = join(import.meta.dirname, '..', 'src');
    const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
    const code = files.map((f) => readFileSync(join(src, f), 'utf8')).join('\n');
    const counted = new Set([...code.matchAll(/\b(?:trackPlay|usePlayStart)\(\s*'([a-z]+)'/g)].map((m) => m[1]));
    // The table games share their pages, which count with each game's own id.
    const table = readFileSync(join(src, 'table', 'useTable.ts'), 'utf8') + readFileSync(join(src, 'table', 'pages.tsx'), 'utf8');
    expect(table).toMatch(/trackPlay\(data\.game,/);
    expect(table).toMatch(/trackPlay\(ui\.game,/);
    for (const id of TABLE_GAME_IDS) counted.add(id);
    expect(GAME_IDS.filter((id) => !counted.has(id))).toEqual([]);
    // And no call names a game that isn't one.
    expect([...counted].filter((id) => !(GAME_IDS as string[]).includes(id))).toEqual([]);
  });
});

describe('on the phone', () => {
  it('counts a go given `once` the first time only', () => {
    const store = memoryStorage();
    expect(firstTime('mafia:BCDF:1', store)).toBe(true);
    expect(firstTime('mafia:BCDF:1', store)).toBe(false);
    expect(firstTime('mafia:BCDF:2', store)).toBe(true);
  });

  it('remembers the newest 200 keys', () => {
    const store = memoryStorage();
    for (let i = 0; i < 201; i++) firstTime(`k${i}`, store);
    expect(firstTime('k200', store)).toBe(false);
    expect(firstTime('k0', store)).toBe(true);
  });

  it('starts over from something unreadable', () => {
    const store = memoryStorage();
    store.setItem('games:plays:v1:seen', 'not json');
    expect(firstTime('waddle:1', store)).toBe(true);
  });
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}
