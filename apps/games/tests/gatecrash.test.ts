// Gatecrash's rules (shared/gatecrash/): gate sums, the march, traps, the levels and what a run keeps.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CHARGE_CAP,
  HITS_PER_CHARGE,
  MAX_BAND,
  ROAD,
  applyGate,
  autoplay,
  bandLayout,
  bandRadius,
  begin,
  caughtIn,
  chargeBonus,
  createGame,
  gateAt,
  gateCenter,
  gateLabel,
  gateMood,
  makeRng,
  sideLimit,
  step,
  steerTo,
  type LevelPlan,
} from '../shared/gatecrash/game';
import { FIRST_LEVELS, START_BAND, curve, isLevelNumber, levelPlan, starsFor } from '../shared/gatecrash/levels';
import {
  LEVELS_AHEAD,
  LEVELS_SHOWN,
  UPGRADE_MAX,
  buy,
  emptyProgress,
  finishRun,
  isOpen,
  levelsDone,
  levelsListed,
  nextLevel,
  parseProgress,
  runCoins,
  startBand,
  upgradeCost,
} from '../shared/gatecrash/progress';

/** SHA-256 of JSON.stringify(levelPlan(n)) for n = 1..40, taken before levels kept going. */
const LEVELS_1_TO_40 = [
  'd2c132f2a7db206e687bebb38c54f3a42949f2e4ec5c827837c116798e46ee50',
  '4d96f4b5cc42641c610a940edb4d536eb1b2b1722fc5af9449fb719a3a9960f8',
  '91d7ce863ddf89e99af9da33c9fe132bc777a94b000639b19df4fbf9906869fb',
  'f501e0a572658ecfa6dea437c009451498aee3c804fdf7020c0f5f058c9b7901',
  'd4eeedad786cedbdd7be4d827d379cdaf90b30d0ce8cac338a6cffb5ebc95416',
  '6113234de8c8defa5b12d59dd3c18d8196d456aac81acb8c0bb1faa0ec68f010',
  '68403daac1100ebca81961f3c057ff2f0896cf4e6dc4c4ec3703a07c63e8ab71',
  'c4bbc0b7d213fa3b04b3d1cdd4a694d92883ef1b20ab9804c5a9665df9e2a565',
  'aac2f102a10c130aae126c2a05cc4e586f4b7b75e65b61508e2163653f330e13',
  'ce97c0aefc1bdbd75a2911fc6f4473a9b7b4d4d919dd8218d9342b7372990d2c',
  'f7572c3e163844f1f908104dda8ed7f7d00ca81dc3674a036ffaaac8699540f5',
  'a6757ebd13361514f92bad9c72af6a5985e31887b22af056c6ace8490c71c9d2',
  '2c23c9ac6e79f00dc9a6180213218e8891522299ae02268eddd995cd5597e34e',
  'bb2420cd137ed774e1bfda722d9e081b48207c4213bb4ecc850ce755c6ec9d31',
  '06fa7665b8561f8513b39c2f3494068a449750b8df7a593b534b7b04a37b89f0',
  '83d820dccb9cdbe97b949b3c5c64051ee219875cda916ecc9a6469f5ac5d2ab4',
  '8eedf5d9d69964694e24fe63e68f2a2a7d3d0b92802646ce76f7ae09b1fb2ea5',
  'e9901a9dbacd3dfda625d0f2780f26aca68e8195b48cc4530cca244e5ed0ab93',
  'f2d35677ebe74ca144bd4dd18bf0a11be13a7fb4eaa9884c859e7652dec16a73',
  '5202bf19902011d5ec41b958417487bea8a2286c72dab0daa5bf07712de9e089',
  'd0385b2245a97fe59a4f46227014c31ad229506ccc74a5ada5985d857cb2bb92',
  'b461c200fc03029467559acd9ba41de47f9fcfaec662abe6dd0ba3f3d46e2c16',
  '3a9736488766c5a4a9d85f1525b499b9e99c75eaac7879b76b86e57dee3446fb',
  'bd56ba9e800e7eed2dfd4ede34496c3060927b64ac0208141539c2b4c4cf6de8',
  'b7cafd9af18841be3ddd537ea7472ce851bd9088ee8342732cd92ac2bbd5251b',
  '4807eb91ede38741bd99f5c5a72530ed10ea30238447db98a9f8e3e8f2f0b429',
  'ef448a3aaea7b4e17a51ff549c3db0a0b1927869ff454bd5269fe4071e205522',
  '1dca60e09cd5b49a33f11be3b3b9930340515b6cf938ceeb7ec792625e9d2b15',
  'a677659288e7e22899646b89641677a7dcaed43fdc6939ef8e0c2b3907668849',
  'e7018f5fe6be535805180627e5baf4291ad37198517f1a2e56772ef38e081aeb',
  '69a824d857aca5cc67f63f82037299b27f1312a351bf956f3ccb1a7021b27a99',
  'ea728a19d36f97e9a9247c6841017cb7367648739ba8cb04eb0735acff92fda3',
  '680f58dd2ecfb0d0df6adb96ff2cc920de62707d620fa285555ec9b7d1984718',
  '854562af1a945d4bf5e6d1ea66ae7130fe6e5d37452e2d6f918d7295d96454b7',
  '7ac756fe172a4c1c79fcb3df09b2e0a17461d36a536f9f72ba76e15faeddef94',
  '96cabe6c41040b5e6052dc847891cdf93f15a99d025b3d86f04e0f11177308d7',
  '0bbb758537f831957c091725f85436c9506f0768d0c930435d1548b520ef99a8',
  '8749867aa91b3ac090920387e0637fcef463e6ba283c6844ca8013f52426634a',
  '7f50710607107a51c5310510fe8797437d8824f48d43d597794b0db0f83279d7',
  'ebda6c4a69e16e75a4f7c3a35b32a7b87deb7e6412d1c58b326972cd42feeffb',
] as const;

