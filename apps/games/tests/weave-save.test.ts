// Spellweave's account save (stars and best score per level): reading it back, putting
// two together without going backwards, and keeping it through localSave.
import { noteSignedIn, slotKey, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT } from '../shared/weave-levels';
import { WEAVE_SAVE, emptyProgress, type Progress } from '../shared/weave-save';
import { SAVE_KEYS } from '../shared/saves';
import { localSave, type SaveDeps } from '../src/saves';
import { parseProgress, withWin } from '../src/games/weave/progress';

const { parse, merge } = WEAVE_SAVE;
const KEY = SAVE_KEYS.weave;

function memory(): KV {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomProgress(rnd: () => number): Progress {
  const n = Math.floor(rnd() * (LEVEL_COUNT + 1));
  return { stars: Array.from({ length: n }, () => Math.floor(rnd() * 4)), best: Array.from({ length: Math.floor(rnd() * (LEVEL_COUNT + 1)) }, () => Math.floor(rnd() * 50_000)) };
}

describe('Spellweave’s save: reading it back', () => {
  it('reads nothing, or junk, as not played', () => {
    expect(parse(null)).toEqual(emptyProgress());
    expect(parse(undefined)).toEqual(emptyProgress());
    expect(parse('junk')).toEqual(emptyProgress());
    expect(parse(7)).toEqual(emptyProgress());
    expect(merge(emptyProgress(), emptyProgress())).toEqual(emptyProgress());
  });

  it('puts bad values right, and drops levels that don’t exist', () => {
    expect(parse({ stars: [3, 9, -1, 'x', 2.5], best: [100, -5, 1.5] })).toEqual({ stars: [3, 3, 0, 0, 0], best: [100, 0, 0] });
    expect(parse({ stars: Array(LEVEL_COUNT + 5).fill(1) }).stars).toHaveLength(LEVEL_COUNT + 5);
    expect(parse({ stars: Array(150).fill(2) }).stars).toHaveLength(150);
  });

  it('reads text the same way (parseProgress)', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('null')).toEqual(emptyProgress());
    expect(parseProgress(JSON.stringify({ stars: [2], best: [50] }))).toEqual({ stars: [2], best: [50] });
  });

  it('reads back what it kept, the same', () => {
    const rnd = seeded(11);
    for (let i = 0; i < 100; i++) {
      const p = parse(randomProgress(rnd));
      expect(parse(JSON.parse(JSON.stringify(p)))).toEqual(p);
    }
  });
});

describe('Spellweave’s save: putting two together', () => {
  it('keeps the most stars and the best score on each level', () => {
    expect(merge({ stars: [3, 1], best: [500, 90] }, { stars: [2, 2, 1], best: [700] })).toEqual({ stars: [3, 2, 1], best: [700, 90] });
  });

  it('never goes backwards', () => {
    const rnd = seeded(2026);
    for (let i = 0; i < 300; i++) {
      const [a, b] = [parse(randomProgress(rnd)), parse(randomProgress(rnd))];
      const m = merge(a, b);
      for (let n = 0; n < LEVEL_COUNT; n++) {
        expect(m.stars[n] ?? 0).toBe(Math.max(a.stars[n] ?? 0, b.stars[n] ?? 0));
        expect(m.best[n] ?? 0).toBe(Math.max(a.best[n] ?? 0, b.best[n] ?? 0));
      }
      expect(parse(JSON.parse(JSON.stringify(m)))).toEqual(m);
    }
  });
});

describe('Spellweave’s save on a phone', () => {
  it('keeps it through localSave, and hands an old phone’s to whoever signs in, merged with theirs', () => {
    const kv = memory();
    const deps: Partial<SaveDeps> = { kv: () => kv, fetch: (async () => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch };
    // Kept before account saves, under the same key: the guest's.
    kv.setItem(KEY, JSON.stringify({ stars: [3, 1], best: [900, 100] }));
    const save = localSave('weave', WEAVE_SAVE, deps);
    expect(save.load()).toEqual({ stars: [3, 1], best: [900, 100] });
    // Ann already has her own copy on this phone, further on but lower on level 1.
    kv.setItem(slotKey(KEY, 'dev:ann@example.com'), JSON.stringify({ stars: [1, 2, 3], best: [50, 200, 300] }));
    noteSignedIn({ id: 'dev:ann@example.com', name: 'Ann', picture: null }, kv);
    expect(save.load()).toEqual({ stars: [3, 2, 3], best: [900, 200, 300] });
    expect(kv.getItem(KEY)).toBeNull();
    const won = withWin(save.load(), 4, 2, 1234).progress;
    save.store(won);
    expect(localSave('weave', WEAVE_SAVE, deps).load()).toEqual({ stars: [3, 2, 3, 2], best: [900, 200, 300, 1234] });
  });
});
