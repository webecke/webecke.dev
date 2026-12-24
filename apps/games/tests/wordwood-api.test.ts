// Wordwood's leaderboards: the API against a real SQLite database with migrations/ applied,
// the migration, and getting finishes there from the phone.
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { WebeckeUser } from '@webecke/sdk';
import { noteSignedIn } from '@webecke/sdk/offline';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseRound } from '../shared/wordwood-board';
import { rankingText } from '../src/games/wordwood/ranking';
import { queueSolve, recordFinish, solves, type Solve } from '../src/games/wordwood/storage';
import { sendRound, sendUnsent, shareProgress } from '../src/games/wordwood/sync';
import type { Env } from '../worker/env';
import { handleWordwood } from '../worker/wordwood';
import { testDb } from './d1';

const NOW = new Date('2026-12-24T18:00:00Z');
const person = (name: string): WebeckeUser => ({ id: `dev:${name}@example.com`, name, email: `${name}@example.com`, picture: null, groups: [], role: 'member' }) as unknown as WebeckeUser;
const [ann, ben, cat] = [person('ann'), person('ben'), person('cat')];

function setup() {
  const { db, raw } = testDb();
  const env = { DB: db } as unknown as Env;
  let tick = 0;
  /** Each call a second later than the last, so ties have an order. */
  const api = async (user: WebeckeUser | null, path: string, body?: unknown) => {
    const now = new Date(NOW.getTime() + 1000 * tick++);
    const init: RequestInit = body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) };
    const res = await handleWordwood(new Request(`https://games.webecke.dev/api/wordwood${path}`, init), env, user, now);
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  };
  const solve = (user: WebeckeUser, round: string, seconds: number, extra: Record<string, unknown> = {}) =>
    api(user, '/solves', { round, seconds, hints: 0, playedAt: NOW.getTime() + 1000 * tick, ...extra });
  const board = async (name: string, query = '', user = ann) => (await api(user, `/boards/${encodeURIComponent(name)}${query}`)).body;
  const count = () => (raw.prepare('select count(*) as n from wordwood_solves').get() as { n: number }).n;
  return { api, solve, board, count, raw };
}

describe('who can use it', () => {
  it('turns away anyone not signed in, and saves nothing', async () => {
    const { api, count } = setup();
    expect((await api(null, '/boards/furthest')).status).toBe(401);
    expect((await api(null, '/progress', { solved: 3 })).status).toBe(401);
    expect((await api(null, '/solves', { round: 'level:1', seconds: 5, hints: 0, playedAt: NOW.getTime() })).status).toBe(401);
    expect(count()).toBe(0);
  });

  it('records the signed-in person, whatever the body says', async () => {
    const { solve, raw } = setup();
    await solve(ann, 'level:1', 9, { userId: ben.id });
    expect(raw.prepare('select user_id from wordwood_solves').all()).toEqual([{ user_id: ann.id }]);
  });
});

