// Scores and progress that follow the account: Waddles' progress and best times, and
// Birdle's finished days (with the stats counted from them). Also what's each person's on
// a shared phone without going to the account: Tack's, Emberwild's and Chalice's games
// against the computer.
import { noteSignedIn } from '@webecke/sdk/offline';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BIRDLE_SAVE, GUESSES_KEPT, firstResult, statsOf, type BirdleSave, type DayResult } from '../shared/birdle-save';
import { LATEST_WIPE, WADDLE_SAVE } from '../shared/waddle-save';
import { currentStreak, finishDay, loadDay, loadStats, resetBirdleForTests, saveDay, unsentResults } from '../src/games/birdle/storage';
import { loadGame as loadEmber, saveGame as saveEmber } from '../src/games/ember/storage';
import { freshLocal, loadLocal, saveLocal } from '../src/games/tack/storage';
import { loadProgress, mergeSolved, recordSolve, resetStorageForTests } from '../src/games/waddle/storage';
import { saveCopy } from '../worker/saves';
import { testDb } from './d1';

const ANN = { id: 'dev:ann@example.com', name: 'Ann', picture: null };
const BEN = { id: 'dev:ben@example.com', name: 'Ben', picture: null };

/** The browser's localStorage, in memory. */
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

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal('localStorage', new MemoryStorage());
  vi.stubGlobal('sessionStorage', new MemoryStorage());
  // No signal: what's kept for the account waits on the phone.
  vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
  resetStorageForTests();
  resetBirdleForTests();
});

const syncOf = (key: string) => JSON.parse(localStorage.getItem(`${key}#sync`) ?? 'null') as { dirty: boolean } | null;

/** A little random generator, the same every run. */
function random(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
}

describe('Waddles’ progress', () => {
  it('is read back put right, and two copies keep the furthest level and every fastest time', () => {
    expect(WADDLE_SAVE.parse(null)).toEqual({ level: 1, best: {}, wipe: LATEST_WIPE });
    expect(WADDLE_SAVE.parse({ level: 0, best: { 'level:1': -2, 'level:2': 'x', __proto__: 5, 'level:3': 40 } })).toEqual({ level: 1, best: { 'level:3': 40 }, wipe: LATEST_WIPE });
    const a = { level: 9, best: { 'level:1': 20, 'level:2': 50 } };
    const b = { level: 14, best: { 'level:2': 35, 'daily:2026-12-13': 90 } };
    const merged = { level: 14, best: { 'level:1': 20, 'level:2': 35, 'daily:2026-12-13': 90 } };
    expect(WADDLE_SAVE.merge(a, b)).toEqual(merged);
    expect(WADDLE_SAVE.merge(b, a)).toEqual(merged);
  });

  it('is each person’s own on a shared phone, and goes to their account', () => {
    noteSignedIn(ANN);
    recordSolve('level:1', 30, 1);
    recordSolve('level:2', 50, 2);
    expect(loadProgress()).toEqual({ level: 3, best: { 'level:1': 30, 'level:2': 50 }, wipe: LATEST_WIPE });
    expect(syncOf(`games:waddle:v1:progress@${ANN.id}`)).toMatchObject({ dirty: true });
    noteSignedIn(BEN);
    expect(loadProgress()).toEqual({ level: 1, best: {}, wipe: LATEST_WIPE });
    noteSignedIn(ANN);
    // A slower solve doesn't replace a best time, and the level never goes back.
    expect(recordSolve('level:1', 45, 1)).toEqual({ level: 3, best: { 'level:1': 30, 'level:2': 50 }, wipe: LATEST_WIPE });
  });

  it('played signed out goes to the next person who signs in, merged with theirs', () => {
    noteSignedIn(null);
    recordSolve('level:1', 25, 1);
    recordSolve('level:2', 70, 2);
    expect(syncOf('games:waddle:v1:progress')).toBeNull();
    localStorage.setItem(`games:waddle:v1:progress@${BEN.id}`, JSON.stringify({ level: 2, best: { 'level:1': 40 } }));
    noteSignedIn(BEN);
    expect(loadProgress()).toEqual({ level: 3, best: { 'level:1': 25, 'level:2': 70 }, wipe: LATEST_WIPE });
    expect(localStorage.getItem('games:waddle:v1:progress')).toBeNull();
    expect(syncOf(`games:waddle:v1:progress@${BEN.id}`)).toMatchObject({ dirty: true });
  });

  it('takes in the leader birds’ furthest level, never going back', () => {
    noteSignedIn(ANN);
    expect(mergeSolved(12).level).toBe(13);
    expect(mergeSolved(4).level).toBe(13);
  });
});

