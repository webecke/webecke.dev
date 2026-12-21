// Lowstar's rules (shared/lowstar/): the speed track, skill points, breaks, ultimates,
// the tower, summons with their sure 5-star, hurt heroes and the save.
import { describe, expect, it } from 'vitest';
import {
  MAX_SP,
  TRACK,
  act,
  autoBattle,
  canUlt,
  loadout,
  startBattle,
  step,
  turnOrder,
  ult,
  type Battle,
} from '../shared/lowstar/battle';
import { BOSSES, HEROES, HERO_BY_ID, MONSTERS, STARTERS } from '../shared/lowstar/data';
import {
  HURT_FLOORS,
  PITY4,
  PITY5,
  PULL_COST,
  START_CRYSTALS,
  emptySave,
  equip,
  fighters,
  finishFloor,
  isOpen,
  levelCap,
  levelCost,
  levelUp,
  mend,
  mendCost,
  mustRest,
  parseSave,
  promote,
  promoteCost,
  rest,
  sell,
  setSlot,
  statsOf,
  summon,
  traitAwake,
  type Save,
} from '../shared/lowstar/save';
import { FLOOR_COUNT, floorPlan, floorReward, foeScale, isBossFloor, makeRng } from '../shared/lowstar/tower';

const squadOf = (save: Save) => fighters(save).map((id) => loadout(id, statsOf(save, id), traitAwake(save.heroes[id])));
const fresh = (floor = 1, seed = 7) => startBattle(floor, squadOf(emptySave()), seed);

/** Step until it's a hero's turn. */
function toHeroTurn(b: Battle) {
  for (let i = 0; i < 50 && b.current === null && !b.result; i++) step(b);
  expect(b.current).not.toBeNull();
}

describe('lowstar data', () => {
  it('has 30 original heroes, 15 monsters and a boss every ten floors', () => {
    expect(HEROES).toHaveLength(30);
    expect(new Set(HEROES.map((h) => h.id)).size).toBe(30);
    expect(MONSTERS).toHaveLength(15);
    expect(BOSSES).toHaveLength(FLOOR_COUNT / 10);
    for (const id of STARTERS) expect(HERO_BY_ID[id].base).toBe(1);
    for (let stars = 1; stars <= 5; stars++) expect(HEROES.some((h) => h.base === stars), `${stars}`).toBe(true);
  });
});

describe('lowstar tower', () => {
  it('lays out the same floor every time, with the boss last on every tenth', () => {
    expect(floorPlan(37)).toEqual(floorPlan(37));
    for (let f = 1; f <= FLOOR_COUNT; f++) {
      const plan = floorPlan(f);
      expect(plan.waves.length).toBeGreaterThanOrEqual(1);
      const last = plan.waves[plan.waves.length - 1];
      expect(last.some((s) => s.kind === 'boss')).toBe(isBossFloor(f));
    }
    expect(floorPlan(0).floor).toBe(1);
    expect(floorPlan(500).floor).toBe(500);
    for (const f of [101, 150, 300, 1000]) {
      const plan = floorPlan(f);
      expect(plan.floor).toBe(f);
      expect(plan.waves.length).toBeGreaterThanOrEqual(1);
      expect(plan.waves.flat().length).toBeGreaterThan(0);
      expect(foeScale(f)).toBeGreaterThan(foeScale(100));
      expect(foeScale(f)).toBeLessThan(foeScale(100) + 40);
    }
  });

  it('pays more for the first clear and most for a boss', () => {
    expect(floorReward(5, true).gold).toBeGreaterThan(floorReward(5, false).gold);
    expect(floorReward(10, true).crystals).toBeGreaterThan(floorReward(9, true).crystals);
    expect(floorReward(10, true).shards).toBeGreaterThan(floorReward(10, false).shards);
  });
});