const planHash = (n: number) => createHash('sha256').update(JSON.stringify(levelPlan(n))).digest('hex');

function validRoad(n: number) {
  const plan = levelPlan(n);
  expect(plan, `level ${n}`).toBeDefined();
  expect(plan!.level).toBe(n);
  expect(plan!.bossHp).toBeGreaterThanOrEqual(5);
  expect(plan!.things.filter((t) => t.kind === 'gates').length).toBeGreaterThanOrEqual(3);
  for (const t of plan!.things) expect(t.z).toBeLessThan(plan!.length);
  return plan!;
}

const start = { band: START_BAND, power: 1 };

/** A road with nothing on it but the things given. */
const road = (things: LevelPlan['things'], bossHp = 1): LevelPlan => ({ level: 1, length: 200, speed: 8, things, bossHp });

/** Runs until the phase changes away from `from`, or a cap. */
function runWhile(g: ReturnType<typeof createGame>, keep: () => boolean, cap = 60 * 120) {
  for (let i = 0; i < cap && keep(); i++) step(g);
}

describe('gates', () => {
  it('adds, takes away, multiplies and divides, and keeps the band in bounds', () => {
    expect(applyGate({ op: 'add', amount: 5 }, 10)).toBe(15);
    expect(applyGate({ op: 'add', amount: -4 }, 10)).toBe(6);
    expect(applyGate({ op: 'add', amount: -40 }, 10)).toBe(0);
    expect(applyGate({ op: 'mul', factor: 3 }, 10)).toBe(30);
    expect(applyGate({ op: 'div', divisor: 3 }, 10)).toBe(4);
    expect(applyGate({ op: 'mul', factor: 5 }, 800)).toBe(MAX_BAND);
  });

  it('says what each gate does, with − and × as people write them', () => {
    expect(gateLabel({ op: 'add', amount: 12 })).toBe('+12');
    expect(gateLabel({ op: 'add', amount: -5 })).toBe('−5');
    expect(gateLabel({ op: 'mul', factor: 2 })).toBe('×2');
    expect(gateLabel({ op: 'div', divisor: 3 })).toBe('÷3');
    expect(gateLabel({ op: 'add', amount: -5, charge: true }, 8)).toBe('+3');
  });

  it('colors a gate by what it would do to the band now', () => {
    expect(gateMood({ op: 'add', amount: 3 }, 10)).toBe('good');
    expect(gateMood({ op: 'add', amount: -3 }, 10)).toBe('bad');
    expect(gateMood({ op: 'mul', factor: 1 }, 10)).toBe('same');
    expect(gateMood({ op: 'add', amount: -3, charge: true }, 10, 6)).toBe('good');
  });

  it('grows a charging gate one for every few hits, up to a cap', () => {
    const gate = (hits: number, charge = true) => ({ spec: { op: 'add' as const, amount: -4, charge }, hits });
    expect(chargeBonus(gate(HITS_PER_CHARGE - 1))).toBe(0);
    expect(chargeBonus(gate(HITS_PER_CHARGE * 4))).toBe(4);
    expect(chargeBonus(gate(10_000))).toBe(CHARGE_CAP);
    expect(chargeBonus(gate(30, false))).toBe(0);
  });

  it('splits the road into lanes, one gate each', () => {
    for (const count of [2, 3]) {
      for (let i = 0; i < count; i++) expect(gateAt(gateCenter(i, count), count)).toBe(i);
      expect(gateAt(-ROAD, count)).toBe(0);
      expect(gateAt(ROAD, count)).toBe(count - 1);
    }
  });

  it('takes the band through the gate it walks into', () => {
    const g = createGame(road([{ kind: 'gates', z: 20, gates: [{ op: 'add', amount: 7 }, { op: 'add', amount: -2 }] }]), start);
    begin(g);
    steerTo(g, gateCenter(0, 2));
    runWhile(g, () => g.z < 22);
    expect(g.band).toBe(START_BAND + 7);
    const h = createGame(road([{ kind: 'gates', z: 20, gates: [{ op: 'add', amount: 7 }, { op: 'add', amount: -2 }] }]), start);
    begin(h);
    steerTo(h, gateCenter(1, 2));
    runWhile(h, () => h.z < 22);
    expect(h.band).toBe(START_BAND - 2);
  });
});

