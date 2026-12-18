// Beacon's rules, and what it keeps on the phone.
import { describe, expect, it } from 'vitest';
import {
  KIND_INFO,
  SPAWN_R,
  TOWER_R,
  UPGRADES,
  UPGRADE_IDS,
  autoplay,
  buyCheapest,
  costOf,
  flare,
  flareReady,
  fmt,
  isUnlocked,
  newRun,
  noLevels,
  recordBonus,
  sparksOf,
  statsFor,
  step,
  tick,
  waveRoster,
  makeRng,
  type Levels,
} from '../shared/beacon/rules';
import { affordable, bank, buy, cleanSave, freshSave } from '../src/games/beacon/storage';

const levelsWith = (patch: Partial<Levels>): Levels => ({ ...noLevels(), ...patch });

describe('Beacon: upgrades', () => {
  it('costs more each level and stops at the top', () => {
    for (const id of UPGRADE_IDS) {
      const u = UPGRADES[id];
      expect(costOf(id, 0)).toBe(u.cost);
      expect(costOf(id, 1)!).toBeGreaterThan(costOf(id, 0)!);
      expect(costOf(id, u.max - 1)).not.toBeNull();
      expect(costOf(id, u.max)).toBeNull();
      expect(u.effect(0)).toBeTruthy();
    }
  });

  it('opens some upgrades only once you reach a wave', () => {
    expect(isUnlocked('power', 0)).toBe(true);
    expect(isUnlocked('split', 7)).toBe(false);
    expect(isUnlocked('split', 8)).toBe(true);
  });

  it('makes the beacon stronger', () => {
    const base = statsFor(noLevels());
    const up = statsFor(levelsWith({ power: 5, speed: 5, reach: 5, split: 2, walls: 5, mend: 5, shell: 5, flare: 5, bounty: 5, luck: 5 }));
    expect(up.damage).toBeGreaterThan(base.damage);
    expect(up.fireRate).toBeGreaterThan(base.fireRate);
    expect(up.range).toBeGreaterThan(base.range);
    expect(up.bolts).toBe(3);
    expect(up.maxHp).toBeGreaterThan(base.maxHp);
    expect(up.regen).toBeGreaterThan(0);
    expect(up.armor).toBeGreaterThan(0);
    expect(up.flareEvery).toBeLessThan(base.flareEvery);
    expect(up.bounty).toBeGreaterThan(base.bounty);
    // Shades always start out of reach, even at the top level of Reach and Flare.
    const top = statsFor(levelsWith({ reach: UPGRADES.reach.max, flare: UPGRADES.flare.max }));
    expect(top.range).toBeLessThan(SPAWN_R);
    expect(top.flareRadius).toBeLessThan(SPAWN_R);
  });

  it('shortens big numbers', () => {
    expect(fmt(950)).toBe('950');
    expect(fmt(12_400)).toBe('12.4K');
    expect(fmt(3_100_000)).toBe('3.1M');
    expect(fmt(250_000)).toBe('250K');
  });
});

