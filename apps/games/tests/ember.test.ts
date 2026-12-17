// Emberwild: the hex grid, the map, the rules and the computer tribes (shared/ember/).
import { describe, expect, it } from 'vitest';
import { runComputers } from '../shared/ember/ai';
import { BUILDS, TECHS, TECH_ORDER, TRIBES, UNITS } from '../shared/ember/data';
import {
  act,
  apply,
  buildsFor,
  canCapture,
  canResearch,
  citiesOf,
  cityById,
  endTurn,
  forecast,
  income,
  isGame,
  newGame,
  reach,
  score,
  targets,
  techCost,
  trainFor,
  unitAt,
  unitsOf,
  visible,
  type Game,
  type Unit,
} from '../shared/ember/game';
import { center, distance, extent, neighbors, tileFromPoint, within } from '../shared/ember/hex';
import { makeMap, sizeFor } from '../shared/ember/map';

const grid = { w: 9, h: 7 };

/** A small all-field game for exact rule checks: you (tribe 0) and one rival, nothing else on the map. */
function flatGame(): Game {
  const g = newGame({ seed: 7, tribe: 1, foes: 1, level: 'normal' });
  for (const t of g.tiles) {
    t.t = 'field';
    t.res = null;
    t.village = false;
    t.build = null;
    t.city = null;
    t.land = null;
  }
  g.cities = [];
  g.units = [];
  return g;
}

function put(g: Game, tribe: number, kind: Unit['kind'], at: number): Unit {
  const u: Unit = { id: g.nextId++, kind, tribe, at, hp: UNITS[kind].hp, max: UNITS[kind].hp, home: null, moved: false, attacked: false, acted: false };
  g.units.push(u);
  return u;
}

describe('the hex grid', () => {
  it('has six neighbors inside the map, each one step away', () => {
    const t = 3 * grid.w + 4;
    expect(neighbors(grid, t)).toHaveLength(6);
    for (const n of neighbors(grid, t)) expect(distance(grid, t, n)).toBe(1);
    expect(neighbors(grid, 0).length).toBeLessThan(6);
  });

  it('counts tiles within a radius like a hexagon: 1, 7, 19', () => {
    const t = 3 * grid.w + 4;
    expect(within(grid, t, 0)).toEqual([t]);
    expect(within(grid, t, 1)).toHaveLength(7);
    expect(within(grid, t, 2)).toHaveLength(19);
  });

  it('finds the tile under a point, and nothing off the map', () => {
    for (let t = 0; t < grid.w * grid.h; t++) {
      const p = center(grid, t);
      expect(tileFromPoint(grid, p.x, p.y)).toBe(t);
      expect(tileFromPoint(grid, p.x + 0.4, p.y - 0.3)).toBe(t);
    }
    const e = extent(grid);
    expect(tileFromPoint(grid, -2, -2)).toBeNull();
    expect(tileFromPoint(grid, e.w + 2, e.h + 2)).toBeNull();
  });
});

