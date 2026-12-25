// Beacon's account save: reading one back, putting two together without going
// backwards, and keeping it through localSave on a phone's storage.
import { noteSignedIn, slotKey, type KV } from '@webecke/sdk/offline';
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../shared/beacon/campaign';
import { GEAR, GEAR_IDS, SLOT_IDS, cleanLoadout, freshGear, slotCount } from '../shared/beacon/gear';
import { UPGRADE_IDS, UPGRADES } from '../shared/beacon/rules';
import { BEACON_SAVE, SPEEDS, freshSave, type Save } from '../shared/beacon/save';
import { SAVE_KEYS } from '../shared/saves';
import { localSave, type SaveDeps } from '../src/saves';
import { beaconSave } from '../src/games/beacon/storage';

const { parse, merge } = BEACON_SAVE;
const KEY = SAVE_KEYS.beacon;

function memory(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

/** A phone's storage and no signal, so nothing leaves it. */
function phone() {
  const kv = memory();
  const deps: Partial<SaveDeps> = { kv: () => kv, fetch: (async () => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch };
  return { kv, deps };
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

/** A random save, as one might be kept after some play. */
function randomSave(rnd: () => number): Save {
  const int = (n: number) => Math.floor(rnd() * (n + 1));
  const gear = freshGear();
  for (const id of GEAR_IDS) if (rnd() < 0.4) gear[id] = int(GEAR[id].max);
  const slots = SLOT_IDS.filter(() => rnd() < 0.5);
  const owned = GEAR_IDS.filter((id) => gear[id] > 0);
  const pick = () => owned.filter(() => rnd() < 0.5);
  return parse({
    sparks: int(5000),
    levels: Object.fromEntries(UPGRADE_IDS.map((id) => [id, int(UPGRADES[id].max)])),
    gear,
    slots,
    loadout: { lens: owned[int(owned.length - 1)], abilities: pick(), augments: pick() },
    stars: LEVELS.map(() => int(3)),
    bestWave: int(80),
    runs: int(200),
    earned: int(20000),
    speed: SPEEDS[int(2)],
    sound: rnd() < 0.5,
  });
}

describe('Beacon’s save: reading one back', () => {
  it('reads nothing, or junk, as a fresh save', () => {
    expect(parse(null)).toEqual(freshSave());
    expect(parse(undefined)).toEqual(freshSave());
    expect(parse('junk')).toEqual(freshSave());
    expect(parse(42)).toEqual(freshSave());
    expect(merge(freshSave(), freshSave())).toEqual(freshSave());
  });

  it('puts bad values right', () => {
    const s = parse({ sparks: -3, levels: { power: 'lots' }, gear: { bolt: -1, chain: 2.9 }, slots: ['augment2', 'nope', 7], stars: [9, 'x', 2], bestWave: Infinity, runs: NaN, earned: '5', speed: 7, sound: 1 });
    expect(s.sparks).toBe(0);
    expect(s.levels.power).toBe(0);
    expect(s.gear.bolt).toBe(1);
    expect(s.gear.chain).toBe(2);
    expect(s.slots).toEqual(['augment2']);
    expect(s.stars.slice(0, 3)).toEqual([3, 0, 2]);
    expect(s.stars.length).toBeGreaterThanOrEqual(LEVELS.length);
    expect(parse({ stars: Array.from({ length: 25 }, () => 2) }).stars).toHaveLength(25);
    expect(parse({ stars: Array.from({ length: 25 }, () => 2) }).stars[24]).toBe(2);
    expect([s.bestWave, s.runs, s.earned, s.speed, s.sound]).toEqual([0, 0, 0, 1, true]);
  });

  it('gives an old save its charm sparks back, and only the once', () => {
    const old = parse({ sparks: 10, gear: { bolt: 1, flare: 1, net: 1 }, slots: ['charm3'] });
    expect(old.sparks).toBe(50);
    expect(old.slots).toEqual(['augment3']);
    expect(parse(JSON.parse(JSON.stringify(old)))).toEqual(old);
  });

  it('reads back what it kept, the same', () => {
    const rnd = seeded(7);
    for (let i = 0; i < 100; i++) {
      const s = randomSave(rnd);
      expect(parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
    }
  });
});

describe('Beacon’s save: putting two together', () => {
  it('never goes backwards on anything that counts', () => {
    const rnd = seeded(2026);
    for (let i = 0; i < 300; i++) {
      const [a, b] = [randomSave(rnd), randomSave(rnd)];
      const m = merge(a, b);
      expect(m.sparks).toBe(Math.max(a.sparks, b.sparks));
      for (const id of UPGRADE_IDS) expect(m.levels[id]).toBeGreaterThanOrEqual(Math.max(a.levels[id], b.levels[id]));
      for (const id of GEAR_IDS) expect(m.gear[id]).toBeGreaterThanOrEqual(Math.max(a.gear[id], b.gear[id]));
      for (const id of [...a.slots, ...b.slots]) expect(m.slots).toContain(id);
      LEVELS.forEach((_, n) => expect(m.stars[n]).toBeGreaterThanOrEqual(Math.max(a.stars[n]!, b.stars[n]!)));
      expect(m.bestWave).toBe(Math.max(a.bestWave, b.bestWave));
      expect(m.runs).toBe(Math.max(a.runs, b.runs));
      expect(m.earned).toBe(Math.max(a.earned, b.earned));
      // What it makes is a save as it would be read back.
      expect(parse(JSON.parse(JSON.stringify(m)))).toEqual(m);
    }
  });

  it('keeps this phone’s settings and loadout, checked against what’s owned', () => {
    const a = parse({ speed: 3, sound: false, slots: ['augment2', 'augment3'], gear: { sentry: 2, halo: 1, mines: 1 }, loadout: { lens: 'bolt', abilities: ['flare'], augments: ['sentry', 'halo', 'mines'] } });
    const b = parse({ speed: 2, sound: true, gear: { frost: 1, sentry: 1 }, loadout: { lens: 'frost', abilities: [], augments: ['sentry'] } });
    const m = merge(a, b);
    expect([m.speed, m.sound]).toEqual([2, true]);
    expect(m.loadout).toEqual({ lens: 'frost', abilities: [], augments: ['sentry'] });
    expect(m.slots).toEqual(['augment2', 'augment3']);
    expect(m.gear.sentry).toBe(2);
    // b's loadout never holds more than the slots allow.
    const rnd = seeded(5);
    for (let i = 0; i < 100; i++) {
      const [x, y] = [randomSave(rnd), randomSave(rnd)];
      const got = merge(x, y);
      expect(got.loadout).toEqual(cleanLoadout(y.loadout, got.gear, got.slots));
      expect(got.loadout.augments.length).toBeLessThanOrEqual(slotCount(got.slots).augment);
    }
  });
});

describe('Beacon’s save on a phone', () => {
  it('keeps a save and reads it back through localSave', () => {
    const p = phone();
    const save = localSave('beacon', BEACON_SAVE, p.deps);
    expect(save.load()).toEqual(freshSave());
    const s = randomSave(seeded(1));
    save.store(s);
    expect(p.kv.getItem(KEY)).not.toBeNull();
    expect(localSave('beacon', BEACON_SAVE, p.deps).load()).toEqual(s);
  });

  it('still reads a save kept before account saves, as the guest’s, and hands it to whoever signs in', () => {
    const p = phone();
    p.kv.setItem(KEY, JSON.stringify({ sparks: 120, levels: { power: 4 }, bestWave: 9, runs: 5, earned: 300, speed: 2, sound: false }));
    expect(beaconSave(p.deps).load()).toMatchObject({ sparks: 120, bestWave: 9, speed: 2 });
    noteSignedIn({ id: 'dev:ann@example.com', name: 'Ann', picture: null }, p.kv);
    expect(beaconSave(p.deps).load()).toMatchObject({ sparks: 120, bestWave: 9, speed: 2 });
    expect(p.kv.getItem(KEY)).toBeNull();
    expect(p.kv.getItem(slotKey(KEY, 'dev:ann@example.com'))).not.toBeNull();
  });

  it('writes the charm refund back the first time, so it’s given once', () => {
    const p = phone();
    p.kv.setItem(KEY, JSON.stringify({ sparks: 10, gear: { bolt: 1, flare: 1, net: 1 } }));
    const s = beaconSave(p.deps);
    expect(s.load().sparks).toBe(50);
    expect(JSON.parse(p.kv.getItem(KEY)!).gear).not.toHaveProperty('net');
    // Spend it all; the refund doesn't come back.
    s.write({ ...s.load(), sparks: 0 });
    expect(beaconSave(p.deps).load().sparks).toBe(0);
  });
});