describe('Beacon: a run', () => {
  it('sends harder waves, with new kinds of shade and a Leviathan every tenth', () => {
    const rng = makeRng(1);
    expect(new Set(waveRoster(1, rng))).toEqual(new Set(['wisp']));
    expect(waveRoster(10, makeRng(2))).toContain('boss');
    expect(waveRoster(9, makeRng(2))).not.toContain('boss');
    const later = new Set(Array.from({ length: 5 }, (_, i) => waveRoster(12, makeRng(i))).flat());
    for (const k of ['wisp', 'dart', 'brute', 'spitter', 'swarm'] as const) expect(later).toContain(k);
    expect(waveRoster(20, makeRng(3)).length).toBeGreaterThan(waveRoster(2, makeRng(3)).length);
  });

  it('plays the same from the same seed and upgrades', () => {
    const a = autoplay(levelsWith({ power: 3 }), 42);
    const b = autoplay(levelsWith({ power: 3 }), 42);
    expect(a.wave).toBe(b.wave);
    expect(a.t).toBe(b.t);
    expect(a.sparks).toBe(b.sparks);
  });

  it('shoots the shades that come in reach, and they drop sparks', () => {
    const run = newRun(noLevels(), 5);
    let kills = 0;
    for (let i = 0; i < 60 * 30 && !run.over; i++) {
      run.events.length = 0;
      tick(run);
      kills += run.events.filter((e) => e.type === 'kill').length;
    }
    expect(kills).toBeGreaterThan(3);
    expect(run.sparks).toBeGreaterThan(3);
    expect(run.wave).toBeGreaterThanOrEqual(2);
  });

  it('goes out in the end without upgrades, in the first few waves', () => {
    const run = autoplay(noLevels(), 7);
    expect(run.over).toBe(true);
    expect(run.hp).toBe(0);
    expect(run.wave).toBeGreaterThanOrEqual(3);
    expect(run.wave).toBeLessThanOrEqual(8);
    expect(sparksOf(run)).toBeGreaterThan(20);
  });

  it('lets Flare blast the shades near the rock, then charge again', () => {
    const run = newRun(noLevels(), 9);
    expect(flareReady(run)).toBe(false);
    run.flareCool = 0;
    // A wisp right next to the rock.
    run.shades.push({ id: 999, kind: 'wisp', x: TOWER_R + 20, y: 0, hp: 5, maxHp: 5, speed: 0, dmg: 1, sparks: 1, r: 11, cool: 1, hitAgo: 9 });
    expect(flare(run)).toBe(true);
    expect(run.shades.find((s) => s.id === 999)).toBeUndefined();
    expect(run.kills).toBe(1);
    expect(flareReady(run)).toBe(false);
    expect(flare(run)).toBe(false);
    for (let s = 0; s < run.stats.flareEvery + 1 && !run.over; s += 1) step(run, 1);
    expect(run.flareCool).toBe(0);
  });

  it('takes less from each hit with Shell', () => {
    const hitFor = (shell: number) => {
      const run = newRun(levelsWith({ shell }), 3);
      run.queue = [];
      run.shades = [{ id: 1, kind: 'brute', x: TOWER_R + KIND_INFO.brute.r, y: 0, hp: 1e9, maxHp: 1e9, speed: 0, dmg: 20, sparks: 0, r: KIND_INFO.brute.r, cool: 0, hitAgo: 9 }];
      run.fireCool = 99;
      const before = run.hp;
      tick(run);
      return before - run.hp;
    };
    expect(hitFor(10)).toBeLessThan(hitFor(0));
    expect(hitFor(0)).toBeCloseTo(20, 5);
  });

  it('gets further, run after run, by spending sparks between runs', () => {
    const levels = noLevels();
    let sparks = 0;
    let best = 0;
    const waves: number[] = [];
    for (let i = 1; i <= 12; i++) {
      const run = autoplay(levels, i * 101, 900);
      waves.push(run.wave);
      sparks += sparksOf(run) + recordBonus(best, run.wave);
      best = Math.max(best, run.wave);
      sparks = buyCheapest(levels, sparks, best);
    }
    expect(Math.max(...waves.slice(-3))).toBeGreaterThan(waves[0]! + 4);
  }, 60_000);

  it('gives a bonus for each wave past your best', () => {
    expect(recordBonus(5, 5)).toBe(0);
    expect(recordBonus(5, 4)).toBe(0);
    expect(recordBonus(5, 7)).toBe(5 * 6 + 5 * 7);
  });
});

describe('Beacon: on the phone', () => {
  it('buys a level only when it’s open and affordable', () => {
    const save = { ...freshSave(), sparks: 10 };
    const after = buy(save, 'power')!;
    expect(after.levels.power).toBe(1);
    expect(after.sparks).toBe(10 - costOf('power', 0)!);
    expect(buy({ ...save, sparks: 1 }, 'power')).toBeNull();
    expect(buy({ ...save, sparks: 1e9 }, 'split')).toBeNull();
    expect(buy({ ...save, sparks: 1e9, bestWave: 8 }, 'split')!.levels.split).toBe(1);
    const top = { ...save, sparks: 1e12, levels: levelsWith({ split: UPGRADES.split.max }), bestWave: 99 };
    expect(buy(top, 'split')).toBeNull();
    expect(affordable({ ...freshSave(), sparks: 0 })).toBe(0);
    expect(affordable({ ...freshSave(), sparks: 10 })).toBeGreaterThan(0);
  });

  it('banks sparks as a run goes, without counting any twice', () => {
    let save = freshSave();
    save = bank(save, 12.7, 0, 3);
    expect(save.sparks).toBe(12);
    save = bank(save, 20.2, 12, 4);
    expect(save.sparks).toBe(20);
    expect(save.earned).toBe(20);
    expect(save.bestWave).toBe(4);
    save = bank(save, 20.9, 20, 2);
    expect(save.sparks).toBe(20);
    expect(save.bestWave).toBe(4);
  });

  it('puts right a save that’s been tampered with or is from nowhere', () => {
    expect(cleanSave(null)).toEqual(freshSave());
    const odd = cleanSave({ sparks: -5, levels: { power: 9999, speed: 'x', bogus: 3 }, bestWave: 3.7, speed: 9, sound: 'yes' });
    expect(odd.sparks).toBe(0);
    expect(odd.levels.power).toBe(UPGRADES.power.max);
    expect(odd.levels.speed).toBe(0);
    expect(odd).not.toHaveProperty('levels.bogus');
    expect(odd.bestWave).toBe(3);
    expect(odd.speed).toBe(1);
    expect(odd.sound).toBe(true);
  });
});