const won = (tries: number, at?: number): DayResult => ({ won: true, tries, guesses: Array(tries).fill('crane'), ...(at && { at }) });
const lost = (at?: number): DayResult => ({ won: false, tries: 6, guesses: Array(6).fill('crane'), ...(at && { at }) });
const save = (days: Record<string, DayResult>, before?: Partial<BirdleSave['before']>): BirdleSave => BIRDLE_SAVE.parse({ days, before });

describe('Birdle’s days, read back', () => {
  it('keeps only real days and results', () => {
    const s = BIRDLE_SAVE.parse({
      days: {
        '2026-12-13': won(3),
        '2026-12-14': { won: true, tries: 9 },
        '2026-12-15': { won: false, tries: 2 },
        '2026-12-16': { won: true, guesses: ['CRANE'] },
        'not-a-day': won(1),
        '2026-12-17': { won: true, tries: 4 },
        '2026-12-18': 'junk',
      },
    });
    expect(s.days).toEqual({ '2026-12-13': won(3), '2026-12-17': { won: true, tries: 4 } });
    expect(BIRDLE_SAVE.parse(null)).toEqual({ days: {}, before: { played: 0, won: 0, tries: [0, 0, 0, 0, 0, 0], bestStreak: 0, streak: 0, lastDay: null } });
  });

  it('keeps the guesses of the newest days only, so a save stays small', () => {
    const days: Record<string, DayResult> = {};
    const start = Date.UTC(2027, 0, 1);
    for (let i = 0; i < GUESSES_KEPT + 50; i++) days[new Date(start + i * 86400000).toISOString().slice(0, 10)] = won(4);
    const s = BIRDLE_SAVE.parse({ days });
    const order = Object.keys(s.days).sort();
    expect(s.days[order[0]!]).toEqual({ won: true, tries: 4 });
    expect(s.days[order.at(-1)!]!.guesses).toHaveLength(4);
    expect(Object.values(s.days).filter((d) => d.guesses).length).toBe(GUESSES_KEPT);
    expect(JSON.stringify(s).length).toBeLessThan(200_000);
  });
});

describe('two copies of Birdle’s days', () => {
  it('keep the first result of a day, whichever way round', () => {
    expect(firstResult(won(2, 500), lost(100))).toEqual(lost(100));
    expect(firstResult(lost(100), won(2, 500))).toEqual(lost(100));
    // Without times: the same pick either way.
    expect(firstResult(won(4), won(2))).toEqual(won(2));
    expect(firstResult(won(2), won(4))).toEqual(won(2));
  });

  it('never lose a day, and the stats never go down', () => {
    const rnd = random(11);
    const day = (i: number) => `2026-12-${String(13 + i).padStart(2, '0')}`;
    for (let n = 0; n < 200; n++) {
      const make = () => {
        const days: Record<string, DayResult> = {};
        for (let i = 0; i < 15; i++) if (rnd() < 0.5) days[day(i)] = rnd() < 0.7 ? won(1 + Math.floor(rnd() * 6), rnd() < 0.5 ? 1 + Math.floor(rnd() * 1e6) : undefined) : lost();
        return save(days, rnd() < 0.3 ? { played: Math.floor(rnd() * 20), won: Math.floor(rnd() * 10), bestStreak: Math.floor(rnd() * 5), streak: 2, lastDay: '2026-12-12' } : undefined);
      };
      const a = make();
      const b = make();
      const ab = BIRDLE_SAVE.merge(a, b);
      expect(BIRDLE_SAVE.merge(b, a)).toEqual(ab);
      expect(BIRDLE_SAVE.parse(JSON.parse(JSON.stringify(ab)))).toEqual(ab);
      for (const x of [a, b]) {
        for (const d of Object.keys(x.days)) expect(ab.days).toHaveProperty(d);
        const [sx, sab] = [statsOf(x), statsOf(ab)];
        expect(sab.played).toBeGreaterThanOrEqual(sx.played);
        expect(sab.bestStreak).toBeGreaterThanOrEqual(sx.bestStreak);
      }
    }
  });

  it('put a streak together from both phones', () => {
    const one = save({ '2026-12-13': won(3), '2026-12-15': won(2) });
    const two = save({ '2026-12-14': won(4) });
    expect(statsOf(one)).toMatchObject({ streak: 1, bestStreak: 1 });
    const both = statsOf(BIRDLE_SAVE.merge(one, two));
    expect(both).toEqual({ played: 3, won: 3, streak: 3, bestStreak: 3, lastDay: '2026-12-15', tries: [0, 1, 1, 1, 0, 0] });
  });
});

