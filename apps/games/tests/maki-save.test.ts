// Maki Loop's account save (shared/maki-save.ts): how far you've got and your best times,
// read back, put together without going backwards, and a trip through the phone and the account.
import type { WebeckeUser } from '@webecke/sdk';
import { noteSignedIn, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { makeRng } from '../shared/lowstar/tower';
import { MAX_LEVEL_REACHED } from '../shared/maki-board';
import { MAKI_SAVE, type MakiSave } from '../shared/maki-save';
import { SAVE_KEYS } from '../shared/saves';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { localSave, syncSaves, type SaveDeps } from '../src/saves';
import { testDb } from './d1';

const { parse, merge } = MAKI_SAVE;
const empty: MakiSave = { level: 1, best: {} };
const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;
const roundTrip = (x: unknown) => parse(JSON.parse(JSON.stringify(parse(x))));

describe('reading Maki Loop’s progress back', () => {
  it('starts at level 1 with no times for nothing or junk', () => {
    for (const raw of [null, undefined, 'junk', 5, [], { level: 'far', best: 'fast' }]) expect(parse(raw)).toEqual(empty);
    expect(merge(empty, empty)).toEqual(empty);
  });

  it('reads progress from before account saves as it was', () => {
    const old = { level: 14, best: { 'level:3': 41250, 'daily:2026-12-15': 98000 } };
    expect(parse(old)).toEqual(old);
    expect(roundTrip(old)).toEqual(old);
  });

  it('puts odd values right', () => {
    const raw = { level: 1e12, best: { a: -4, b: 0, c: 'quick', d: 1200, e: Infinity, constructor: 900, __proto__x: 5 } };
    expect(parse(raw)).toEqual({ level: MAX_LEVEL_REACHED, best: { d: 1200, constructor: 900, __proto__x: 5 } });
    expect(parse({ level: 0 }).level).toBe(1);
    expect(parse({ level: 7.8 }).level).toBe(7);
    expect(roundTrip(raw)).toEqual(parse(raw));
  });
});

describe('putting two copies of Maki Loop’s progress together', () => {
  it('keeps the furthest level and the fastest time on every round, for many random pairs', () => {
    const rng = makeRng(31);
    const copy = (): MakiSave => {
      const best: Record<string, number> = {};
      for (let i = Math.floor(rng() * 8); i > 0; i--) best[`level:${1 + Math.floor(rng() * 10)}`] = 1000 + Math.floor(rng() * 90000);
      return parse({ level: 1 + Math.floor(rng() * 30), best });
    };
    for (let i = 0; i < 300; i++) {
      const [a, b] = [copy(), copy()];
      for (const m of [merge(a, b), merge(b, a)]) {
        expect(m.level).toBe(Math.max(a.level, b.level));
        for (const x of [a, b]) for (const [k, ms] of Object.entries(x.best)) expect(m.best[k]).toBeLessThanOrEqual(ms);
        expect(Object.keys(m.best).sort()).toEqual([...new Set([...Object.keys(a.best), ...Object.keys(b.best)])].sort());
        expect(roundTrip(m)).toEqual(m);
      }
    }
  });

  it('merges a round named after something every object has as a time', () => {
    const a = parse({ level: 2, best: { constructor: 900 } });
    expect(merge(a, parse({ level: 1, best: { constructor: 700 } })).best.constructor).toBe(700);
    expect(merge(empty, a).best.constructor).toBe(900);
  });
});

describe('Maki Loop on the phone and in the account', () => {
  it('keeps a guest’s progress from before, hands it to whoever signs in, and gives it to their other phone', async () => {
    const { db } = testDb();
    const env = { DB: db } as unknown as Env;
    const phone = () => {
      const data = new Map<string, string>();
      const kv: KV = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
      const deps: Partial<SaveDeps> = {
        kv: () => kv,
        fetch: (async (input: RequestInfo | URL, init?: RequestInit) => routeApi(new Request(`https://games.webecke.dev${String(input)}`, init), env, ann, new Date())) as typeof fetch,
      };
      return { kv, deps };
    };
    const old = { level: 9, best: { 'level:1': 30000, 'level:2': 45000 } };
    const one = phone();
    one.kv.setItem(SAVE_KEYS.maki, JSON.stringify(old));
    const save = localSave('maki', MAKI_SAVE, one.deps);
    expect(save.load()).toEqual(old);

    noteSignedIn(ann, one.kv);
    expect(save.load()).toEqual(old);
    expect(await syncSaves(one.deps)).toBe('done');

    // Ann's other phone had played on its own, signed in, before it heard from the account.
    const two = phone();
    noteSignedIn(ann, two.kv);
    localSave('maki', MAKI_SAVE, two.deps).store({ level: 4, best: { 'level:1': 25000, 'level:3': 50000 } });
    expect(await syncSaves(two.deps)).toBe('done');
    const both = { level: 9, best: { 'level:1': 25000, 'level:2': 45000, 'level:3': 50000 } };
    expect(localSave('maki', MAKI_SAVE, two.deps).load()).toEqual(both);
    expect(await syncSaves(one.deps)).toBe('done');
    expect(save.load()).toEqual(both);
  });
});
