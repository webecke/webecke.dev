// Waddles' wipes (shared/waddle-save.ts): levels from 50 got new boards, so everyone past
// 50 goes back to it and the times from 50 on go, on phones, in accounts and on the
// leader birds, whatever page or copy they come from.
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { WebeckeUser } from '@webecke/sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY, PENGUIN } from '../shared/waddle';
import { LATEST_WIPE, WADDLE_SAVE, WIPES, levelWiped, solvedAfterWipes, wipesSince } from '../shared/waddle-save';
import type { Env } from '../worker/env';
import { saveCopy } from '../worker/saves';
import { handleWaddle } from '../worker/waddle';
import { loadGame, loadProgress, queueSolve, resetStorageForTests, saveGame, solves, unsentSolves, type SavedGame } from '../src/games/waddle/storage';
import { reportFor } from '../src/games/waddle/sync';
import { testDb } from './d1';

const WIPE = 'level-50-2026-12';
const NOW = new Date('2026-12-26T18:00:00Z');
const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;

describe('the wipe list', () => {
  it('has the level 50 wipe, newest last, every name its own', () => {
    expect(LATEST_WIPE).toBe(WIPE);
    expect(WIPES.at(-1)).toEqual({ name: WIPE, toLevel: 50 });
    expect(new Set(WIPES.map((w) => w.name)).size).toBe(WIPES.length);
  });

  it('knows what something missed', () => {
    expect(wipesSince(undefined)).toEqual(WIPES);
    expect(wipesSince(WIPE)).toEqual([]);
    // A newer page's wipe this code hasn't heard of: it went through every one this code knows.
    expect(wipesSince('level-80-2027-06')).toEqual([]);
    expect(levelWiped(49, undefined)).toBe(false);
    expect(levelWiped(50, undefined)).toBe(true);
    expect(levelWiped(180, WIPE)).toBe(false);
    expect(solvedAfterWipes(180, undefined)).toBe(49);
    expect(solvedAfterWipes(30, undefined)).toBe(30);
    expect(solvedAfterWipes(180, WIPE)).toBe(180);
  });
});

describe('a save from before the wipe', () => {
  const before = { level: 181, best: { 'level:12': 40, 'level:49': 70, 'level:50': 80, 'level:180': 90, 'daily:2026-12-20': 60 } };

  it('comes back to level 50, keeping times before it and every day’s', () => {
    expect(WADDLE_SAVE.parse(before)).toEqual({ level: 50, best: { 'level:12': 40, 'level:49': 70, 'daily:2026-12-20': 60 }, wipe: WIPE });
  });

  it('leaves anyone below 50 where they are', () => {
    expect(WADDLE_SAVE.parse({ level: 23, best: { 'level:22': 30 } })).toEqual({ level: 23, best: { 'level:22': 30 }, wipe: WIPE });
  });

  it('is only wiped once: progress made after it stays', () => {
    const after = { level: 61, best: { 'level:55': 100 }, wipe: WIPE };
    expect(WADDLE_SAVE.parse(after)).toEqual(after);
    expect(WADDLE_SAVE.parse(WADDLE_SAVE.parse(after))).toEqual(after);
  });

  it('keeps a newer page’s wipe name, so this page can’t undo it', () => {
    const newer = { level: 90, best: {}, wipe: 'level-80-2027-06' };
    expect(WADDLE_SAVE.parse(newer)).toEqual(newer);
    expect(WADDLE_SAVE.merge(WADDLE_SAVE.parse(newer), WADDLE_SAVE.parse({ level: 60, best: {}, wipe: WIPE })).wipe).toBe('level-80-2027-06');
  });

  it('merged with one from after it, can’t bring the old levels back', () => {
    const merged = WADDLE_SAVE.merge(WADDLE_SAVE.parse(before), WADDLE_SAVE.parse({ level: 53, best: { 'level:52': 99 }, wipe: WIPE }));
    expect(merged).toEqual({ level: 53, best: { 'level:12': 40, 'level:49': 70, 'level:52': 99, 'daily:2026-12-20': 60 }, wipe: WIPE });
  });

  it('is stale, and one from after it isn’t', () => {
    expect(WADDLE_SAVE.stale?.(before)).toBe(true);
    expect(WADDLE_SAVE.stale?.({ level: 53, best: {}, wipe: WIPE })).toBe(false);
  });
});

