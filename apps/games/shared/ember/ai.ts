/**
 * Emberwild's computer tribes (no React). Each turn a computer tribe spends its stars
 * (defenders first when it's under threat, then growing its cities, then a tech, then an
 * army), then moves every unit: take what it stands on, attack when the trade is good,
 * or march on the nearest village, enemy city or enemy unit. They know the map; they
 * play by the same rules as you. Harder tribes get more stars and take more risks.
 */
import { BUILDS, BUILD_ORDER, TECHS, TECH_ORDER, UNITS, isWater, type Build, type TechId, type UnitKind } from './data';
import {
  apply,
  type Action,
  buildsFor,
  canCapture,
  canResearch,
  citiesOf,
  endTurn,
  forecast,
  has,
  passable,
  reach,
  targets,
  techCost,
  trainFor,
  unitById,
  unitsOf,
  upkeep,
  visible,
  type City,
  type Game,
} from './game';
import { distance, neighbors } from './hex';

/** Told about each thing a computer tribe does, after it's done; the game is as it is right after. */
export type Watcher = (g: Game, a: Action) => void;
let watcher: Watcher | null = null;

/** Does an action, and tells whoever is watching. */
function act(g: Game, a: Action): string | null {
  const error = apply(g, a);
  if (!error && watcher) watcher(g, a);
  return error;
}

/**
 * Plays every computer tribe's turn until it's yours again (or the game ends). `watch`
 * hears about each thing they do, so the page can play it back.
 */
export function runComputers(g: Game, watch?: Watcher) {
  let guard = 0;
  watcher = watch ?? null;
  try {
    while (!g.over && !g.tribes[g.current]!.human && guard++ < 16) {
      playTurn(g);
      endTurn(g);
    }
  } finally {
    watcher = null;
  }
}

/** One computer tribe's whole turn (it doesn't end it). */
export function playTurn(g: Game) {
  const ix = g.current;
  const level = g.level;
  const risk = level === 'hard' ? -1 : level === 'normal' ? 0 : 2;

  spend(g, ix);
  // Ranged and heavy units first, so melee can finish off what they softened.
  const order = unitsOf(g, ix).sort((a, b) => UNITS[b.kind].range - UNITS[a.kind].range);
  for (const u of order) {
    if (g.over) return;
    if (!unitById(g, u.id)) continue;
    if (canCapture(g, u.id)) {
      act(g, { type: 'capture', unit: u.id });
      continue;
    }
    if (attackIfGood(g, u.id, risk)) continue;
    const goal = goalFor(g, u.id);
    if (goal !== null) stepToward(g, u.id, goal);
    if (unitById(g, u.id) && !UNITS[u.kind].heavy) attackIfGood(g, u.id, risk);
  }
  // Anything left over goes on the army, then the cities.
  spend(g, ix);
}

/** Threats: enemy units within 3 tiles of one of this tribe's cities. */
function threatened(g: Game, ix: number): City[] {
  return citiesOf(g, ix).filter((c) => g.units.some((u) => u.tribe !== ix && distance(g, u.at, c.at) <= 3));
}

function spend(g: Game, ix: number) {
  const me = g.tribes[ix]!;
  const level = g.level;
  const cities = citiesOf(g, ix);
  const armyWanted = cities.length * (level === 'easy' ? 1 : 2) + Math.floor(g.turn / (level === 'hard' ? 5 : 8));

  for (let guard = 0; guard < 40; guard++) {
    // 1. Defend a city with an enemy near and nobody home.
    const danger = threatened(g, ix).find((c) => !g.units.some((u) => u.at === c.at));
    if (danger && train(g, danger.id, ['warden', 'blade', 'spear', 'bow'])) continue;
    // 2. Grow: the cheapest people first.
    const grow = bestBuild(g, ix);
    if (grow && me.stars >= BUILDS[grow.build].cost && (BUILDS[grow.build].pop > 0 || me.stars >= BUILDS[grow.build].cost + 4)) {
      act(g, { type: 'build', tile: grow.tile, build: grow.build });
      continue;
    }
    // 3. Learn something useful.
    const tech = bestTech(g, ix);
    if (tech && me.stars >= techCost(g, ix, tech) && (level !== 'easy' || g.turn % 2 === 0)) {
      act(g, { type: 'research', tech });
      continue;
    }
    // 4. Raise an army.
    if (unitsOf(g, ix).length < armyWanted) {
      const city = [...cities].sort((a, b) => upkeep(g, a).used - upkeep(g, b).used).find((c) => trainFor(g, c.id).some((r) => r.ok));
      if (city && train(g, city.id, ['lancer', 'blade', 'trebuchet', 'rider', 'bow', 'warden', 'spear'])) continue;
    }
    break;
  }
}

