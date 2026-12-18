// Beacon's rules, its gear and campaign, and what it keeps on the phone.
import { describe, expect, it } from 'vitest';
import { LEVELS, clearedCount, levelOpen, starReward, starsFor } from '../shared/beacon/campaign';
import { GEAR, GEAR_IDS, SLOTS, cleanLoadout, equip, freshGear, freshLoadout, gearCost, isOpen, unequip, type GearLevels, type Loadout } from '../shared/beacon/gear';
import {
  HUSK_ARMOR,
  KIND_INFO,
  SPAWN_R,
  TOWER_R,
  UPGRADES,
  UPGRADE_IDS,
  abilityReady,
  autoplay,
  buyCheapest,
  costOf,
  damageTo,
  flare,
  fmt,
  isUnlocked,
  levelRoster,
  makeRng,
  newRun,
  noLevels,
  recordBonus,
  slotOf,
  sparksOf,
  statsFor,
  step,
  tick,
  useAbility as fireAbility,
  waveRoster,
  wavesOf,
  type Kind,
  type Levels,
  type Run,
  type RunOptions,
  type Shade,
} from '../shared/beacon/rules';
import { affordable, bank, buy, buyGear, buySlot, cleanSave, equipGear, freshSave, recordLevel } from '../src/games/beacon/storage';

const levelsWith = (patch: Partial<Levels>): Levels => ({ ...noLevels(), ...patch });
const gearWith = (patch: Partial<GearLevels>): GearLevels => ({ ...freshGear(), ...patch });

/** A run with nothing coming, for setting up a scene by hand. */
function emptyRun(opts: RunOptions = {}, levels = noLevels()): Run {
  const run = newRun(levels, 11, opts);
  run.queue = [];
  run.shades = [];
  run.events.length = 0;
  return run;
}

let ids = 1000;
/** A shade placed by hand: still unless given a speed. */
function shade(run: Run, kind: Kind, x: number, y = 0, patch: Partial<Shade> = {}): Shade {
  const info = KIND_INFO[kind];
  const s: Shade = { id: ids++, kind, x, y, hp: 1e6, maxHp: 1e6, speed: 0, dmg: info.dmg, sparks: 1, r: info.r, cool: 9, hitAgo: 9, ...patch };
  run.shades.push(s);
  return s;
}

const ticks = (run: Run, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 60) && !run.over; i++) {
    run.events.length = 0;
    tick(run);
  }
};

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
    // Focus (still called flare in saves) charges abilities faster and makes them stronger.
    expect(up.abilities[0]!.every).toBeLessThan(base.abilities[0]!.every);
    expect(up.abilities[0]!.power).toBeGreaterThan(base.abilities[0]!.power);
    expect(up.bounty).toBeGreaterThan(base.bounty);
    // Shades always start out of reach, even at the top level of Reach with an Eagle Eye.
    const top = statsFor(levelsWith({ reach: UPGRADES.reach.max }), gearWith({ eagle: GEAR.eagle.max }), { ...freshLoadout(), charms: ['eagle'] });
    expect(top.range).toBeLessThan(SPAWN_R);
  });

  it('shortens big numbers', () => {
    expect(fmt(950)).toBe('950');
    expect(fmt(12_400)).toBe('12.4K');
    expect(fmt(3_100_000)).toBe('3.1M');
    expect(fmt(250_000)).toBe('250K');
  });
});