describe('the account’s copy', () => {
  it('is wiped when it’s read, and a page from before can’t replace it, even from the latest version', async () => {
    const { db, raw } = testDb();
    // Kept before the wipe: as the database still has it.
    raw.prepare("insert into game_saves (user_id, save_id, data, rev, saved_at) values (?, 'waddle-progress', ?, 3, 'x')").run(ann.id, JSON.stringify({ level: 120, best: { 'level:110': 50 } }));
    // A new page carries on from rev 3: replaces it.
    expect(await saveCopy(db, ann.id, 'waddle-progress', 3, { level: 52, best: { 'level:51': 70 }, wipe: WIPE }, NOW)).toEqual({ data: { level: 52, best: { 'level:51': 70 }, wipe: WIPE }, rev: 4 });
    // A page from before, from rev 4, having carried on to level 130 on the old boards: merged, wiped.
    expect(await saveCopy(db, ann.id, 'waddle-progress', 4, { level: 130, best: { 'level:125': 10, 'level:3': 9 } }, NOW)).toEqual({
      data: { level: 52, best: { 'level:51': 70, 'level:3': 9 }, wipe: WIPE },
      rev: 5,
    });
  });
});

describe('the leader birds', () => {
  const setup = () => {
    const { db, raw } = testDb();
    const env = { DB: db } as unknown as Env;
    const post = async (path: string, body: unknown) => {
      const res = await handleWaddle(new Request(`https://games.webecke.dev${path}`, { method: 'POST', body: JSON.stringify(body) }), env, ann, NOW);
      return { status: res.status, body: (await res.json()) as Record<string, unknown> };
    };
    const solve = (round: string, extra: Record<string, unknown> = {}) => post('/api/waddle/solves', { round, seconds: 40, mode: 'lives', lives: 3, hinted: false, playedAt: NOW.getTime(), ...extra });
    return { raw, post, solve };
  };

  it('turn away a solve from level 50 on from a page from before the wipe, for good, touching nothing', async () => {
    const { raw, solve } = setup();
    for (const round of ['level:50', 'level:51', 'level:180']) expect((await solve(round)).status, round).toBe(400);
    expect((await solve('level:60', { wipe: 42 })).status).toBe(400);
    expect(raw.prepare('select count(*) as n from waddle_solves').get()).toEqual({ n: 0 });
    expect(raw.prepare('select count(*) as n from waddle_progress').get()).toEqual({ n: 0 });
  });

  it('take it from a page that knows the wipe, and anything before 50 or a day from any page', async () => {
    const { solve } = setup();
    expect((await solve('level:50', { wipe: WIPE })).status).toBe(200);
    expect((await solve('level:49')).status).toBe(200);
    expect((await solve('daily:2026-12-26')).status).toBe(200);
    expect((await solve('level:51', { wipe: WIPE })).body).toMatchObject({ counted: true, solved: 51 });
  });

  it('count a page from before the wipe as far as 49 at most', async () => {
    const { post } = setup();
    expect((await post('/api/waddle/progress', { solved: 180 })).body).toEqual({ solved: 49 });
    expect((await post('/api/waddle/progress', { solved: 60, wipe: WIPE })).body).toEqual({ solved: 60 });
  });

  it('send the wipe’s name with every solve from this page', () => {
    expect(reportFor('level:55', { seconds: 9, mode: 'lives', lives: 3, hinted: false, superPenguin: false, wipe: WIPE })).toMatchObject({ wipe: WIPE });
  });
});