describe('lowstar battle', () => {
  it('starts with three skill points and the squad of four', () => {
    const b = fresh();
    expect(b.sp).toBe(3);
    expect(b.heroes.map((h) => h.key)).toEqual(STARTERS);
    expect(b.foes.length).toBeGreaterThan(0);
  });

  it('lets the fastest fighter act first', () => {
    const b = fresh();
    for (const f of [...b.heroes, ...b.foes]) f.gauge = TRACK;
    b.foes[0].spd = 1000;
    expect(turnOrder(b, 3)[0]).toBe(b.foes[0]);
    b.foes[0].spd = 1;
    b.heroes[2].spd = 1000;
    expect(turnOrder(b, 3)[0]).toBe(b.heroes[2]);
    expect(step(b)).toBe('hero');
    expect(b.current).toBe(2);
  });

  it('spends a skill point on a skill and earns one on a basic hit', () => {
    const b = fresh();
    for (const f of b.foes) f.hp = f.maxHp = 1e6;
    toHeroTurn(b);
    b.sp = 0;
    expect(act(b, 'skill', 0)).toBe(false);
    expect(act(b, 'basic', 0)).toBe(true);
    expect(b.sp).toBe(1);
    toHeroTurn(b);
    expect(act(b, 'skill', 0)).toBe(true);
    expect(b.sp).toBe(0);
    b.sp = MAX_SP;
    toHeroTurn(b);
    act(b, 'basic', 0);
    expect(b.sp).toBe(MAX_SP);
  });

  it('cracks a guard only with an element the monster is weak to, and pushes it back', () => {
    const b = fresh();
    toHeroTurn(b);
    const me = b.heroes[b.current!];
    const foe = b.foes[0];
    foe.hp = foe.maxHp = 1e6;
    foe.weak = [];
    foe.guard = 5;
    act(b, 'basic', 0);
    expect(foe.broken).toBe(false);
    expect(foe.guard).toBe(5);

    toHeroTurn(b);
    const me2 = b.heroes[b.current!];
    foe.weak = [me2.element!];
    const gauge = foe.gauge;
    act(b, 'basic', 0);
    expect(foe.broken).toBe(true);
    expect(foe.guard).toBe(0);
    expect(foe.gauge).toBeGreaterThan(gauge);
    expect(me).toBeDefined();
  });

  it('fires an ultimate only once the charge is full, and starts it over', () => {
    const b = fresh();
    for (const f of b.foes) f.hp = f.maxHp = 1e6;
    toHeroTurn(b);
    const i = b.current!;
    b.heroes[i].energy = b.heroes[i].ultCost - 1;
    expect(canUlt(b, i)).toBe(false);
    expect(ult(b, i, 0)).toBe(false);
    b.heroes[i].energy = b.heroes[i].ultCost;
    expect(ult(b, i, 0)).toBe(true);
    expect(b.heroes[i].energy).toBeLessThan(b.heroes[i].ultCost);
  });

  it('a fallen hero takes no more turns, and losing them all loses the fight', () => {
    const b = fresh();
    b.heroes[0].down = true;
    for (let i = 0; i < 20 && !b.result; i++) {
      if (step(b) === 'hero') {
        expect(b.current).not.toBe(0);
        act(b, 'basic', 0);
      }
    }
    const c = fresh();
    for (const f of c.foes) {
      f.atk = 1e6;
      f.hp = f.maxHp = 1e9;
    }
    autoBattle(c);
    expect(c.result).toBe('lost');
    expect(c.heroes.every((h) => h.down)).toBe(true);
  });

  it('the starting squad clears floor 1 on Auto through every wave, but not floor 30', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const b = autoBattle(fresh(1, seed));
      expect(b.result, `seed ${seed}`).toBe('won');
      expect(b.wave).toBe(b.waveCount);
      expect(b.foes.every((f) => f.down)).toBe(true);
    }
    const plan4 = floorPlan(4);
    expect(plan4.waves.length).toBeGreaterThan(1);
    expect(autoBattle(fresh(30, 1)).result).toBe('lost');
  });
});