describe('Beacon: gear and loadouts', () => {
  it('starts you with the Bolt lens and Flare, and prices the rest', () => {
    const g = freshGear();
    expect(g.bolt).toBe(1);
    expect(g.flare).toBe(1);
    expect(GEAR_IDS.filter((id) => g[id] > 0)).toEqual(['bolt', 'flare']);
    for (const id of GEAR_IDS) {
      const info = GEAR[id];
      if (info.price > 0) expect(gearCost(id, 0)).toBe(info.price);
      expect(gearCost(id, 1)!).toBeGreaterThan(0);
      expect(gearCost(id, 2)!).toBeGreaterThan(gearCost(id, 1)!);
      expect(gearCost(id, info.max)).toBeNull();
      expect(info.effect(1)).toBeTruthy();
      expect(info.good).toBeTruthy();
    }
  });

  it('opens gear after a campaign level or an Endless wave, whichever comes first', () => {
    const o = GEAR.chain.opens;
    expect(isOpen(o, o.level - 1, o.wave - 1)).toBe(false);
    expect(isOpen(o, o.level, 0)).toBe(true);
    expect(isOpen(o, 0, o.wave)).toBe(true);
  });

  it('fits a loadout to its slots', () => {
    const gear = gearWith({ chain: 1, storm: 1, tide: 1, net: 1, eagle: 1 });
    let l: Loadout = freshLoadout();
    // A lens takes the place of the one before.
    l = equip(l, 'chain', gear, [])!;
    expect(l.lens).toBe('chain');
    // Two ability slots to start, one charm slot.
    l = equip(l, 'storm', gear, [])!;
    expect(l.abilities).toEqual(['flare', 'storm']);
    expect(equip(l, 'tide', gear, [])).toBeNull();
    expect(equip(l, 'tide', gear, ['ability3'])!.abilities).toEqual(['flare', 'storm', 'tide']);
    l = equip(l, 'net', gear, [])!;
    expect(equip(l, 'eagle', gear, [])).toBeNull();
    expect(equip(l, 'eagle', gear, ['charm2'])!.charms).toEqual(['net', 'eagle']);
    // Gear you don't own doesn't go on.
    expect(equip(l, 'lance', gear, [])).toBeNull();
    // Taking something off frees its slot; the lens stays.
    expect(unequip(l, 'storm').abilities).toEqual(['flare']);
    expect(unequip(l, 'chain').lens).toBe('chain');
  });

  it('puts right a loadout with gear you don’t own or too much of it', () => {
    const gear = gearWith({ storm: 1 });
    const l = cleanLoadout({ lens: 'lance', abilities: ['storm', 'storm', 'tide', 'flare', 'bogus'], charms: ['net'] }, gear, []);
    expect(l.lens).toBe('bolt');
    expect(l.abilities).toEqual(['storm', 'flare']);
    expect(l.charms).toEqual([]);
    expect(cleanLoadout(null, freshGear(), [])).toEqual(freshLoadout());
  });

  it('gives the stats of the lens and charms you take', () => {
    const gear = gearWith({ chain: 3, frost: 1, ember: 1, eagle: 2, miser: 1 });
    const chain = statsFor(noLevels(), gear, { lens: 'chain', abilities: ['flare'], charms: [] });
    expect(chain.lens).toBe('chain');
    expect(chain.chainJumps).toBeGreaterThanOrEqual(2);
    expect(statsFor(noLevels(), gear, { lens: 'frost', abilities: [], charms: [] }).frostSlow).toBeGreaterThan(0);
    expect(statsFor(noLevels(), gear, { lens: 'ember', abilities: [], charms: [] }).emberBurn).toBeGreaterThan(0);
    const base = statsFor(noLevels());
    const eagle = statsFor(noLevels(), gear, { lens: 'bolt', abilities: [], charms: ['eagle'] });
    expect(eagle.range).toBeGreaterThan(base.range);
    expect(eagle.crit).toBeGreaterThan(base.crit);
    // Miser's Purse: more sparks, less health.
    const miser = statsFor(noLevels(), gear, { lens: 'bolt', abilities: [], charms: ['miser'] });
    expect(miser.bounty).toBeGreaterThan(base.bounty);
    expect(miser.maxHp).toBeLessThan(base.maxHp);
  });
});

