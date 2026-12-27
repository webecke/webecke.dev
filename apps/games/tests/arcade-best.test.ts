// The arcade games' personal best as an account save (shared/arcade-best.ts): reading it
// back, putting two together, each person's own on a phone, and the leaderboard's best.
import { noteSignedIn } from '@webecke/sdk/offline';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ARCADE_BEST, BEST_SAVES, hasBest, type Best } from '../shared/arcade-best';
import { ARCADE_GAMES } from '../shared/arcade';
import { SAVE_KEYS } from '../shared/saves';
import { loadBest, raiseBest, saveIfBest } from '../src/games/arcade/storage';
import { saveCopy } from '../worker/saves';
import { testDb } from './d1';

const { parse, merge } = ARCADE_BEST;
const ANN = { id: 'dev:ann@example.com', name: 'Ann', picture: null };
const BEN = { id: 'dev:ben@example.com', name: 'Ben', picture: null };
const run = (score: number, reached = 1): Best => ({ score, reached });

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

describe('a best, read back', () => {
  it('is none for nothing, junk or a run that scored nothing', () => {
    for (const raw of [null, undefined, 'junk', 5, [], {}, { score: 0, reached: 4 }, { score: -3 }, { score: Number.NaN }, { score: '90' }]) expect(parse(raw)).toBeNull();
  });

  it('reads what the phone kept before, put right', () => {
    expect(parse({ score: 1200, reached: 7 })).toEqual(run(1200, 7));
    expect(parse({ score: 1200.7, reached: 'far', seconds: 40 })).toEqual(run(1200, 0));
  });
});

describe('two bests put together', () => {
  it('keep the higher score, then the further run', () => {
    expect(merge(run(500, 3), run(900, 1))).toEqual(run(900, 1));
    expect(merge(run(900, 1), run(500, 3))).toEqual(run(900, 1));
    expect(merge(run(900, 1), run(900, 4))).toEqual(run(900, 4));
    expect(merge(null, run(10))).toEqual(run(10));
    expect(merge(run(10), null)).toEqual(run(10));
    expect(merge(null, null)).toBeNull();
  });

  it('never go backwards, whichever way round', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let i = 0; i < 300; i++) {
      const a = rnd() < 0.2 ? null : run(1 + Math.floor(rnd() * 50), Math.floor(rnd() * 5));
      const b = rnd() < 0.2 ? null : run(1 + Math.floor(rnd() * 50), Math.floor(rnd() * 5));
      for (const m of [merge(a, b), merge(b, a)]) {
        for (const x of [a, b]) if (x) expect(m!.score).toBeGreaterThanOrEqual(x.score);
        expect(parse(JSON.parse(JSON.stringify(m)))).toEqual(m);
      }
      expect(merge(a, b)).toEqual(merge(b, a));
    }
  });
});

describe('which games have one', () => {
  it('is every arcade game but Spellweave, kept where it always was', () => {
    expect(ARCADE_GAMES.filter(hasBest)).toEqual(['dash', 'parry', 'slinger', 'tiles', 'buzzybee', 'puppatch', 'turkeytrot', 'conductor-meadow', 'conductor-mesa', 'conductor-harbor', 'conductor-spiral', 'conductor-central']);
    for (const [game, id] of Object.entries(BEST_SAVES)) expect(SAVE_KEYS[id]).toBe(`games:${game}:v1:best`);
  });
});

describe('a best on the phone', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    vi.stubGlobal('localStorage', new MemoryStorage());
    // No signal: what's kept for the account waits on the phone.
    vi.stubGlobal('fetch', async () => Promise.reject(new TypeError('Failed to fetch')));
  });

  it('is each person’s own on a shared phone', () => {
    noteSignedIn(ANN);
    expect(saveIfBest('dash', run(800, 5))).toBe(true);
    expect(saveIfBest('dash', run(600, 9))).toBe(false);
    noteSignedIn(BEN);
    expect(loadBest('dash')).toBeNull();
    expect(saveIfBest('dash', run(100))).toBe(true);
    noteSignedIn(ANN);
    expect(loadBest('dash')).toEqual(run(800, 5));
  });

  it('set before bests were kept per person goes to the next person who signs in', () => {
    localStorage.setItem('games:tiles:v1:best', JSON.stringify(run(450, 12)));
    noteSignedIn(ANN);
    expect(loadBest('tiles')).toEqual(run(450, 12));
    expect(localStorage.getItem('games:tiles:v1:best')).toBeNull();
    // Waiting to go to Ann's account.
    expect(JSON.parse(localStorage.getItem(`games:tiles:v1:best@${ANN.id}#sync`)!)).toMatchObject({ dirty: true });
  });

  it('takes the leaderboard’s best when it’s better, and never a worse one', () => {
    noteSignedIn(ANN);
    saveIfBest('parry', run(300, 4));
    raiseBest('parry', { score: 900, reached: 11, seconds: 80 } as Best);
    expect(loadBest('parry')).toEqual(run(900, 11));
    raiseBest('parry', run(200, 30));
    expect(loadBest('parry')).toEqual(run(900, 11));
    // And a run has to beat it to be a new best.
    expect(saveIfBest('parry', run(850))).toBe(false);
  });

  it('isn’t kept for Spellweave, which isn’t an arcade game any more', () => {
    expect(saveIfBest('weave', run(500))).toBe(false);
    expect(loadBest('weave')).toBeNull();
  });
});

describe('a best in the account', () => {
  it('keeps the better of two phones’ bests', async () => {
    const { db } = testDb();
    const now = new Date('2026-12-19T18:00:00Z');
    const first = await saveCopy(db, ANN.id, 'slinger-best', 0, run(700, 6), now);
    expect(first).toEqual({ data: run(700, 6), rev: 1 });
    // A second phone that never saw the account's: merged, not replaced.
    expect(await saveCopy(db, ANN.id, 'slinger-best', 0, run(400, 9), now)).toEqual({ data: run(700, 6), rev: 2 });
    expect(await saveCopy(db, ANN.id, 'slinger-best', 0, run(1000, 2), now)).toEqual({ data: run(1000, 2), rev: 3 });
  });
});
