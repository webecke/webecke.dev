// Lowstar's account save (shared/lowstar/account-save.ts): reading one back, putting two
// together without going backwards, and a trip through the phone and the account.
import type { WebeckeUser } from '@webecke/sdk';
import { noteSignedIn, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { LOWSTAR_SAVE, mergeLowstar } from '../shared/lowstar/account-save';
import { HEROES, HERO_BY_ID } from '../shared/lowstar/data';
import { MAX_TRINKETS, PULL_COST, emptySave, equip, finishFloor, levelCap, levelUp, mend, parseSave, promote, sell, setSlot, summon, type Save } from '../shared/lowstar/save';
import { FLOOR_COUNT, makeRng } from '../shared/lowstar/tower';
import { SAVE_KEYS } from '../shared/saves';
import type { Env } from '../worker/env';
import { routeApi } from '../worker/games';
import { localSave, syncSaves, type SaveDeps } from '../src/saves';
import { testDb } from './d1';

const { parse, merge } = LOWSTAR_SAVE;
const ann = { id: 'dev:ann@example.com', name: 'ann', email: 'ann@example.com', picture: null, groups: [], role: 'member' } as unknown as WebeckeUser;

/** A save played on from `from` for a while, at random. */
function play(from: Save, rng: () => number, moves: number): Save {
  let s = from;
  const ids = () => Object.keys(s.heroes);
  const anyHero = () => ids()[Math.floor(rng() * ids().length)]!;
  for (let i = 0; i < moves; i++) {
    const r = rng();
    if (r < 0.2) s = summon({ ...s, crystals: s.crystals + PULL_COST * 10 }, rng() < 0.5 ? 1 : 10, rng).save;
    else if (r < 0.45) {
      const floor = Math.max(1, Math.min(FLOOR_COUNT, s.best + 1 - Math.floor(rng() * 3)));
      const fallen = ids().filter(() => rng() < 0.2);
      s = finishFloor(s, floor, rng() < 0.75, fallen, rng).save;
    } else if (r < 0.6) s = levelUp({ ...s, gold: s.gold + 2000 }, anyHero(), 1 + Math.floor(rng() * 20));
    else if (r < 0.65) s = promote({ ...s, shards: s.shards + 200 }, anyHero());
    else if (r < 0.75 && s.trinkets.length) s = equip(s, anyHero(), rng() < 0.2 ? null : s.trinkets[Math.floor(rng() * s.trinkets.length)]!.id);
    else if (r < 0.8 && s.trinkets.length) s = sell(s, s.trinkets[Math.floor(rng() * s.trinkets.length)]!.id);
    else if (r < 0.9) s = setSlot(s, Math.floor(rng() * 4), rng() < 0.1 ? null : anyHero());
    else s = mend({ ...s, gold: s.gold + 1000 }, anyHero());
    // Spending: the currencies go down as well as up.
    if (rng() < 0.3) s = { ...s, crystals: Math.floor(s.crystals * rng()), gold: Math.floor(s.gold * rng()), shards: Math.floor(s.shards * rng()) };
  }
  return s;
}

/** Checks `m` is at least as good as `x` in everything that measures progress. */
function noWorse(m: Save, x: Save) {
  for (const k of ['crystals', 'gold', 'shards', 'best', 'pity5', 'pity4', 'pulls', 'fights'] as const) expect(m[k], k).toBeGreaterThanOrEqual(x[k]);
  for (const [id, o] of Object.entries(x.heroes)) {
    const h = m.heroes[id];
    expect(h, id).toBeDefined();
    expect(h!.stars).toBeGreaterThanOrEqual(o.stars);
    expect(h!.level).toBeGreaterThanOrEqual(o.level);
    expect(h!.echo).toBeGreaterThanOrEqual(o.echo);
    expect(h!.hurt).toBeLessThanOrEqual(o.hurt);
  }
  expect(m.trinkets.length).toBeGreaterThanOrEqual(x.trinkets.length);
}

/** Checks a save holds together: what parseSave would keep as it is. */
function sound(m: Save) {
  expect(parseSave(JSON.parse(JSON.stringify(m)))).toEqual(m);
  const ids = m.trinkets.map((t) => t.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(m.trinkets.length).toBeLessThanOrEqual(MAX_TRINKETS);
  for (const id of ids) expect(m.nextTrinket).toBeGreaterThan(id);
  const worn = Object.values(m.heroes).flatMap((o) => (o.trinket === null ? [] : [o.trinket]));
  expect(new Set(worn).size).toBe(worn.length);
  for (const t of worn) expect(ids).toContain(t);
  for (const [id, o] of Object.entries(m.heroes)) expect(o.level, id).toBeLessThanOrEqual(levelCap(o.stars));
}

describe('reading a Lowstar save back', () => {
  it('gives the starting save for nothing or junk', () => {
    const empty = emptySave();
    for (const raw of [null, undefined, 'junk', 42, [], {}, { v: 2, gold: 9 }, { v: 1, heroes: {} }]) expect(parse(raw)).toEqual(empty);
    expect(merge(empty, empty)).toEqual(empty);
  });

  it('reads a save from before account saves as it was', () => {
    const s = play(emptySave(), makeRng(3), 60);
    expect(parse(JSON.parse(JSON.stringify(s)))).toEqual(parseSave(JSON.parse(JSON.stringify(s))));
  });

  it('puts odd values right and drops what isn’t a hero', () => {
    const s = parse({
      v: 1,
      crystals: -5,
      gold: 'lots',
      shards: 12.7,
      heroes: { pip: { stars: 9, level: 999, echo: -1, trinket: 77, hurt: 2 }, constructor: { stars: 3 }, toString: {}, nobody: { stars: 1 } },
      squad: ['pip', 'constructor', 'pip', 'toString'],
      trinkets: [{ id: 4, kind: 'atk', tier: 9 }, { id: 4, kind: 'hp', tier: 1 }, { id: 'x', kind: 'atk' }, { id: 5, kind: 'laser', tier: 1 }],
      nextTrinket: 2,
      best: 500,
    });
    expect(Object.keys(s.heroes)).toEqual(['pip']);
    expect(s.heroes.pip).toEqual({ stars: 5, level: levelCap(5), echo: 0, trinket: null, hurt: 2 });
    expect(s.squad).toEqual(['pip', null, null, null]);
    expect(s.trinkets).toEqual([{ id: 4, kind: 'atk', tier: 5 }]);
    expect(s.nextTrinket).toBe(5);
    expect(s).toMatchObject({ crystals: 0, gold: 300, shards: 12, best: FLOOR_COUNT });
  });

  it('reads back what it wrote', () => {
    const rng = makeRng(11);
    for (let i = 0; i < 40; i++) {
      const s = parse(JSON.parse(JSON.stringify(play(emptySave(), rng, 1 + Math.floor(rng() * 80)))));
      expect(parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
    }
  });
});

describe('putting two Lowstar saves together', () => {
  it('never goes backwards, for many pairs played apart from the same start', () => {
    const rng = makeRng(2026);
    for (let i = 0; i < 150; i++) {
      const start = play(emptySave(), rng, Math.floor(rng() * 40));
      const a = parse(play(start, rng, 1 + Math.floor(rng() * 60)));
      const b = parse(play(i % 5 === 0 ? emptySave() : start, rng, 1 + Math.floor(rng() * 60)));
      for (const m of [merge(a, b), merge(b, a)]) {
        noWorse(m, a);
        noWorse(m, b);
        sound(m);
      }
      // Putting it together again changes nothing.
      expect(merge(merge(a, b), b)).toEqual(merge(a, b));
    }
  });

  it('keeps both trinkets when two phones found different ones under the same id', () => {
    const start = emptySave();
    const a = { ...start, trinkets: [{ id: 1, kind: 'atk' as const, tier: 2 }], nextTrinket: 2 };
    const b = { ...start, trinkets: [{ id: 1, kind: 'spd' as const, tier: 4 }], nextTrinket: 2 };
    const worn = equip(b, 'pip', 1);
    const m = merge(a, worn);
    expect(m.trinkets).toEqual([
      { id: 1, kind: 'atk', tier: 2 },
      { id: 2, kind: 'spd', tier: 4 },
    ]);
    expect(m.nextTrinket).toBe(3);
    // Pip still wears the speed one b put on, under its new id.
    expect(m.heroes.pip!.trinket).toBe(2);
    // The same trinket on both is kept once, and the same copy sent again adds nothing.
    expect(merge(a, a).trinkets).toHaveLength(1);
    expect(merge(m, worn)).toEqual(m);
  });

  it('wears b’s trinkets first, and a’s where they’re still free', () => {
    const base = { ...emptySave(), trinkets: [{ id: 1, kind: 'atk' as const, tier: 1 }, { id: 2, kind: 'hp' as const, tier: 1 }], nextTrinket: 3 };
    const a = equip(equip(base, 'pip', 1), 'bram', 2);
    const b = equip(base, 'wren', 1);
    const m = merge(a, b);
    expect(m.heroes.wren!.trinket).toBe(1);
    expect(m.heroes.pip!.trinket).toBeNull();
    expect(m.heroes.bram!.trinket).toBe(2);
  });

  it('takes b’s squad, and the hero at its best', () => {
    const a = parse({ ...emptySave(), heroes: { ...emptySave().heroes, pip: { stars: 2, level: 5, echo: 3, trinket: null, hurt: 3 } } });
    const b = setSlot(parse({ ...emptySave(), heroes: { ...emptySave().heroes, pip: { stars: 1, level: 20, echo: 1, trinket: null, hurt: 1 } } }), 0, 'nell');
    const m = merge(a, b);
    expect(m.heroes.pip).toEqual({ stars: 2, level: 20, echo: 3, trinket: null, hurt: 1 });
    expect(m.squad).toEqual(b.squad);
  });

  it('keeps every hero either has', () => {
    const extra = HEROES.find((h) => h.base === 5)!;
    const a = parse({ ...emptySave(), heroes: { ...emptySave().heroes, [extra.id]: { stars: extra.base, level: 1, echo: 0, trinket: null, hurt: 0 } } });
    expect(Object.keys(merge(emptySave(), a).heroes)).toContain(extra.id);
    expect(Object.keys(merge(a, emptySave()).heroes)).toContain(extra.id);
    expect(HERO_BY_ID[extra.id]).toBeDefined();
  });

  it('stays within the bag when the two together hold too many trinkets, keeping the worn and the best', () => {
    const many = (from: number, tier: number) => Array.from({ length: MAX_TRINKETS }, (_, i) => ({ id: from + i, kind: 'atk' as const, tier }));
    const a = equip({ ...emptySave(), trinkets: many(1, 1), nextTrinket: 41 }, 'pip', 1);
    const b = { ...emptySave(), trinkets: many(41, 3), nextTrinket: 81 };
    const m = mergeLowstar(a, b);
    expect(m.trinkets).toHaveLength(MAX_TRINKETS);
    expect(m.trinkets.some((t) => t.id === 1)).toBe(true);
    expect(m.heroes.pip!.trinket).toBe(1);
    expect(m.trinkets.filter((t) => t.tier === 3)).toHaveLength(MAX_TRINKETS - 1);
    sound(m);
  });
});

describe('Lowstar on the phone and in the account', () => {
  it('keeps a guest’s save from before, hands it to whoever signs in, and gives it to their other phone', async () => {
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
    const one = phone();
    // What a phone had under the old key, before saves had owners.
    const played = play(emptySave(), makeRng(5), 50);
    one.kv.setItem(SAVE_KEYS.lowstar, JSON.stringify(played));
    const save = localSave('lowstar', LOWSTAR_SAVE, one.deps);
    expect(save.load()).toEqual(parse(played));

    noteSignedIn(ann, one.kv);
    expect(save.load()).toEqual(parse(played));
    expect(one.kv.getItem(SAVE_KEYS.lowstar)).toBeNull();
    expect(await syncSaves(one.deps)).toBe('done');

    const two = phone();
    noteSignedIn(ann, two.kv);
    expect(await syncSaves(two.deps)).toBe('done');
    expect(localSave('lowstar', LOWSTAR_SAVE, two.deps).load()).toEqual(parse(played));
  });
});
