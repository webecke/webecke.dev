// The Worker through its real entry (webeckeApp), against a real SQLite database
// with the migrations applied. Locally, WEBECKE_DEV_USER stands in for whoever the
// gate would have signed in.
import { beforeEach, describe, expect, it } from 'vitest';
import { LEVEL_COUNT } from '../shared/levels';
import type { Leader, Progress } from '../shared/progress';
import { SAVE_PROGRESS_SQL } from '../worker/api';
import type { Env } from '../worker/env';
import worker from '../worker/index';
import { testDb } from './d1';

const ctx = { waitUntil() {}, passThroughOnException() {}, props: {} } as unknown as ExecutionContext;
const assets = { fetch: async () => new Response('<!doctype html><title>page</title>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher;

let db: D1Database;
let raw: ReturnType<typeof testDb>['raw'];
beforeEach(() => ({ db, raw } = testDb()));

const ONE = { id: 'usr_one', name: 'Player One', email: 'one@example.com', groups: ['family'] };
const TWO = { id: 'usr_two', name: 'Player Two', email: 'two@example.com', groups: ['family'] };
type Person = typeof ONE | 'anonymous';

async function call(as: Person, method: string, path: string, body?: unknown, host = 'http://localhost:8787') {
  const env = { DB: db, ASSETS: assets, WEBECKE_DEV_USER: as === 'anonymous' ? 'anonymous' : JSON.stringify(as) } as unknown as Env;
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await worker.fetch!(new Request(host + path, init) as Request<unknown, IncomingRequestCfProperties>, env, ctx);
  const text = await res.text();
  return {
    status: res.status,
    body: (text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : null) as { error?: string; levelsDone?: number; leaders?: Leader[] } | null,
    headers: res.headers,
  };
}

const rows = () => raw.prepare('select user_id, levels_done, updated_at from progress').all() as { user_id: string; levels_done: number; updated_at: string }[];
const count = () => (raw.prepare('select count(*) as n from progress').get() as { n: number }).n;

describe('signing in', () => {
  it('turns away anyone the gate did not sign in, without writing a row', async () => {
    expect((await call('anonymous', 'GET', '/api/progress')).status).toBe(401);
    expect((await call('anonymous', 'POST', '/api/progress', { level: 1 })).status).toBe(401);
    expect((await call('anonymous', 'GET', '/api/leaderboard')).status).toBe(401);
    // Off localhost the dev user does not count: there is no gate pass.
    expect((await call(ONE, 'POST', '/api/progress', { level: 1 }, 'https://starslice.webecke.dev')).status).toBe(401);
    expect(count()).toBe(0);
  });

  it('serves its icons and manifest to anyone, since phones fetch them without cookies', async () => {
    for (const path of ['/icons/icon-180.png', '/icons/manifest.webmanifest']) {
      const res = await call('anonymous', 'GET', path, undefined, 'https://starslice.webecke.dev');
      expect(res.status, path).toBe(200);
    }
    for (const path of ['/iconsx/a.png', '/icons.png', '/']) {
      expect((await call('anonymous', 'GET', path, undefined, 'https://starslice.webecke.dev')).status, path).not.toBe(200);
    }
  });

  it('serves the page with its security headers', async () => {
    const res = await call(ONE, 'GET', '/');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const formAction = res.headers.get('content-security-policy')!.split(';').map((d) => d.trim()).find((d) => d.startsWith('form-action'));
    expect(formAction?.split(/\s+/)).toEqual(['form-action', "'self'", 'https://account.webecke.dev']);
  });
});

describe('progress', () => {
  it('stores the table the leaderboard reads', () => {
    const names = (raw.prepare('pragma table_info(progress)').all() as { name: string }[]).map((col) => col.name);
    expect(names).toEqual(['user_id', 'levels_done', 'updated_at']);
    expect(raw.prepare("select name from sqlite_master where type = 'table' and name = 'notes'").get()).toBeUndefined();
  });

  it('saves a level in one statement that only moves the total up', () => {
    const sql = SAVE_PROGRESS_SQL.toLowerCase();
    expect(sql.split(';').filter((part) => part.trim())).toHaveLength(1);
    expect(sql).toContain('on conflict');
    expect(sql).toContain('max(');
    expect(sql).toContain('user_id');
    expect(sql).not.toMatch(/\b(drop|delete|truncate)\b/);
  });

  it('starts at 0 and keeps each person on their own id', async () => {
    expect((await call(ONE, 'GET', '/api/progress')).body).toEqual({ levelsDone: 0 });
    const saved = await call(ONE, 'POST', '/api/progress', { level: 1 });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ levelsDone: 1 });
    expect(saved.headers.get('cache-control')).toBe('no-store');
    expect((await call(ONE, 'GET', '/api/progress')).body).toEqual({ levelsDone: 1 });
    expect((await call(TWO, 'GET', '/api/progress')).body).toEqual({ levelsDone: 0 });
    expect((await call(TWO, 'POST', '/api/progress', { level: 1 })).body).toEqual({ levelsDone: 1 });
    expect((await call(ONE, 'GET', '/api/progress')).body).toEqual({ levelsDone: 1 });
    expect(rows().map((row) => row.user_id).sort()).toEqual(['usr_one', 'usr_two']);
    const dump = JSON.stringify(rows());
    expect(dump).not.toContain('example.com');
    expect(dump).not.toContain('Player');
  });

  it('refuses a skip and leaves the row alone', async () => {
    const skip = await call(ONE, 'POST', '/api/progress', { level: 2 });
    expect(skip.status).toBe(400);
    expect(count()).toBe(0);
    expect((await call(ONE, 'POST', '/api/progress', { level: 1 })).body).toEqual({ levelsDone: 1 });
    const jump = await call(ONE, 'POST', '/api/progress', { level: 3 });
    expect(jump.status).toBe(400);
    expect(rows()).toMatchObject([{ user_id: 'usr_one', levels_done: 1 }]);
  });

  it('rejects a level that is not a whole number from 1 to the last level', async () => {
    for (const level of [0, -1, 1.5, LEVEL_COUNT + 1, '1', null, true, [1]]) {
      const res = await call(ONE, 'POST', '/api/progress', { level });
      expect(res.status, JSON.stringify(level)).toBe(400);
    }
    expect((await call(ONE, 'POST', '/api/progress', {})).status).toBe(400);
    expect((await call(ONE, 'POST', '/api/progress', 'not json')).status).toBe(400);
    expect(count()).toBe(0);
  });

  it('keeps the higher total when a finished level is sent again', async () => {
    for (let level = 1; level <= 3; level++) {
      expect((await call(ONE, 'POST', '/api/progress', { level })).body).toEqual({ levelsDone: level });
    }
    raw.prepare("update progress set updated_at = '2000-01-01T00:00:00.000Z' where user_id = ?").run(ONE.id);
    const replay = await call(ONE, 'POST', '/api/progress', { level: 1 });
    expect(replay.status).toBe(200);
    expect(replay.body).toEqual({ levelsDone: 3 });
    expect(rows()[0]).toMatchObject({ levels_done: 3, updated_at: '2000-01-01T00:00:00.000Z' });
    const next = await call(ONE, 'POST', '/api/progress', { level: 4 });
    expect(next.body).toEqual({ levelsDone: 4 });
    expect(rows()[0]!.levels_done).toBe(4);
    expect(rows()[0]!.updated_at).not.toBe('2000-01-01T00:00:00.000Z');
  });

  it('answers 404 for an unknown API path', async () => {
    expect((await call(ONE, 'GET', '/api/nope')).status).toBe(404);
    expect((await call(ONE, 'POST', '/api/leaderboard', {})).status).toBe(404);
  });
});