describe('Birdle on the phone', () => {
  it('counts the stats as before', () => {
    noteSignedIn(ANN);
    let s = finishDay('2026-12-13', ['crane', 'cater'], 'cater');
    expect(s).toMatchObject({ played: 1, won: 1, streak: 1, tries: [0, 1, 0, 0, 0, 0] });
    s = finishDay('2026-12-14', ['cater'], 'cater');
    expect(s).toMatchObject({ played: 2, streak: 2, bestStreak: 2 });
    // The first result of a day stays.
    expect(finishDay('2026-12-14', Array(6).fill('crane'), 'cater')).toEqual(s);
    s = finishDay('2026-12-15', Array(6).fill('crane'), 'cater');
    expect(s).toMatchObject({ played: 3, won: 2, streak: 0, bestStreak: 2 });
    expect(currentStreak(s, '2026-12-16')).toBe(0);
    expect(syncOf(`games:birdle:v1:days@${ANN.id}`)).toMatchObject({ dirty: true });
  });

  it('gives each person their own word to play on a shared phone', () => {
    noteSignedIn(ANN);
    saveDay('2026-12-19', { guesses: ['crane'], result: 'playing', started: 5 });
    finishDay('2026-12-18', ['cater'], 'cater');
    noteSignedIn(BEN);
    expect(loadDay('2026-12-19')).toEqual({ guesses: [], result: 'playing' });
    expect(loadDay('2026-12-18')).toEqual({ guesses: [], result: 'playing' });
    expect(loadStats().played).toBe(0);
    noteSignedIn(ANN);
    expect(loadDay('2026-12-19')).toEqual({ guesses: ['crane'], result: 'playing', started: 5 });
    expect(loadDay('2026-12-18')).toEqual({ guesses: ['cater'], result: 'won', queued: true });
  });

  it('shows a word finished on another phone as finished, and doesn’t send it again', () => {
    noteSignedIn(ANN);
    // As if the account's copy came in from Ann's other phone.
    localStorage.setItem(`games:birdle:v1:days@${ANN.id}`, JSON.stringify(save({ '2026-12-19': won(3, 1000) })));
    expect(loadDay('2026-12-19')).toEqual({ guesses: ['crane', 'crane', 'crane'], result: 'won', queued: true });
    expect(loadStats()).toMatchObject({ played: 1, won: 1, streak: 1 });
  });

  it('keeps a finished day in the days, not as a board in progress', () => {
    noteSignedIn(ANN);
    saveDay('2026-12-19', { guesses: ['crane'], result: 'playing' });
    saveDay('2026-12-19', { guesses: ['crane', 'cater'], result: 'won', queued: true });
    expect(localStorage.getItem(`games:birdle:v1:day:2026-12-19@${ANN.id}`)).toBeNull();
    expect(loadDay('2026-12-19')).toEqual({ guesses: ['crane', 'cater'], result: 'won', queued: true });
  });

  it('turns what it kept before into the guest’s days, for whoever signs in next, with the same stats', () => {
    localStorage.setItem('games:birdle:v1:stats', JSON.stringify({ played: 10, won: 8, streak: 3, bestStreak: 5, lastDay: '2026-12-17', tries: [0, 1, 3, 2, 1, 1] }));
    localStorage.setItem('games:birdle:v1:day:2026-12-16', JSON.stringify({ guesses: ['crane', 'cater'], result: 'won', queued: true }));
    localStorage.setItem('games:birdle:v1:day:2026-12-17', JSON.stringify({ guesses: ['crane', 'slate', 'cater'], result: 'won' }));
    localStorage.setItem('games:birdle:v1:day:2026-12-18', JSON.stringify({ guesses: ['crane'], result: 'playing', started: 9 }));
    noteSignedIn(ANN);
    const s = loadStats();
    expect(s).toEqual({ played: 10, won: 8, streak: 3, bestStreak: 5, lastDay: '2026-12-17', tries: [0, 1, 3, 2, 1, 1] });
    // The streak carries on from the old one.
    expect(finishDay('2026-12-18', ['cater'], 'cater')).toMatchObject({ played: 11, streak: 4, bestStreak: 5 });
    // A day the leaderboards never got is waiting for them now; one they had isn't sent again.
    expect(unsentResults().map((r) => r.day)).toEqual(['2026-12-17']);
    for (const key of ['stats', 'day:2026-12-16', 'day:2026-12-17', 'days']) expect(localStorage.getItem(`games:birdle:v1:${key}`)).toBeNull();
    expect(syncOf(`games:birdle:v1:days@${ANN.id}`)).toMatchObject({ dirty: true });
  });

  it('gives the guest’s word in progress to the next person who signs in', () => {
    localStorage.setItem('games:birdle:v1:day:2026-12-19', JSON.stringify({ guesses: ['crane'], result: 'playing', started: 9 }));
    noteSignedIn(BEN);
    expect(loadDay('2026-12-19')).toEqual({ guesses: ['crane'], result: 'playing', started: 9 });
    expect(localStorage.getItem('games:birdle:v1:day:2026-12-19')).toBeNull();
  });
});