describe('the phone', () => {
  class MemoryStorage {
    private items = new Map<string, string>();
    get length() {
      return this.items.size;
    }
    key(i: number) {
      return [...this.items.keys()][i] ?? null;
    }
    getItem(k: string) {
      return this.items.get(k) ?? null;
    }
    setItem(k: string, v: string) {
      this.items.set(k, String(v));
    }
    removeItem(k: string) {
      this.items.delete(k);
    }
  }
  const T = 1_800_000_000_000;
  const round = (extra: Partial<SavedGame> = {}): SavedGame => ({
    board: [PENGUIN, ...new Array(24).fill(EMPTY)],
    seconds: 12,
    done: false,
    mode: 'lives',
    lives: 3,
    hinted: false,
    posted: false,
    superPenguin: false,
    view: { turn: 5, colors: [4, 0, 8, 2, 6] },
    ...extra,
  });
  const facts = { seconds: 30, mode: 'lives' as const, lives: 3, hinted: false, superPenguin: false };

  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('localStorage', new MemoryStorage());
    vi.stubGlobal('sessionStorage', new MemoryStorage());
    resetStorageForTests();
  });

  it('takes progress from before back to 50, the guest’s and each person’s', () => {
    localStorage.setItem('games:waddle:v1:progress', JSON.stringify({ level: 150, best: { 'level:140': 20, 'level:7': 30 } }));
    expect(loadProgress()).toEqual({ level: 50, best: { 'level:7': 30 }, wipe: WIPE });
  });

  it('starts a round from level 50 on afresh when it was on the old board, and keeps one on the new board', () => {
    sessionStorage.setItem('games:waddle:v1:round:level:60', JSON.stringify({ ...round(), savedAt: T }));
    sessionStorage.setItem('games:waddle:v1:round:level:12', JSON.stringify({ ...round(), savedAt: T }));
    expect(loadGame('level:60', 5, T)).toBeNull();
    expect(loadGame('level:12', 5, T)).toEqual(round());
    saveGame('level:61', round(), T);
    expect(loadGame('level:61', 5, T)).toEqual({ ...round(), wipe: WIPE });
  });

  it('drops waiting solves of level 50 on from before the wipe, everyone’s, and keeps the rest', () => {
    solves.add('old-60', { key: 'level:60', facts }, { owner: null });
    solves.add('old-70', { key: 'level:70', facts }, { owner: 'someone-else' });
    solves.add('old-20', { key: 'level:20', facts }, { owner: null });
    queueSolve('level:55', { ...facts, wipe: WIPE });
    expect(unsentSolves().map((s) => s.key).sort()).toEqual(['level:20', 'level:55']);
    expect(solves.entries().map((e) => e.body.key).sort()).toEqual(['level:20', 'level:55']);
  });
});

describe('0024: the level 50 wipe on the server', () => {
  const sql = (name: string) => readFileSync(join(import.meta.dirname, '..', 'migrations', name), 'utf8');

  it('takes everyone past 49 back to 49, deletes every solve from 50 on, and leaves the rest', () => {
    const { raw } = testDb();
    // testDb has applied every migration; put the rows back as they were before 0024 and run it again.
    const progress = raw.prepare('insert into waddle_progress (user_id, solved, reached_at) values (?, ?, ?)');
    progress.run('dev:ann@example.com', 180, '2026-12-20');
    progress.run('dev:ben@example.com', 49, '2026-12-01');
    progress.run('dev:cy@example.com', 12, '2026-11-01');
    progress.run('dev:dee@example.com', 75, '2026-12-15');
    const solve = raw.prepare("insert into waddle_solves (user_id, round, solve_id, seconds, mode, solved_at) values (?, ?, ?, 30, 'lives', ?)");
    solve.run('dev:ann@example.com', 'level:49', 'a', '2026-12-05');
    solve.run('dev:ann@example.com', 'level:49', 'b', '2026-12-09');
    solve.run('dev:ann@example.com', 'level:50', 'c', '2026-12-06');
    solve.run('dev:ann@example.com', 'level:180', 'd', '2026-12-20');
    solve.run('dev:ann@example.com', 'level:5', 'e', '2026-11-20');
    solve.run('dev:ben@example.com', 'daily:2026-12-20', 'f', '2026-12-20');
    raw.exec(sql('0024_waddle_wipe_level_50.sql'));
    expect(raw.prepare('select user_id, solved, reached_at from waddle_progress order by user_id').all()).toEqual([
      // Reached 49 when she first solved it.
      { user_id: 'dev:ann@example.com', solved: 49, reached_at: '2026-12-05' },
      { user_id: 'dev:ben@example.com', solved: 49, reached_at: '2026-12-01' },
      { user_id: 'dev:cy@example.com', solved: 12, reached_at: '2026-11-01' },
      // No solve of 49 kept (from her phone): when she reached her furthest.
      { user_id: 'dev:dee@example.com', solved: 49, reached_at: '2026-12-15' },
    ]);
    expect(raw.prepare('select round from waddle_solves order by round').all()).toEqual([{ round: 'daily:2026-12-20' }, { round: 'level:49' }, { round: 'level:49' }, { round: 'level:5' }]);
  });
});
