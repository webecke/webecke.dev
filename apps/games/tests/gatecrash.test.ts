// Gatecrash's rules (shared/gatecrash/): gate sums, the march, traps, the levels and what a run keeps.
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
import { LEVEL_COUNT, START_BAND, curve, levelPlan, starsFor } from '../shared/gatecrash/levels';
import {
  UPGRADE_MAX,
  buy,
  emptyProgress,
  finishRun,
  isOpen,
  levelsDone,
  parseProgress,
  runCoins,
  startBand,
  upgradeCost,
} from '../shared/gatecrash/progress';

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
  it('has forty, each a real road with a Gatekeeper', () => {
    expect(LEVEL_COUNT).toBe(40);
    expect(levelPlan(0)).toBeUndefined();
    expect(levelPlan(LEVEL_COUNT + 1)).toBeUndefined();
    for (let n = 1; n <= LEVEL_COUNT; n++) {
      const plan = levelPlan(n)!;
      expect(plan.level).toBe(n);
      expect(plan.bossHp).toBeGreaterThanOrEqual(5);
      expect(plan.things.filter((t) => t.kind === 'gates').length).toBeGreaterThanOrEqual(3);
      for (const t of plan.things) expect(t.z).toBeLessThan(plan.length);
    }
  });

  it('gets harder: later Gatekeepers are stronger', () => {
    expect(levelPlan(LEVEL_COUNT)!.bossHp).toBeGreaterThan(levelPlan(1)!.bossHp * 3);
    expect(curve(20, 1)).toBeGreaterThan(curve(2, 1));
  });

  it('can be won by picking well, and lost by picking badly, on every level', () => {
    for (let n = 1; n <= LEVEL_COUNT; n++) {
      const plan = levelPlan(n)!;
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
      upgrades: { band: UPGRADE_MAX, bows: 0, loot: 0 },
    });
  });
});