/** Trains the first kind on the list the city can (with a little variety). */
function train(g: Game, cityId: number, prefer: UnitKind[]): boolean {
  const rows = trainFor(g, cityId).filter((r) => r.ok);
  const ok = prefer.filter((k) => rows.some((r) => r.kind === k));
  if (!ok.length) return false;
  // Mix in a cheaper unit now and then so armies aren't all one kind.
  const pick = ok.length > 1 && (g.turn + cityId) % 3 === 0 ? ok[1]! : ok[0]!;
  return act(g, { type: 'train', city: cityId, kind: pick }) === null;
}

/** The build that adds people most cheaply, anywhere on this tribe's land. */
function bestBuild(g: Game, ix: number): { tile: number; build: Build } | null {
  let best: { tile: number; build: Build; value: number } | null = null;
  for (let t = 0; t < g.tiles.length; t++) {
    for (const row of buildsFor(g, ix, t)) {
      if (row.why?.startsWith('Needs')) continue;
      const info = BUILDS[row.build];
      const value = (info.pop * 10 + (info.income ?? 0) * 8 + (info.score ? 3 : 0)) / info.cost - BUILD_ORDER.indexOf(row.build) * 0.01;
      if (!best || value > best.value) best = { tile: t, build: row.build, value };
    }
  }
  return best;
}

/** The tech worth most per star right now. */
function bestTech(g: Game, ix: number): TechId | null {
  const mine = (pred: (t: number) => boolean) => g.tiles.reduce((s, tile, t) => s + (tile.land !== null && citiesOf(g, ix).some((c) => c.id === tile.land) && pred(t) ? 1 : 0), 0);
  const resOnLand = (res: string) => mine((t) => g.tiles[t]!.res === res);
  const enemiesNear = threatened(g, ix).length;
  const villagesLeft = g.tiles.filter((t) => t.village).length;
  const value: Record<TechId, number> = {
    hunting: resOnLand('game') * 3 + 2,
    riding: 3 + Math.min(villagesLeft, 4),
    fishing: resOnLand('fish') * 3 + 1,
    climbing: 2,
    archery: 4 + enemiesNear * 2,
    forestry: mine((t) => g.tiles[t]!.t === 'forest' && !g.tiles[t]!.res && !g.tiles[t]!.build),
    shields: 3 + enemiesNear * 3,
    commerce: citiesOf(g, ix).length * 1.5,
    sailing: needsBoats(g, ix) ? 7 : 1,
    farming: resOnLand('crop') * 4,
    mining: resOnLand('ore') * 4,
    lore: 1.5,
    engineering: g.level === 'hard' ? 5 : 3,
    chivalry: 5,
    navigation: needsBoats(g, ix) ? 3 : 0.5,
    smithing: 5,
  };
  let best: TechId | null = null;
  let bestScore = 0;
  for (const tech of TECH_ORDER) {
    if (!canResearch(g, ix, tech)) continue;
    // A locked tech's value counts a little toward the one that opens it.
    const opens = TECH_ORDER.filter((t) => TECHS[t].needs === tech).reduce((s, t) => s + value[t] * 0.3, 0);
    const s = (value[tech] + opens) / techCost(g, ix, tech);
    if (s > bestScore) {
      best = tech;
      bestScore = s;
    }
  }
  return best;
}

/** Is there nothing left to take on foot? Then it's time for rafts. */
function needsBoats(g: Game, ix: number): boolean {
  if (has(g, ix, 'sailing')) return false;
  const home = citiesOf(g, ix)[0];
  if (!home) return false;
  const dist = walkDistances(g, ix, [home.at], false);
  const goals = g.tiles.map((t, i) => (t.village || (t.city !== null && g.cities.find((c) => c.id === t.city)?.tribe !== ix) ? i : -1)).filter((i) => i >= 0);
  return goals.length > 0 && goals.every((t) => dist[t] === Infinity);
}