describe('Birdle’s days in the account', () => {
  it('put two phones’ days together', async () => {
    const { db } = testDb();
    const now = new Date('2026-12-19T18:00:00Z');
    const one = save({ '2026-12-13': won(3, 100), '2026-12-14': lost(200) });
    const two = save({ '2026-12-14': won(2, 300), '2026-12-15': won(4, 400) });
    expect(await saveCopy(db, ANN.id, 'birdle-days', 0, one, now)).toEqual({ data: one, rev: 1 });
    const got = await saveCopy(db, ANN.id, 'birdle-days', 0, two, now);
    expect(got!.rev).toBe(2);
    expect(got!.data).toEqual(save({ '2026-12-13': won(3, 100), '2026-12-14': lost(200), '2026-12-15': won(4, 400) }));
  });

  it('put two phones’ Waddles progress together', async () => {
    const { db } = testDb();
    const now = new Date('2026-12-19T18:00:00Z');
    await saveCopy(db, ANN.id, 'waddle-progress', 0, { level: 9, best: { 'level:2': 50 } }, now);
    expect((await saveCopy(db, ANN.id, 'waddle-progress', 0, { level: 4, best: { 'level:2': 35 } }, now))!.data).toEqual({ level: 9, best: { 'level:2': 35 }, wipe: LATEST_WIPE });
  });
});

describe('games against the computer on a shared phone', () => {
  it('are each person’s own in Tack; a game against a friend is the phone’s', () => {
    noteSignedIn(ANN);
    saveLocal('classic', 'hard', { ...freshLocal('O'), moves: [4] });
    saveLocal('classic', 'friend', { ...freshLocal(null), moves: [0] });
    noteSignedIn(BEN);
    expect(loadLocal('classic', 'hard')).toBeNull();
    expect(loadLocal('classic', 'friend')?.moves).toEqual([0]);
    noteSignedIn(ANN);
    expect(loadLocal('classic', 'hard')?.moves).toEqual([4]);
  });

  it('started signed out go to the next person who signs in, if they have none', () => {
    noteSignedIn(null);
    saveLocal('ultimate', 'easy', { ...freshLocal('X'), moves: [1, 2] });
    noteSignedIn(BEN);
    expect(loadLocal('ultimate', 'easy')?.moves).toEqual([1, 2]);
    expect(localStorage.getItem('games:tack:v1:local:ultimate:easy')).toBeNull();
  });

  it('are each person’s own in Emberwild', () => {
    noteSignedIn(ANN);
    const game = { not: 'a game' };
    localStorage.setItem(`games:ember:v1:game@${ANN.id}`, JSON.stringify(game));
    saveEmber(null);
    expect(localStorage.getItem(`games:ember:v1:game@${ANN.id}`)).toBeNull();
    localStorage.setItem('games:ember:v1:game', JSON.stringify(game));
    noteSignedIn(BEN);
    loadEmber();
    // Ben had none, so the guest's is his now.
    expect(localStorage.getItem(`games:ember:v1:game@${BEN.id}`)).toBe(JSON.stringify(game));
    expect(localStorage.getItem('games:ember:v1:game')).toBeNull();
  });
});