describe('the march', () => {
  it('waits for the first move, then marches forward on its own', () => {
    const g = createGame(road([]), start);
    for (let i = 0; i < 60; i++) step(g);
    expect(g.z).toBe(0);
    begin(g);
    for (let i = 0; i < 60; i++) step(g);
    expect(g.z).toBeCloseTo(8, 0);
  });

  it('keeps a bigger band further from the road’s edge', () => {
    expect(sideLimit(1)).toBeGreaterThan(sideLimit(200));
    expect(sideLimit(MAX_BAND)).toBeGreaterThanOrEqual(0);
    const g = createGame(road([]), { band: 40, power: 1 });
    steerTo(g, 99);
    expect(g.target).toBe(sideLimit(40));
  });

  it('lays out every archer, and spreads a bigger band wider', () => {
    for (const n of [1, 7, 60, 150]) expect(bandLayout(n).length).toBeGreaterThan(0);
    expect(bandRadius(100)).toBeGreaterThan(bandRadius(5));
  });

  it('loses only the archers that stand in a trap', () => {
    expect(caughtIn(30, 0, 10, 12)).toBe(0);
    const all = caughtIn(30, 0, -ROAD, ROAD);
    expect(all).toBe(30);
    const some = caughtIn(30, 0, 0, ROAD);
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(30);
  });

  it('runs the same way every time on the same seed', () => {
    const plan = levelPlan(8)!;
    const a = autoplay(plan, start);
    const b = autoplay(plan, start);
    expect(a.band).toBe(b.band);
    expect(a.leftover).toBe(b.leftover);
    expect(a.ticks).toBe(b.ticks);
    expect(makeRng(5)()).toBe(makeRng(5)());
  });

  it('is lost when the band shrinks to nothing', () => {
    const g = createGame(road([{ kind: 'gates', z: 10, gates: [{ op: 'add', amount: -50 }, { op: 'add', amount: -50 }] }]), start);
    begin(g);
    runWhile(g, () => g.phase === 'run');
    expect(g.phase).toBe('lost');
  });

  it('beats the Gatekeeper only with more archers than its number', () => {
    const win = createGame(road([], 2), { band: 10, power: 1 });
    begin(win);
    runWhile(win, () => win.phase !== 'won' && win.phase !== 'lost');
    expect(win.phase).toBe('won');
    expect(win.leftover).toBeGreaterThan(0);
    expect(win.leftover).toBeLessThanOrEqual(10);
    const lose = createGame(road([], 500), { band: 10, power: 1 });
    begin(lose);
    runWhile(lose, () => lose.phase !== 'won' && lose.phase !== 'lost');
    expect(lose.phase).toBe('lost');
  });
});