/** Steps from the given tiles to every tile, by the tribe's passable land (and water if `boats`). */
function walkDistances(g: Game, ix: number, from: number[], boats = true): number[] {
  const out = g.tiles.map(() => Infinity);
  const queue: number[] = [];
  for (const t of from) {
    out[t] = 0;
    queue.push(t);
  }
  while (queue.length) {
    const t = queue.shift()!;
    for (const n of neighbors(g, t)) {
      if (out[n] !== Infinity) continue;
      const terrain = g.tiles[n]!.t;
      if (!passable(g, ix, terrain) || (!boats && isWater(terrain))) continue;
      out[n] = out[t]! + 1;
      queue.push(n);
    }
  }
  return out;
}

/** Where a unit should head: a city to guard, a village, an enemy city or an enemy unit. */
function goalFor(g: Game, unitId: number): number | null {
  const u = unitById(g, unitId)!;
  const ix = u.tribe;
  // Stay home if it's the only one guarding a city under threat.
  const home = citiesOf(g, ix).find((c) => c.at === u.at);
  if (home && threatened(g, ix).includes(home) && UNITS[u.kind].range === 1) return null;
  const dist = walkDistances(g, ix, [u.at]);
  const candidates: { t: number; weight: number }[] = [];
  g.tiles.forEach((tile, t) => {
    if (tile.village) candidates.push({ t, weight: 0 });
    const city = tile.city !== null ? g.cities.find((c) => c.id === tile.city) : undefined;
    if (city && city.tribe !== ix) candidates.push({ t, weight: 1 + (city.walls ? 2 : 0) });
  });
  for (const o of g.units) if (o.tribe !== ix && distance(g, o.at, u.at) <= 5) candidates.push({ t: o.at, weight: 1 });
  // Undefended cities under threat pull units back home.
  for (const c of threatened(g, ix)) if (!g.units.some((x) => x.at === c.at && x.tribe === ix)) candidates.push({ t: c.at, weight: -2 });
  let best: number | null = null;
  let bestCost = Infinity;
  for (const c of candidates) {
    const d = dist[c.t]!;
    if (d === Infinity) continue;
    // Someone else of ours is already standing on it: leave it to them.
    if (g.units.some((x) => x.at === c.t && x.tribe === ix && x.id !== u.id)) continue;
    const cost = d + c.weight;
    if (cost < bestCost) {
      best = c.t;
      bestCost = cost;
    }
  }
  return best;
}

/** Moves a unit to the reachable tile closest to its goal (preferring cover). */
function stepToward(g: Game, unitId: number, goal: number) {
  const u = unitById(g, unitId)!;
  const options = reach(g, unitId);
  if (!options.length || u.at === goal) return;
  const dist = walkDistances(g, u.tribe, [goal]);
  const now = dist[u.at]!;
  let best: number | null = null;
  let bestScore = Infinity;
  for (const t of options) {
    const d = dist[t]!;
    if (d === Infinity) continue;
    const terrain = g.tiles[t]!.t;
    const cover = terrain === 'forest' || terrain === 'hill' ? -0.3 : 0;
    const s = d + cover;
    if (s < bestScore) {
      best = t;
      bestScore = s;
    }
  }
  if (best !== null && dist[best]! < now) act(g, { type: 'move', unit: unitId, to: best });
}

/** Attacks the best target if the trade is good enough for this level. */
function attackIfGood(g: Game, unitId: number, risk: number): boolean {
  const u = unitById(g, unitId);
  if (!u) return false;
  const seen = visible(g, u.tribe);
  let best: { id: number; score: number } | null = null;
  for (const id of targets(g, unitId, seen)) {
    const foe = unitById(g, id)!;
    const f = forecast(g, u, foe);
    const dies = f.back >= u.hp;
    const s = f.kills ? 10 + UNITS[foe.kind].cost : dies ? -20 : f.dealt - f.back * 1.2;
    if (!best || s > best.score) best = { id, score: s };
  }
  if (!best || best.score <= risk) return false;
  return act(g, { type: 'attack', unit: unitId, target: best.id }) === null;
}