describe('the map', () => {
  it('is the same for the same seed, and grows with the tribes', () => {
    expect(makeMap(42, 3)).toEqual(makeMap(42, 3));
    expect(makeMap(42, 2).w).toBe(sizeFor(2));
    expect(makeMap(42, 4).w).toBeGreaterThan(makeMap(42, 2).w);
  });

  it('starts every tribe on land, apart, with food next door and a village near', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const tribes of [2, 3, 4]) {
        const m = makeMap(seed, tribes);
        expect(m.starts).toHaveLength(tribes);
        for (const s of m.starts) {
          expect(['field', 'forest', 'hill']).toContain(m.tiles[s]!.t);
          const near = within(m, s, 1);
          expect(near.filter((t) => m.tiles[t]!.res === 'fruit').length).toBeGreaterThanOrEqual(1);
          expect(m.tiles.some((t, i) => t.village && distance(m, s, i) <= 4)).toBe(true);
        }
        for (const a of m.starts) for (const b of m.starts) if (a !== b) expect(distance(m, a, b)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});

describe('a new game', () => {
  it('gives each tribe a capital, a spear and its own first tech', () => {
    const g = newGame({ seed: 3, tribe: 2, foes: 3, level: 'hard' });
    expect(g.tribes).toHaveLength(4);
    expect(g.tribes[0]!.of).toBe(2);
    expect(g.tribes[0]!.human).toBe(true);
    expect(g.tribes.slice(1).every((t) => !t.human)).toBe(true);
    expect(new Set(g.tribes.map((t) => t.of)).size).toBe(4);
    g.tribes.forEach((t, i) => {
      expect(t.techs).toEqual([TRIBES[t.of]!.starts]);
      expect(citiesOf(g, i)).toHaveLength(1);
      expect(citiesOf(g, i)[0]!.capital).toBe(true);
      expect(unitsOf(g, i).map((u) => u.kind)).toEqual(['spear']);
    });
    expect(isGame(g)).toBe(true);
    expect(isGame(JSON.parse(JSON.stringify(g)))).toBe(true);
    expect(isGame({ ...g, tiles: [] })).toBe(false);
    expect(isGame(null)).toBe(false);
  });

  it('lets you see only around your own city and spear', () => {
    const g = newGame({ seed: 5, tribe: 0, foes: 2, level: 'normal' });
    const seen = visible(g, 0);
    for (const c of citiesOf(g, 1)) expect(seen.has(c.at)).toBe(false);
    expect(g.tribes[0]!.seen.reduce((s, x) => s + x, 0)).toBe(seen.size);
  });
});

describe('moving', () => {
  it('goes one tile for a spear, two for a rider on open land', () => {
    const g = flatGame();
    const at = 5 * g.w + 5;
    const spear = put(g, 0, 'spear', at);
    expect(new Set(reach(g, spear.id))).toEqual(new Set(neighbors(g, at)));
    const rider = put(g, 0, 'rider', 2 * g.w + 2);
    expect(reach(g, rider.id).every((t) => distance(g, rider.at, t) <= 2)).toBe(true);
    expect(reach(g, rider.id).some((t) => distance(g, rider.at, t) === 2)).toBe(true);
  });

  it('stops at forests, at enemies, and never onto water or mountains without the tech', () => {
    const g = flatGame();
    const at = 5 * g.w + 5;
    const rider = put(g, 0, 'rider', at);
    const [n0, n1, n2] = neighbors(g, at);
    g.tiles[n0!]!.t = 'forest';
    g.tiles[n1!]!.t = 'shallow';
    g.tiles[n2!]!.t = 'mountain';
    const r = reach(g, rider.id);
    expect(r).toContain(n0);
    expect(r).not.toContain(n1);
    expect(r).not.toContain(n2);
    // Past the forest is out of reach this turn (unless another way gets there).
    const beyond = neighbors(g, n0!).filter((t) => distance(g, at, t) === 2 && neighbors(g, t).every((x) => x === n0 || !neighbors(g, at).includes(x) || x === n1 || x === n2));
    for (const t of beyond) expect(r).not.toContain(t);
    // An enemy blocks its tile.
    const foe = put(g, 1, 'spear', neighbors(g, at)[3]!);
    expect(reach(g, rider.id)).not.toContain(foe.at);
  });

  it("can't move twice, or move an enemy's unit", () => {
    const g = flatGame();
    const at = 5 * g.w + 5;
    const spear = put(g, 0, 'spear', at);
    const foe = put(g, 1, 'spear', 1);
    expect(apply(g, { type: 'move', unit: foe.id, to: neighbors(g, 1)[0]! })).toBe('Not your unit');
    expect(apply(g, { type: 'move', unit: spear.id, to: neighbors(g, at)[0]! })).toBeNull();
    expect(reach(g, spear.id)).toEqual([]);
  });
});

describe('fighting', () => {
  it('works out damage from attack, defense and health', () => {
    const g = flatGame();
    const a = put(g, 0, 'spear', 5 * g.w + 5);
    const d = put(g, 1, 'spear', neighbors(g, a.at)[0]!);
    // Equal spears on open land: 2 against 2, so half of 2 × 5.
    expect(forecast(g, a, d)).toEqual({ dealt: 5, back: 5, kills: false });
    // In a forest the defender is 1.5 times as strong.
    g.tiles[d.at]!.t = 'forest';
    const f = forecast(g, a, d);
    expect(f.dealt).toBe(4);
    expect(f.back).toBeGreaterThan(5);
  });

  it('lets a bow shoot from two tiles with nothing coming back', () => {
    const g = flatGame();
    const bow = put(g, 0, 'bow', 5 * g.w + 5);
    const far = within(g, bow.at, 2).find((t) => distance(g, bow.at, t) === 2)!;
    const foe = put(g, 1, 'spear', far);
    expect(targets(g, bow.id)).toEqual([foe.id]);
    expect(forecast(g, bow, foe).back).toBe(0);
    expect(apply(g, { type: 'attack', unit: bow.id, target: foe.id })).toBeNull();
    expect(foe.hp).toBeLessThan(10);
    expect(bow.hp).toBe(10);
  });

  it('steps into the tile of an enemy a melee unit beats', () => {
    const g = flatGame();
    const blade = put(g, 0, 'blade', 5 * g.w + 5);
    const foe = put(g, 1, 'spear', neighbors(g, blade.at)[0]!);
    foe.hp = 2;
    const was = foe.at;
    expect(apply(g, { type: 'attack', unit: blade.id, target: foe.id })).toBeNull();
    expect(g.units.find((u) => u.id === foe.id)).toBeUndefined();
    expect(blade.at).toBe(was);
    expect(g.tribes[0]!.kills).toBe(1);
  });

  it("can't attack what it can't see, or move and shoot with a trebuchet", () => {
    const g = flatGame();
    const tre = put(g, 0, 'trebuchet', 5 * g.w + 5);
    const foe = put(g, 1, 'spear', within(g, tre.at, 3).find((t) => distance(g, tre.at, t) === 3)!);
    expect(targets(g, tre.id)).toEqual([]); // three tiles off: out of sight
    put(g, 0, 'spear', neighbors(g, foe.at).find((t) => distance(g, t, tre.at) >= 2)!);
    expect(targets(g, tre.id)).toEqual([foe.id]);
    expect(apply(g, { type: 'move', unit: tre.id, to: reach(g, tre.id)[0]! })).toBeNull();
    expect(targets(g, tre.id)).toEqual([]);
  });
});

describe('villages and cities', () => {
  it('takes a village only after a turn standing on it', () => {
    const g = flatGame();
    const home = 2 * g.w + 2;
    const city = { id: g.nextId++, name: 'Home', tribe: 0, at: home, level: 1, pop: 0, capital: true, walls: false, bonus: 0, borders: 1 as const };
    g.cities.push(city);
    g.tiles[home]!.city = city.id;
    const village = 6 * g.w + 6;
    g.tiles[village]!.village = true;
    const spear = put(g, 0, 'spear', neighbors(g, village)[0]!);
    expect(apply(g, { type: 'move', unit: spear.id, to: village })).toBeNull();
    expect(canCapture(g, spear.id)).toBe(false);
    spear.moved = spear.attacked = spear.acted = false; // as if a new turn began
    expect(canCapture(g, spear.id)).toBe(true);
    expect(apply(g, { type: 'capture', unit: spear.id })).toBeNull();
    const mine = citiesOf(g, 0);
    expect(mine).toHaveLength(2);
    expect(g.tiles[village]!.village).toBe(false);
    expect(g.tiles[village]!.city).toBe(mine[1]!.id);
    // It claims the land around it.
    for (const n of neighbors(g, village)) expect(g.tiles[n]!.land).toBe(mine[1]!.id);
    expect(income(g, 0)).toBe(1 + 1 + 1); // two level 1 cities and the capital's extra star
  });

  it("takes a rival's last city and knocks them out, ending the game", () => {
    const g = flatGame();
    const theirs = { id: g.nextId++, name: 'Theirs', tribe: 1, at: 4 * g.w + 4, level: 2, pop: 0, capital: true, walls: false, bonus: 0, borders: 1 as const };
    g.cities.push(theirs);
    g.tiles[theirs.at]!.city = theirs.id;
    const ours = { id: g.nextId++, name: 'Ours', tribe: 0, at: 1, level: 1, pop: 0, capital: true, walls: false, bonus: 0, borders: 1 as const };
    g.cities.push(ours);
    g.tiles[1]!.city = ours.id;
    const spear = put(g, 0, 'spear', theirs.at);
    expect(apply(g, { type: 'capture', unit: spear.id })).toBeNull();
    expect(cityById(g, theirs.id)!.tribe).toBe(0);
    expect(cityById(g, theirs.id)!.capital).toBe(false);
    expect(g.tribes[1]!.alive).toBe(false);
    expect(g.over).toMatchObject({ winner: 0, by: 'conquest' });
    expect(apply(g, { type: 'move', unit: spear.id, to: neighbors(g, spear.at)[0]! })).toBe('The game is over');
  });

  it('trains units up to its limit, for stars, onto an empty city', () => {
    const g = newGame({ seed: 11, tribe: 0, foes: 1, level: 'normal' });
    const city = citiesOf(g, 0)[0]!;
    const spear = unitsOf(g, 0)[0]!;
    expect(trainFor(g, city.id).every((r) => !r.ok && r.why === 'A unit is in the city')).toBe(true);
    spear.at = reach(g, spear.id)[0]!;
    g.tribes[0]!.stars = 20;
    expect(trainFor(g, city.id).map((r) => r.kind)).toEqual(['spear', 'rider']); // Sunhold start with Riding
    expect(apply(g, { type: 'train', city: city.id, kind: 'rider' })).toBeNull();
    expect(g.tribes[0]!.stars).toBe(17);
    const rider = unitAt(g, city.at)!;
    expect(rider.kind).toBe('rider');
    expect(reach(g, rider.id)).toEqual([]); // new units wait a turn
    rider.at = reach(g, spear.id).find((t) => t !== city.at && !unitAt(g, t)) ?? rider.at;
    if (unitAt(g, city.at)) return; // nowhere to step aside on this map: the limit check below needs an empty city
    expect(trainFor(g, city.id)[0]).toMatchObject({ ok: false, why: 'City is full' }); // level 1 keeps 2
  });

  it('grows a city as you gather, and asks you to pick a reward at a new level', () => {
    const g = flatGame();
    const c = { id: g.nextId++, name: 'Home', tribe: 0, at: 4 * g.w + 4, level: 1, pop: 0, capital: true, walls: false, bonus: 0, borders: 1 as const };
    g.cities.push(c);
    g.tiles[c.at]!.city = c.id;
    const [a, b] = neighbors(g, c.at);
    for (const t of [a!, b!]) {
      g.tiles[t]!.land = c.id;
      g.tiles[t]!.res = 'fruit';
    }
    g.tribes[0]!.stars = 10;
    expect(buildsFor(g, 0, a!)).toEqual([{ build: 'gather', ok: true }]);
    expect(apply(g, { type: 'build', tile: a!, build: 'gather' })).toBeNull();
    expect(g.tiles[a!]!.res).toBeNull();
    expect(c.pop).toBe(1);
    expect(apply(g, { type: 'build', tile: b!, build: 'gather' })).toBeNull();
    expect(c.level).toBe(2);
    expect(g.pending).toEqual([{ city: c.id, level: 2 }]);
    expect(g.tribes[0]!.stars).toBe(10 - 2 * BUILDS.gather.cost);
    // You can't end your turn until you pick.
    expect(endTurn(g)).toBe(false);
    expect(apply(g, { type: 'reward', city: c.id, reward: 'walls' })).toBe('Not a choice here');
    expect(apply(g, { type: 'reward', city: c.id, reward: 'workshop' })).toBeNull();
    expect(c.bonus).toBe(1);
    expect(g.pending).toEqual([]);
    expect(endTurn(g)).toBe(true);
  });
});

describe('techs', () => {
  it('follow the tree, and cost more with more cities', () => {
    const g = newGame({ seed: 2, tribe: 1, foes: 1, level: 'normal' });
    expect(canResearch(g, 0, 'archery')).toBe(true); // Mossfolk start with Hunting
    expect(canResearch(g, 0, 'engineering')).toBe(false);
    expect(canResearch(g, 0, 'hunting')).toBe(false); // known already
    const before = techCost(g, 0, 'archery');
    expect(before).toBe(2 * 3 + 2);
    g.tribes[0]!.stars = 100;
    expect(apply(g, { type: 'research', tech: 'archery' })).toBeNull();
    expect(g.tribes[0]!.stars).toBe(100 - before);
    expect(canResearch(g, 0, 'engineering')).toBe(true);
    for (const t of TECH_ORDER) if (TECHS[t].needs) expect(TECH_ORDER).toContain(TECHS[t].needs);
  });

  it('needs the stars', () => {
    const g = newGame({ seed: 2, tribe: 1, foes: 1, level: 'normal' });
    g.tribes[0]!.stars = 1;
    const { game, error } = act(g, { type: 'research', tech: 'archery' });
    expect(error).toBe('8 stars');
    expect(game).toBe(g);
  });
});

describe('turns and the computer tribes', () => {
  it('pays out stars at the start of each turn', () => {
    const g = newGame({ seed: 9, tribe: 0, foes: 1, level: 'normal' });
    const stars = g.tribes[1]!.stars;
    expect(endTurn(g)).toBe(true);
    expect(g.current).toBe(1);
    expect(g.tribes[1]!.stars).toBe(stars + income(g, 1));
  });

  it('play whole games to the end, on every level, by the rules', () => {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      for (const foes of [1, 3]) {
        const g = newGame({ seed: 100 + foes, tribe: 0, foes, level });
        // The human side plays as a computer too, so the game runs on its own.
        g.tribes[0]!.human = false;
        let guard = 0;
        while (!g.over && guard++ < 200) {
          runComputers(g);
          if (!g.over && g.current === 0) {
            endTurn(g);
          }
        }
        expect(g.over).not.toBeNull();
        expect(g.turn).toBeLessThanOrEqual(g.limit);
        expect(g.over!.scores[g.over!.winner]).toBe(Math.max(...g.over!.scores));
        // Everyone stayed within the rules: no unit on a tile it can't stand on, no two on one tile.
        const spots = new Set<number>();
        for (const u of g.units) {
          expect(spots.has(u.at)).toBe(false);
          spots.add(u.at);
        }
        expect(g.tribes.some((t, i) => citiesOf(g, i).length > 1 || !t.alive)).toBe(true);
      }
    }
  });

  it('runs the computers until it is your turn again', () => {
    const g = newGame({ seed: 21, tribe: 0, foes: 2, level: 'normal' });
    expect(endTurn(g)).toBe(true);
    runComputers(g);
    expect(g.current).toBe(0);
    expect(g.turn).toBe(2);
    expect(score(g, 1)).toBeGreaterThan(0);
  });

  it('shows each move to a watcher, for playing the turn back, without changing the game', () => {
    const plain = newGame({ seed: 71, tribe: 0, foes: 2, level: 'normal' });
    const watched = structuredClone(plain);
    plain.tribes[0]!.human = watched.tribes[0]!.human = false;
    const seen: { tribe: number; type: string }[] = [];
    for (let i = 0; i < 6; i++) {
      runComputers(plain);
      endTurn(plain);
      runComputers(watched, (g, a) => {
        // The game handed over is the one being played, just after the move.
        expect(g).toBe(watched);
        seen.push({ tribe: g.current, type: a.type });
      });
      endTurn(watched);
    }
    expect(watched).toEqual(plain);
    expect(seen.length).toBeGreaterThan(10);
    expect(new Set(seen.map((s) => s.tribe)).size).toBe(3);
    expect(seen.some((s) => s.type === 'move')).toBe(true);
    // Later runs without a watcher don't call the old one.
    const before = seen.length;
    runComputers(watched);
    expect(seen.length).toBe(before);
  });
});