describe('lowstar summons', () => {
  /** The worst luck: never a 5-star or 4-star unless the rules promise one. */
  const unlucky = () => 0.999;

  it('promises a 4-star every 10 pulls and a 5-star by the 40th', () => {
    let save: Save = { ...emptySave(), crystals: PITY5 * PULL_COST };
    const { save: after, pulls } = summon(save, PITY5, unlucky);
    expect(pulls).toHaveLength(PITY5);
    expect(after.crystals).toBe(0);
    pulls.forEach((p, i) => {
      const n = i + 1;
      if (n === PITY5) expect(p.stars).toBe(5);
      else if (n % PITY4 === 0) expect(p.stars).toBe(4);
      else expect(p.stars).toBe(1);
    });
    expect(after.pity5).toBe(0);
    save = after;
    expect(save.pulls).toBe(PITY5);
  });

  it('turns copies into stronger echoes and shards', () => {
    const save: Save = { ...emptySave(), crystals: 20 * PULL_COST };
    const { save: after, pulls } = summon(save, 20, () => 0.999);
    const copies = pulls.filter((p) => !p.isNew);
    expect(copies.length).toBeGreaterThan(0);
    const id = copies[0].id;
    expect(after.heroes[id].echo).toBeGreaterThan(0);
    expect(after.heroes[id].echo).toBeLessThanOrEqual(5);
    expect(after.shards).toBe(pulls.reduce((s, p) => s + p.shards, 0));
  });

  it('needs the crystals, and costs nothing else', () => {
    const save = { ...emptySave(), crystals: PULL_COST - 1 };
    expect(summon(save, 1, Math.random).pulls).toHaveLength(0);
    expect(emptySave().crystals).toBe(START_CRYSTALS);
    expect(summon(emptySave(), 10, makeRng(3)).pulls).toHaveLength(10);
  });
});

describe('lowstar heroes', () => {
  it('levels up for gold, up to the cap for its stars', () => {
    const id = STARTERS[0];
    let save: Save = { ...emptySave(), gold: 1e9 };
    save = levelUp(save, id);
    expect(save.heroes[id].level).toBe(2);
    expect(save.gold).toBe(1e9 - levelCost(1));
    save = levelUp(save, id, 999);
    expect(save.heroes[id].level).toBe(levelCap(1));
    const poor = { ...emptySave(), gold: 0 };
    expect(levelUp(poor, id).heroes[id].level).toBe(1);
  });

  it('promotes to the next star only at the level cap, for shards', () => {
    const id = STARTERS[0];
    let save: Save = { ...emptySave(), gold: 1e9, shards: promoteCost(1) };
    expect(promote(save, id).heroes[id].stars).toBe(1);
    save = levelUp(save, id, 99);
    save = promote(save, id);
    expect(save.heroes[id].stars).toBe(2);
    expect(save.shards).toBe(0);
    expect(statsOf(save, id).atk).toBeGreaterThan(statsOf(levelUp(emptySave(), id, 0), id).atk);
  });

  it('swaps heroes between squad slots', () => {
    const save = emptySave();
    const moved = setSlot(save, 0, STARTERS[3]);
    expect(moved.squad[0]).toBe(STARTERS[3]);
    expect(moved.squad[3]).toBe(STARTERS[0]);
    expect(setSlot(save, 0, 'nobody')).toBe(save);
  });
});