describe('Beacon: lenses', () => {
  it('chains lightning from shade to shade', () => {
    const run = emptyRun({ gear: gearWith({ chain: 1 }), loadout: { lens: 'chain', abilities: [], charms: [] } });
    const a = shade(run, 'brute', 100, 0);
    const b = shade(run, 'brute', 160, 0);
    const c = shade(run, 'brute', 160, 70);
    run.fireCool = 0;
    tick(run);
    expect(run.events.some((e) => e.type === 'arc')).toBe(true);
    for (const s of [a, b, c]) expect(s.hp).toBeLessThan(s.maxHp);
    // Each jump does less.
    expect(a.maxHp - a.hp).toBeGreaterThan(b.maxHp - b.hp);
  });

  it('runs the lance through every shade in its line', () => {
    const run = emptyRun({ gear: gearWith({ lance: 1 }), loadout: { lens: 'lance', abilities: [], charms: [] } });
    const near = shade(run, 'brute', 90, 0);
    const far = shade(run, 'brute', 150, 4);
    const aside = shade(run, 'brute', 0, 160);
    run.fireCool = 0;
    tick(run);
    expect(run.events.some((e) => e.type === 'beam')).toBe(true);
    expect(near.hp).toBeLessThan(near.maxHp);
    expect(far.hp).toBeLessThan(far.maxHp);
    expect(aside.hp).toBe(aside.maxHp);
  });

  it('sets shades burning with embers', () => {
    const run = emptyRun({ gear: gearWith({ ember: 1 }), loadout: { lens: 'ember', abilities: [], charms: [] } });
    const s = shade(run, 'brute', 80, 0);
    run.fireCool = 0;
    for (let i = 0; i < 60 && !s.burn; i++) tick(run);
    expect(s.burn).toBeGreaterThan(0);
    // Out of reach of the light, it keeps burning.
    s.x = 400;
    const before = s.hp;
    ticks(run, 1);
    expect(s.hp).toBeLessThan(before);
  });

  it('slows shades with frost', () => {
    const run = emptyRun({ gear: gearWith({ frost: 1 }), loadout: { lens: 'frost', abilities: [], charms: [] } });
    const s = shade(run, 'wisp', 150, 0, { speed: 40 });
    run.fireCool = 0;
    for (let i = 0; i < 120 && !s.slow; i++) tick(run);
    expect(s.slow).toBeGreaterThan(0);
    expect(s.slowBy).toBeGreaterThan(0);
  });
});

describe('Beacon: abilities', () => {
  const kit = (abilities: Loadout['abilities'], charms: Loadout['charms'] = []): RunOptions => ({
    gear: gearWith(Object.fromEntries([...abilities, ...charms].map((id) => [id, 1]))),
    loadout: { lens: 'bolt', abilities, charms },
  });
  const ready = (run: Run) => run.abilities.forEach((a) => (a.cool = 0));

  it('starts each ability half charged, and charges it again after use', () => {
    const run = emptyRun();
    expect(abilityReady(run, 0)).toBe(false);
    expect(run.abilities[0]!.cool).toBeCloseTo(run.abilities[0]!.every / 2, 5);
    ready(run);
    shade(run, 'wisp', TOWER_R + 20, 0, { hp: 5, maxHp: 5 });
    expect(flare(run)).toBe(true);
    expect(run.shades).toHaveLength(0);
    expect(run.kills).toBe(1);
    expect(flare(run)).toBe(false);
    run.pause = 1e9; // No next wave while it charges.
    for (let s = 0; s < run.abilities[0]!.every + 1; s += 1) step(run, 1);
    expect(abilityReady(run, 0)).toBe(true);
  });

  it('calls down Storm on the toughest shades, armor or not', () => {
    const run = emptyRun(kit(['storm']));
    ready(run);
    const husk = shade(run, 'husk', 300, 0, { hp: 1e5, maxHp: 1e5 });
    const small = shade(run, 'wisp', 300, 100, { hp: 10, maxHp: 10 });
    expect(fireAbility(run, slotOf(run, 'storm'))).toBe(true);
    expect(run.events.some((e) => e.type === 'storm')).toBe(true);
    expect(husk.hp).toBeLessThan(husk.maxHp);
    expect(damageTo(run, husk, 10, 'storm')).toBe(10);
    expect(run.shades).not.toContain(small);
  });

  it('freezes everything with Tide', () => {
    const run = emptyRun(kit(['tide']));
    ready(run);
    const s = shade(run, 'brute', 400, 0, { speed: 50 });
    fireAbility(run, 0);
    expect(run.frozen).toBeGreaterThan(0);
    ticks(run, 1);
    expect(s.x).toBe(400);
  });

  it('blocks hits with Ward, heals with Kindle, and fires faster with Surge', () => {
    const run = emptyRun(kit(['ward', 'kindle']));
    run.fireCool = 99;
    ready(run);
    fireAbility(run, 0);
    shade(run, 'brute', TOWER_R + KIND_INFO.brute.r, 0, { cool: 0 });
    const hp = run.hp;
    run.fireCool = 99;
    tick(run);
    expect(run.hp).toBe(hp);
    expect(run.events.some((e) => e.type === 'blocked')).toBe(true);

    run.hp = run.stats.maxHp / 2;
    expect(fireAbility(run, 1)).toBe(true);
    expect(run.hp).toBeGreaterThan(run.stats.maxHp / 2);

    const shots = (surge: boolean) => {
      const r = emptyRun(kit(['surge']));
      shade(r, 'brute', 120, 0);
      if (surge) {
        ready(r);
        fireAbility(r, 0);
      }
      let n = 0;
      for (let i = 0; i < 120; i++) {
        r.events.length = 0;
        tick(r);
        n += r.events.filter((e) => e.type === 'shot').length;
      }
      return n;
    };
    expect(shots(true)).toBeGreaterThan(shots(false));
  });

  it('lights the beacon again once with Second Wind', () => {
    const run = emptyRun(kit(['flare'], ['secondwind']));
    expect(run.secondWind).toBe(true);
    run.hp = 1;
    run.fireCool = 99;
    shade(run, 'brute', TOWER_R + KIND_INFO.brute.r, 0, { cool: 0, dmg: 50 });
    tick(run);
    expect(run.over).toBe(false);
    expect(run.events.some((e) => e.type === 'relight')).toBe(true);
    expect(run.hp).toBeGreaterThan(0);
    expect(run.secondWind).toBe(false);
  });
});