describe('levels', () => {
  it('keeps levels 1 to 40 the same roads as before', () => {
    expect(FIRST_LEVELS).toBe(40);
    expect(LEVELS_1_TO_40).toHaveLength(FIRST_LEVELS);
    for (let n = 1; n <= FIRST_LEVELS; n++) {
      validRoad(n);
      expect(planHash(n), `level ${n}`).toBe(LEVELS_1_TO_40[n - 1]);
    }
  });

  it('rejects numbers that are not a level, without hanging', () => {
    for (const n of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      expect(isLevelNumber(n), String(n)).toBe(false);
      expect(levelPlan(n), String(n)).toBeUndefined();
    }
  });

  it('keeps making levels past 40, including 150 and far beyond', () => {
    for (const n of [41, 42, 80, 150, 151, 300, 1000]) validRoad(n);
    expect(levelPlan(41)).toBeDefined();
    expect(levelPlan(150)).toBeDefined();
    expect(levelPlan(1000)).toBeDefined();
  });

  it('gets harder: later Gatekeepers are stronger', () => {
    expect(levelPlan(FIRST_LEVELS)!.bossHp).toBeGreaterThan(levelPlan(1)!.bossHp * 3);
    expect(curve(20, 1)).toBeGreaterThan(curve(2, 1));
  });

  it('can be won by picking well, and lost by picking badly, on every level through 40', () => {
    for (let n = 1; n <= FIRST_LEVELS; n++) {
      const plan = levelPlan(n)!;
      expect(autoplay(plan, start).phase, `level ${n}, good picks`).toBe('won');
      expect(autoplay(plan, start, { worst: true }).phase, `level ${n}, bad picks`).toBe('lost');
    }
  });

  it('stays winnable past 40, including 150, 300 and 1000', () => {
    for (const n of [41, 80, 150, 300, 1000]) {
      const plan = validRoad(n);
      expect(autoplay(plan, start).phase, `level ${n}, good picks`).toBe('won');
      expect(autoplay(plan, start, { worst: true }).phase, `level ${n}, bad picks`).toBe('lost');
    }
  });

  it('gives more stars for more archers left over', () => {
    expect(starsFor(1, 20)).toBe(1);
    expect(starsFor(6, 20)).toBe(2);
    expect(starsFor(12, 20)).toBe(3);
  });
});