describe('finishes', () => {
  it('number each finish as a try, and rank the first and the best', async () => {
    const { solve, board } = setup();
    expect((await solve(ann, 'level:1', 30)).body).toEqual({ counted: true, attempt: 1, best: 30, bestAttempt: 1, rank: 1, firstRank: 1 });
    expect((await solve(ben, 'level:1', 25)).body).toMatchObject({ rank: 1, firstRank: 1 });
    expect((await solve(ann, 'level:1', 20)).body).toEqual({ counted: true, attempt: 2, best: 20, bestAttempt: 2, rank: 1 });
    expect((await solve(ann, 'level:1', 40)).body).toMatchObject({ attempt: 3, best: 20, bestAttempt: 2 });
    expect(await board('level:1')).toEqual({
      board: 'level:1',
      entries: [
        { userId: ben.id, value: 25, rank: 1, attempt: 1 },
        { userId: ann.id, value: 30, rank: 2, attempt: 1 },
      ],
      me: { userId: ann.id, value: 30, rank: 2, attempt: 1 },
    });
    expect((await board('level:1', '?attempt=best')).entries).toEqual([
      { userId: ann.id, value: 20, rank: 1, attempt: 2 },
      { userId: ben.id, value: 25, rank: 2, attempt: 1 },
      { userId: ann.id, value: 30, rank: 3, attempt: 1 },
    ]);
  });

  it('give a hinted one no time, but count it as a try and toward furthest', async () => {
    const { solve, board } = setup();
    expect((await solve(ann, 'level:3', 5, { hints: 1 })).body).toEqual({ counted: false, reason: 'hinted', attempt: 1 });
    expect((await solve(ann, 'level:3', 50)).body).toMatchObject({ counted: true, attempt: 2, best: 50 });
    expect((await board('level:3')).entries).toEqual([]);
    expect((await board('level:3', '?attempt=best')).entries).toEqual([{ userId: ann.id, value: 50, rank: 1, attempt: 2 }]);
    expect((await board('furthest')).entries).toEqual([{ userId: ann.id, value: 3, rank: 1, hints: 1 }]);
  });

  it('break a tie by who set it first', async () => {
    const { solve, board } = setup();
    await solve(ben, 'level:1', 30);
    await solve(ann, 'level:1', 30);
    expect((await board('level:1')).entries.map((e: { userId: string }) => e.userId)).toEqual([ben.id, ann.id]);
  });

  it('keep one sent twice once', async () => {
    const { solve, count } = setup();
    const playedAt = NOW.getTime() - 60_000;
    for (let i = 0; i < 2; i++) expect((await solve(ann, 'level:1', 30, { playedAt, claimed: true })).body).toMatchObject({ counted: true, attempt: 1 });
    expect(count()).toBe(1);
  });

  it('take a day’s only while it’s open', async () => {
    const { solve, count } = setup();
    expect((await solve(ann, 'daily:2026-12-24', 60)).body).toMatchObject({ counted: true, rank: 1 });
    expect((await solve(ann, 'daily:2026-12-01', 60)).body).toEqual({ counted: false, reason: 'closed' });
    expect(count()).toBe(1);
  });

  it('leave out a claimed one played before a try they already have, but still count the level', async () => {
    const { solve, api, board, count } = setup();
    await solve(ann, 'level:2', 40);
    expect((await solve(ann, 'level:2', 10, { claimed: true, playedAt: NOW.getTime() - 60_000 })).body).toMatchObject({ counted: false, reason: 'earlier', best: 40 });
    expect(count()).toBe(1);
    // A later one is a try like any other.
    expect((await solve(ann, 'level:2', 30, { claimed: true })).body).toMatchObject({ counted: true, attempt: 2 });
    await api(ann, '/progress', { solved: 1 });
    expect((await board('furthest')).me).toMatchObject({ value: 2 });
  });

  it('refuse anything that isn’t a finish', async () => {
    const { solve, count } = setup();
    for (const [round, seconds, extra] of [
      ['level:0', 5, {}],
      ['level:100001', 5, {}],
      ['daily:2026-02-30', 5, {}],
      ['level:1', 0, {}],
      ['level:1', 1.5, {}],
      ['level:1', 86_401, {}],
      ['level:1', 5, { hints: -1 }],
      ['level:1', 5, { hints: undefined }],
      ['level:1', 5, { playedAt: 'now' }],
      ['level:1', 5, { claimed: false }],
    ] as const)
      expect((await solve(ann, round, seconds, extra)).status, JSON.stringify([round, seconds, extra])).toBe(400);
    expect(count()).toBe(0);
  });
});

describe('the furthest board', () => {
  it('only goes up, with a tie to whoever got there first', async () => {
    const { api, board } = setup();
    await api(ann, '/progress', { solved: 7 });
    await api(ben, '/progress', { solved: 7 });
    await api(cat, '/progress', { solved: 9 });
    expect((await api(ann, '/progress', { solved: 2 })).body).toEqual({ solved: 7 });
    expect((await board('furthest')).entries).toEqual([
      { userId: cat.id, value: 9, rank: 1 },
      { userId: ann.id, value: 7, rank: 2 },
      { userId: ben.id, value: 7, rank: 3 },
    ]);
    for (const solved of [-1, 1.5, '3', 100_001]) expect((await api(ann, '/progress', { solved })).status).toBe(400);
  });

  it('starts with the levels in people’s account saves', () => {
    const sql = (f: string) => readFileSync(join(import.meta.dirname, '..', 'migrations', f), 'utf8');
    const db = new DatabaseSync(':memory:');
    db.exec(sql('0023_game_saves.sql'));
    const save = (user: string, id: string, data: string) => db.prepare('insert into game_saves (user_id, save_id, data, rev, saved_at) values (?, ?, ?, 1, ?)').run(user, id, data, '2026-12-24T12:00:00Z');
    save(ann.id, 'wordwood', '{"done":6,"best":{"level:6":{"ms":9000,"stars":3}}}');
    save(ben.id, 'wordwood', '{"done":0,"best":{}}');
    save(ben.id, 'weave', '{"done":40}');
    save(cat.id, 'wordwood', 'not json');
    db.exec(sql('0037_wordwood_leaderboards.sql'));
    expect(db.prepare('select * from wordwood_progress').all()).toEqual([{ user_id: ann.id, solved: 6, reached_at: '2026-12-24T12:00:00Z' }]);
  });
});