describe('lowstar floors and hurt heroes', () => {
  it('opens one floor past the best, and pays a first clear once', () => {
    const save = emptySave();
    expect(isOpen(save, 1)).toBe(true);
    expect(isOpen(save, 2)).toBe(false);
    const one = finishFloor(save, 1, true, [], makeRng(1));
    expect(one.first).toBe(true);
    expect(one.save.best).toBe(1);
    expect(one.save.gold).toBe(save.gold + floorReward(1, true).gold);
    const again = finishFloor(one.save, 1, true, [], makeRng(1));
    expect(again.first).toBe(false);
    expect(again.reward).toEqual(floorReward(1, false));
    const lost = finishFloor(one.save, 2, false, [], makeRng(1));
    expect(lost.save.best).toBe(1);
    expect(lost.reward.crystals).toBe(0);
  });

  it('always drops a trinket on a boss floor first clear', () => {
    const save = { ...emptySave(), best: 9 };
    const r = finishFloor(save, 10, true, [], () => 0.99);
    expect(r.trinket).not.toBeNull();
    expect(r.save.trinkets).toHaveLength(1);
  });

  it('a fallen hero sits out three floors, or comes back early for gold', () => {
    const id = STARTERS[1];
    let save = finishFloor(emptySave(), 1, true, [id], makeRng(1)).save;
    expect(save.heroes[id].hurt).toBe(HURT_FLOORS);
    expect(fighters(save)).not.toContain(id);
    save = finishFloor(save, 1, true, [], makeRng(1)).save;
    expect(save.heroes[id].hurt).toBe(HURT_FLOORS - 1);
    const paid = mend({ ...save, gold: 1e6 }, id);
    expect(paid.heroes[id].hurt).toBe(0);
    expect(paid.gold).toBe(1e6 - mendCost(save.heroes[id]));
    expect(mend({ ...save, gold: 0 }, id).heroes[id].hurt).toBe(HURT_FLOORS - 1);
  });

  it('lets the squad rest a floor for free only when every hero is hurt', () => {
    let save = emptySave();
    expect(mustRest(save)).toBe(false);
    expect(rest(save)).toBe(save);
    save = finishFloor(save, 1, false, [...STARTERS], makeRng(1)).save;
    expect(mustRest(save)).toBe(true);
    const rested = rest(save);
    for (const id of STARTERS) expect(rested.heroes[id].hurt).toBe(HURT_FLOORS - 1);
  });

  it('wears one trinket per hero and sells trinkets for gold', () => {
    const r = finishFloor({ ...emptySave(), best: 9 }, 10, true, [], () => 0.5);
    const t = r.trinket!;
    let save = equip(r.save, STARTERS[0], t.id);
    expect(save.heroes[STARTERS[0]].trinket).toBe(t.id);
    save = equip(save, STARTERS[1], t.id);
    expect(save.heroes[STARTERS[0]].trinket).toBeNull();
    expect(save.heroes[STARTERS[1]].trinket).toBe(t.id);
    const sold = sell(save, t.id);
    expect(sold.trinkets).toHaveLength(0);
    expect(sold.heroes[STARTERS[1]].trinket).toBeNull();
    expect(sold.gold).toBeGreaterThan(save.gold);
  });
});

describe('lowstar save', () => {
  it('starts over on junk', () => {
    for (const junk of [null, 3, 'x', [], {}, { v: 2 }, { v: 1, heroes: 'no' }]) {
      expect(parseSave(junk)).toEqual(emptySave());
    }
  });

  it('keeps a good save and checks every number', () => {
    const r = finishFloor(emptySave(), 1, true, [STARTERS[2]], makeRng(1)).save;
    expect(parseSave(JSON.parse(JSON.stringify(r)))).toEqual(r);
    const odd = parseSave({
      v: 1,
      crystals: -5,
      gold: 'lots',
      best: 9999,
      pity5: 400,
      heroes: { [STARTERS[0]]: { stars: 9, level: 500, echo: -2, hurt: 99, trinket: 77 }, ghost: { stars: 1 } },
      squad: [STARTERS[0], STARTERS[0], 'ghost'],
    });
    expect(odd.crystals).toBe(0);
    expect(odd.gold).toBe(300);
    expect(odd.best).toBe(9999);
    expect(odd.pity5).toBe(PITY5 - 1);
    expect(odd.heroes.ghost).toBeUndefined();
    const h = odd.heroes[STARTERS[0]];
    expect(h).toEqual({ stars: 5, level: levelCap(5), echo: 0, hurt: 3, trinket: null });
    expect(odd.squad).toEqual([STARTERS[0], null, null, null]);
  });
});