describe('Beacon: shades', () => {
  it('has husks shrug off bolts but not the lance', () => {
    const run = emptyRun();
    const husk = shade(run, 'husk', 300, 0);
    expect(damageTo(run, husk, 10, 'bolt')).toBeCloseTo(10 * HUSK_ARMOR, 5);
    expect(damageTo(run, husk, 10, 'lance')).toBe(10);
    expect(damageTo(run, husk, 10, 'burn')).toBe(10);
  });

  it('has wardens shield the shades near them', () => {
    const run = emptyRun();
    const wisp = shade(run, 'wisp', 300, 0);
    expect(damageTo(run, wisp, 10, 'bolt')).toBe(10);
    shade(run, 'warden', 340, 0);
    expect(damageTo(run, wisp, 10, 'bolt')).toBe(5);
    expect(damageTo(run, wisp, 10, 'storm')).toBe(10);
  });

  it('bursts splitters into shards', () => {
    const run = emptyRun();
    run.abilities[0]!.cool = 0;
    shade(run, 'splitter', 100, 0, { hp: 1, maxHp: 1 });
    flare(run);
    expect(run.shades.filter((s) => s.kind === 'shard')).toHaveLength(4);
  });

  it('has the Maw spill swarms', () => {
    const run = emptyRun();
    shade(run, 'maw', 420, 0, { spill: 0.5 });
    ticks(run, 1);
    expect(run.shades.filter((s) => s.kind === 'swarm').length).toBeGreaterThanOrEqual(3);
  });

  it('sends harder waves, with new kinds of shade and a Leviathan every tenth', () => {
    expect(new Set(waveRoster(1, makeRng(1)))).toEqual(new Set(['wisp']));
    expect(waveRoster(10, makeRng(2))).toContain('boss');
    expect(waveRoster(9, makeRng(2))).not.toContain('boss');
    expect(waveRoster(30, makeRng(2))).toContain('maw');
    const later = new Set(Array.from({ length: 8 }, (_, i) => waveRoster(25, makeRng(i))).flat());
    for (const k of ['wisp', 'dart', 'brute', 'spitter', 'swarm', 'husk', 'warden', 'splitter'] as const) expect(later).toContain(k);
    expect(waveRoster(20, makeRng(3)).length).toBeGreaterThan(waveRoster(2, makeRng(3)).length);
  });
});