describe('leaderboard', () => {
  function insert(userId: string, levelsDone: number, updatedAt: string) {
    raw.prepare('insert into progress (user_id, levels_done, updated_at) values (?, ?, ?)').run(userId, levelsDone, updatedAt);
  }

  it('orders by levels finished, then by who got there first', async () => {
    insert('low', 1, '2026-01-01T00:00:00.000Z');
    insert('late-high', 5, '2026-06-01T00:00:00.000Z');
    insert('mid', 3, '2026-03-01T00:00:00.000Z');
    insert('early-high', 5, '2026-01-15T00:00:00.000Z');
    const res = await call(ONE, 'GET', '/api/leaderboard');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      leaders: [
        { userId: 'early-high', levelsDone: 5 },
        { userId: 'late-high', levelsDone: 5 },
        { userId: 'mid', levelsDone: 3 },
        { userId: 'low', levelsDone: 1 },
      ],
    });
    expect(Object.keys(res.body!.leaders![0]!).sort()).toEqual(['levelsDone', 'userId']);
  });

  it('returns at most 25', async () => {
    for (let n = 1; n <= 30; n++) insert(`id-${n}`, n, `2026-01-01T00:00:${String(n).padStart(2, '0')}.000Z`);
    const leaders = (await call(ONE, 'GET', '/api/leaderboard')).body!.leaders!;
    expect(leaders).toHaveLength(25);
    expect(leaders[0]).toEqual({ userId: 'id-30', levelsDone: 30 });
    expect(leaders[24]).toEqual({ userId: 'id-6', levelsDone: 6 });
    expect(leaders.some((row) => row.levelsDone < 6)).toBe(false);
  });

  it('is empty until somebody finishes a level', async () => {
    const res = await call(ONE, 'GET', '/api/leaderboard');
    expect(res.body).toEqual({ leaders: [] });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

/** Keeps the Progress type honest if a response is narrowed in a test. */
const _shape: Progress = { levelsDone: 0 };
void _shape;