describe('progress', () => {
  it('starts empty, with only level 1 open', () => {
    const p = emptyProgress();
    expect(levelsDone(p)).toBe(0);
    expect(isOpen(p, 1)).toBe(true);
    expect(isOpen(p, 2)).toBe(false);
    expect(isOpen(p, 0)).toBe(false);
    expect(startBand(p)).toBe(START_BAND);
  });

  it('pays for every run, more for a win, and keeps the best stars', () => {
    const p = emptyProgress();
    expect(runCoins(p, { level: 3, won: false, picked: 4, leftover: 0 })).toBe(4);
    expect(runCoins(p, { level: 3, won: true, picked: 4, leftover: 9 })).toBe(4 + 10 + 6 + 3);
    const once = finishRun(p, { level: 1, won: true, picked: 0, leftover: 9, stars: 3 }).progress;
    const twice = finishRun(once, { level: 1, won: true, picked: 0, leftover: 1, stars: 1 }).progress;
    expect(twice.stars[1]).toBe(3);
    expect(isOpen(twice, 2)).toBe(true);
    const lost = finishRun(twice, { level: 2, won: false, picked: 2, leftover: 0, stars: 0 }).progress;
    expect(lost.stars[2]).toBeUndefined();
    expect(lost.coins).toBe(twice.coins + 2);
  });

  it('buys upgrades only with enough coins, up to the top', () => {
    const poor = emptyProgress();
    expect(buy(poor, 'band')).toBe(poor);
    let p = { ...emptyProgress(), coins: 1_000_000 };
    for (let i = 0; i < UPGRADE_MAX + 2; i++) p = buy(p, 'band');
    expect(p.upgrades.band).toBe(UPGRADE_MAX);
    expect(upgradeCost('band', UPGRADE_MAX)).toBeNull();
    expect(startBand(p)).toBe(START_BAND + UPGRADE_MAX);
    expect(upgradeCost('bows', 1)!).toBeGreaterThan(upgradeCost('bows', 0)!);
  });

  it('reads back what it kept, and drops anything that doesn’t make sense', () => {
    const good = finishRun({ ...emptyProgress(), coins: 50 }, { level: 1, won: true, picked: 0, leftover: 5, stars: 2 }).progress;
    expect(parseProgress(JSON.parse(JSON.stringify(good)))).toEqual(good);
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress({ coins: -5, stars: { 1: 4, 99: 2, x: 1 }, upgrades: { band: 50, bows: 'x' } })).toEqual({
      ...emptyProgress(),
      stars: { 99: 2 },
      upgrades: { band: UPGRADE_MAX, bows: 0, loot: 0 },
    });
  });

  it('keeps stars for levels past 40, and still drops nonsense', () => {
    const kept = parseProgress({
      coins: 12,
      stars: { 1: 3, 40: 2, 41: 1, 150: 3, 1000: 2, 0: 1, 1.5: 2, '01': 3, '1e3': 1, 42: 4, 43: 0, x: 1 },
      upgrades: { band: 1, bows: 0, loot: 0 },
    });
    expect(kept.stars).toEqual({ 1: 3, 40: 2, 41: 1, 150: 3, 1000: 2 });
    expect(kept.coins).toBe(12);
    expect(kept.upgrades.band).toBe(1);
  });
});

describe('navigation', () => {
  const wonThrough = (n: number) => {
    const stars: Record<number, 1 | 2 | 3> = {};
    for (let i = 1; i <= n; i++) stars[i] = 3;
    return { ...emptyProgress(), stars };
  };

  it('has no last level: after 40, and after 150, the next level is the one after', () => {
    expect(nextLevel(emptyProgress())).toBe(1);
    expect(nextLevel(wonThrough(40))).toBe(41);
    expect(isOpen(wonThrough(40), 41)).toBe(true);
    expect(isOpen(wonThrough(40), 42)).toBe(false);
    expect(nextLevel(wonThrough(150))).toBe(151);
    expect(isOpen(wonThrough(150), 151)).toBe(true);
    expect(nextLevel(wonThrough(1000))).toBe(1001);
    expect(levelsDone(wonThrough(40))).toBe(40);
    expect(levelsDone(wonThrough(150))).toBe(150);
  });

  it('lists every level up through the next one, plus locked ones ahead, and grows as you win', () => {
    expect(LEVELS_SHOWN).toBeGreaterThanOrEqual(24);
    expect(LEVELS_AHEAD).toBeGreaterThan(1);
    expect(levelsListed(1)).toBeGreaterThanOrEqual(1);
    expect(levelsListed(1)).toBeGreaterThanOrEqual(LEVELS_SHOWN);
    for (const next of [1, 12, 24, 40, 41, 150, 300]) {
      expect(levelsListed(next), String(next)).toBeGreaterThanOrEqual(next);
      expect(levelsListed(next), String(next)).toBeGreaterThanOrEqual(next + LEVELS_AHEAD);
    }
    expect(levelsListed(41)).toBeGreaterThan(levelsListed(40));
    expect(levelsListed(151)).toBeGreaterThan(levelsListed(150));
  });

  it('does not open a locked or nonsense level', () => {
    const p = emptyProgress();
    expect(isOpen(p, 1)).toBe(true);
    expect(isOpen(p, 2)).toBe(false);
    expect(isOpen(p, 41)).toBe(false);
    expect(isOpen(p, 0)).toBe(false);
    expect(isOpen(p, 1.5)).toBe(false);
    expect(isOpen(wonThrough(40), 1.5)).toBe(false);
  });
});