describe('Beacon: Endless', () => {
  it('plays the same from the same seed, upgrades and loadout', () => {
    const opts: RunOptions = { gear: gearWith({ chain: 2 }), loadout: { lens: 'chain', abilities: ['flare'], charms: [] } };
    const a = autoplay(levelsWith({ power: 3 }), 42, 3600, opts);
    const b = autoplay(levelsWith({ power: 3 }), 42, 3600, opts);
    expect(a.wave).toBe(b.wave);
    expect(a.t).toBe(b.t);
    expect(a.sparks).toBe(b.sparks);
    expect(wavesOf(a)).toBeNull();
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
    expect(run.won).toBe(false);
    expect(run.hp).toBe(0);
    expect(run.wave).toBeGreaterThanOrEqual(3);
    expect(run.wave).toBeLessThanOrEqual(10);
    expect(sparksOf(run)).toBeGreaterThan(20);
  });

  it('takes less from each hit with Shell', () => {
    const hitFor = (shell: number) => {
      const run = emptyRun({}, levelsWith({ shell }));
      shade(run, 'brute', TOWER_R + KIND_INFO.brute.r, 0, { cool: 0, dmg: 20 });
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

describe('Beacon: the campaign', () => {
  it('has 20 levels that get harder, with bosses on the last wave', () => {
    expect(LEVELS).toHaveLength(20);
    LEVELS.forEach((l, i) => {
      expect(l.n).toBe(i + 1);
      if (i) expect(l.tier).toBeGreaterThan(LEVELS[i - 1]!.tier);
      expect(l.tips.length).toBeGreaterThan(0);
    });
    const leviathan = LEVELS.find((l) => l.boss === 'boss')!;
    expect(levelRoster(leviathan, leviathan.waves, makeRng(1))).toContain('boss');
    expect(levelRoster(leviathan, 1, makeRng(1))).not.toContain('boss');
    expect(LEVELS.at(-1)!.boss).toBe('maw');
  });

  it('can be cleared with a fresh beacon at level 1, for stars', () => {
    for (const seed of [1, 2, 3]) {
      const run = autoplay(noLevels(), seed, 900, { level: 1 });
      expect(run.won).toBe(true);
      expect(run.over).toBe(true);
      expect(run.stage).toBe(LEVELS[0]!.waves);
      expect(run.stars).toBeGreaterThanOrEqual(1);
      expect(wavesOf(run)).toBe(LEVELS[0]!.waves);
    }
  });

  it('is too much for a fresh beacon at the last level', () => {
    const run = autoplay(noLevels(), 4, 900, { level: 20 });
    expect(run.won).toBe(false);
  });

  it('gives stars for the light left, and pays only for new ones', () => {
    expect(starsFor(1)).toBe(3);
    expect(starsFor(0.6)).toBe(2);
    expect(starsFor(0.1)).toBe(1);
    const l = LEVELS[2]!;
    expect(starReward(l, 0, 3)).toBe(l.reward);
    expect(starReward(l, 2, 3)).toBe(Math.round(l.reward / 3));
    expect(starReward(l, 3, 2)).toBe(0);
  });

  it('opens each level once the one before has a star', () => {
    const stars = LEVELS.map(() => 0);
    expect(levelOpen(1, stars)).toBe(true);
    expect(levelOpen(2, stars)).toBe(false);
    stars[0] = 1;
    expect(levelOpen(2, stars)).toBe(true);
    expect(levelOpen(21, stars)).toBe(false);
    expect(clearedCount(stars)).toBe(1);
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
    // Campaign levels cleared open upgrades too.
    expect(buy({ ...save, sparks: 1e9, stars: LEVELS.map((_, i) => (i < 8 ? 1 : 0)) }, 'split')!.levels.split).toBe(1);
    const top = { ...save, sparks: 1e12, levels: levelsWith({ split: UPGRADES.split.max }), bestWave: 99 };
    expect(buy(top, 'split')).toBeNull();
    expect(affordable({ ...freshSave(), sparks: 0 })).toBe(0);
    expect(affordable({ ...freshSave(), sparks: 10 })).toBeGreaterThan(0);
  });

  it('buys gear and slots when they’re open, and puts new gear on if there’s room', () => {
    const rich = { ...freshSave(), sparks: 1e6 };
    expect(buyGear(rich, 'chain')).toBeNull();
    const open = { ...rich, stars: LEVELS.map((_, i) => (i < 6 ? 3 : 0)) };
    const chain = buyGear(open, 'chain')!;
    expect(chain.gear.chain).toBe(1);
    expect(chain.sparks).toBe(open.sparks - GEAR.chain.price);
    // A new lens waits to be chosen; a new ability goes in a free slot.
    expect(chain.loadout.lens).toBe('bolt');
    const storm = buyGear(chain, 'storm')!;
    expect(storm.loadout.abilities).toEqual(['flare', 'storm']);
    const kindle = buyGear(storm, 'kindle')!;
    expect(kindle.loadout.abilities).toEqual(['flare', 'storm']);
    expect(equipGear(kindle, 'kindle')).toBeNull();
    const slot = buySlot(kindle, 'ability3')!;
    expect(slot.sparks).toBe(kindle.sparks - SLOTS.ability3.price);
    expect(buySlot(slot, 'ability3')).toBeNull();
    expect(equipGear(slot, 'kindle')!.loadout.abilities).toEqual(['flare', 'storm', 'kindle']);
    expect(equipGear(slot, 'chain')!.loadout.lens).toBe('chain');
    // Levelling up costs more each time.
    const two = buyGear(chain, 'chain')!;
    expect(chain.sparks - two.sparks).toBe(gearCost('chain', 1));
  });

  it('records stars and pays for new ones, once', () => {
    const first = recordLevel(freshSave(), 1, 2);
    expect(first.save.stars[0]).toBe(2);
    expect(first.reward).toBe(starReward(LEVELS[0]!, 0, 2));
    expect(first.save.sparks).toBe(first.reward);
    const again = recordLevel(first.save, 1, 1);
    expect(again.save.stars[0]).toBe(2);
    expect(again.reward).toBe(0);
    expect(recordLevel(first.save, 99, 3).reward).toBe(0);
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
    const odd = cleanSave({ sparks: -5, levels: { power: 9999, speed: 'x', bogus: 3 }, bestWave: 3.7, speed: 9, sound: 'yes', stars: [7, -1, 'x'], gear: { chain: 99, bogus: 2 } });
    expect(odd.sparks).toBe(0);
    expect(odd.levels.power).toBe(UPGRADES.power.max);
    expect(odd.levels.speed).toBe(0);
    expect(odd).not.toHaveProperty('levels.bogus');
    expect(odd.bestWave).toBe(3);
    expect(odd.speed).toBe(1);
    expect(odd.sound).toBe(true);
    expect(odd.stars).toHaveLength(LEVELS.length);
    expect(odd.stars.slice(0, 3)).toEqual([3, 0, 0]);
    expect(odd.gear.chain).toBe(GEAR.chain.max);
    expect(odd.gear.bolt).toBe(1);
    expect(odd).not.toHaveProperty('gear.bogus');
  });

  it('keeps a save from before gear and the campaign, with the starting kit', () => {
    const old = cleanSave({ sparks: 120, levels: { power: 4, flare: 2 }, bestWave: 9, runs: 5, earned: 300, speed: 2, sound: false });
    expect(old.sparks).toBe(120);
    expect(old.levels.power).toBe(4);
    expect(old.levels.flare).toBe(2);
    expect(old.bestWave).toBe(9);
    expect(old.gear).toEqual(freshGear());
    expect(old.loadout).toEqual(freshLoadout());
    expect(old.slots).toEqual([]);
    expect(old.stars.every((s) => s === 0)).toBe(true);
  });
});