it('has no other boards', async () => {
  const { api } = setup();
  for (const b of ['level%3A0', 'best', '%', 'daily%3A2026-13-01', '']) expect((await api(ann, `/boards/${b}`)).status, b).toBe(404);
  expect(parseRound('level:100000')).toEqual({ kind: 'level', level: 100_000 });
});

describe('getting finishes there', () => {
  const ME = { id: 'u-1', name: 'Pat', email: 'pat@example.com', picture: null };
  const finish = (extra: Partial<Solve> = {}): Solve => ({ key: 'level:1', seconds: 42, hints: 0, playedAt: 1_800_000_000_000, ...extra });

  /** fetch() answering each POST with the next status (0: no signal); the gate says `ME` is signed in, unless told otherwise. */
  function server(statuses: number[], signedIn = true) {
    const sent: { path: string; body: unknown }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path: string, init: RequestInit) => {
        if (path === '/_webecke/me') return new Response(JSON.stringify({ user: signedIn ? ME : null }));
        const status = statuses.shift() ?? 200;
        if (status === 0) throw new TypeError('Failed to fetch');
        sent.push({ path, body: JSON.parse(init.body as string) });
        return new Response(JSON.stringify(status === 200 ? { counted: true, attempt: 1 } : { error: 'no' }), { status });
      }),
    );
    return sent;
  }

  beforeEach(() => {
    vi.unstubAllGlobals();
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    });
  });

  it('sends a finish and forgets it', async () => {
    noteSignedIn(ME);
    const sent = server([]);
    queueSolve(finish());
    expect(await sendRound(finish())).toEqual({ counted: true, attempt: 1 });
    expect(sent).toEqual([{ path: '/api/wordwood/solves', body: { round: 'level:1', seconds: 42, hints: 0, playedAt: 1_800_000_000_000 } }]);
    expect(solves.entries()).toEqual([]);
  });

  it('keeps one that couldn’t go, and sends it later', async () => {
    noteSignedIn(ME);
    queueSolve(finish());
    server([0]);
    await expect(sendRound(finish())).rejects.toMatchObject({ status: 0 });
    expect(solves.entries()).toHaveLength(1);
    server([]);
    expect(await sendUnsent()).toBe(1);
    expect(solves.entries()).toEqual([]);
  });

  it('drops one the server refuses', async () => {
    noteSignedIn(ME);
    queueSolve(finish());
    server([400]);
    await expect(sendRound(finish())).rejects.toMatchObject({ status: 400 });
    expect(solves.entries()).toEqual([]);
  });

  it('keeps a guest’s until someone signs in, who claims it, and shares how far they’ve got', async () => {
    recordFinish('level:1', 42_000, 3);
    queueSolve(finish());
    server([], false);
    await expect(sendRound(finish())).rejects.toMatchObject({ status: 401 });
    const sent = server([]);
    noteSignedIn(ME);
    await shareProgress();
    expect(sent.filter((s) => s.path.startsWith('/api/wordwood/'))).toEqual([
      { path: '/api/wordwood/solves', body: { round: 'level:1', seconds: 42, hints: 0, playedAt: 1_800_000_000_000, claimed: true } },
      { path: '/api/wordwood/progress', body: { solved: 1 } },
    ]);
  });
});

describe('what the drawer says', () => {
  it('says where a finish landed, or why it isn’t there', () => {
    expect(rankingText({ counted: true, attempt: 1, best: 30, bestAttempt: 1, rank: 1, firstRank: 1 })).toBe('First try. You’re #1 on the leaderboard!');
    expect(rankingText({ counted: true, attempt: 3, best: 20, bestAttempt: 2, rank: 4 })).toBe('3rd try. Your best is still 0:20, from your 2nd try. You’re #4 on the leaderboard.');
    expect(rankingText({ counted: true, attempt: 2, best: 20, bestAttempt: 2, rank: 2 })).toBe('2nd try. Your best yet! You’re #2 on the leaderboard.');
    expect(rankingText({ counted: false, reason: 'hinted', attempt: 1 })).toBe('First try. A hint was used, so this time isn’t on the leaderboard.');
  });
});
