/**
 * Emberwild's rules (no React). One game, played on one phone: you are tribe 0, the
 * computer plays the rest (shared/ember/ai.ts).
 *
 * - **Stars** are the money. Each turn a tribe gets each city's level, +1 for its capital,
 *   plus workshops, bazaars and markets.
 * - **Cities** claim the land around them. Spending stars on that land (picking berries,
 *   hunting, fishing, farms, mines, lumber camps) adds people; a city with level + 1
 *   people grows a level and picks one of two rewards.
 * - **Units** move, then may attack (heavy ones do one or the other). Entering a forest,
 *   hill or mountain, the water or the land from the water, or a tile next to an enemy,
 *   ends a move. A unit that does nothing for a turn heals.
 * - **Combat**: each side's force is its attack (or defense, times the land's or city's
 *   bonus) scaled by its health. The attacker deals its share of attack × 5; the defender,
 *   if it survives and can reach, hits back with its share of defense × 5. A melee winner
 *   steps into the tile it cleared.
 * - **Capture**: a unit that starts its turn on a village or an enemy city can take it.
 *   A tribe with no cities is out.
 * - **Techs** unlock units, buildings and ways across mountains and water. They cost more
 *   the higher their tier and the more cities you have.
 * - The game ends when one tribe is left, or after the turn limit, when the highest score
 *   wins.
 */
import {
  BUILDS,
  LEVEL_INFO,
  LONGSHIP,
  RAFT,
  REWARD,
  TECHS,
  TERRAIN,
  TRIBES,
  TURN_LIMIT,
  UNITS,
  UNIT_ORDER,
  isWater,
  rewardsFor,
  type Build,
  type Level,
  type Resource,
  type Reward,
  type TechId,
  type Terrain,
  type UnitKind,
} from './data';
import { distance, neighbors, within, type Grid } from './hex';
import { makeMap } from './map';

export interface Tile {
  t: Terrain;
  res: Resource | null;
  village: boolean;
  build: Build | null;
  /** The city standing here. */
  city: number | null;
  /** The city whose land this is. */
  land: number | null;
}

export interface City {
  id: number;
  name: string;
  tribe: number;
  at: number;
  level: number;
  pop: number;
  capital: boolean;
  walls: boolean;
  /** Stars a turn from rewards (workshop, bazaar). */
  bonus: number;
  borders: 1 | 2;
}

export interface Unit {
  id: number;
  kind: UnitKind;
  tribe: number;
  at: number;
  hp: number;
  max: number;
  /** The city that keeps it (counts toward its limit). */
  home: number | null;
  moved: boolean;
  attacked: boolean;
  /** Did anything this turn (moved, attacked or captured): it won't heal next turn. */
  acted: boolean;
}

export interface Tribe {
  /** Which of TRIBES. */
  of: number;
  human: boolean;
  stars: number;
  techs: TechId[];
  /** Tiles this tribe has ever seen, 1 or 0. */
  seen: number[];
  alive: boolean;
  /** Score from shrines and gardens. */
  bonus: number;
  /** The next name from its list. */
  names: number;
  kills: number;
}

export interface LogEntry {
  turn: number;
  tribe: number;
  text: string;
  /** Something that happened to you, the human. */
  you?: boolean;
  at?: number;
}

export interface Over {
  winner: number;
  by: 'conquest' | 'score';
  scores: number[];
}

export interface Game extends Grid {
  v: 1;
  seed: number;
  level: Level;
  limit: number;
  tiles: Tile[];
  cities: City[];
  units: Unit[];
  tribes: Tribe[];
  turn: number;
  /** Whose turn it is. */
  current: number;
  /** Your cities' level-ups waiting for a reward pick. */
  pending: { city: number; level: number }[];
  over: Over | null;
  nextId: number;
  log: LogEntry[];
}

export interface NewGame {
  seed: number;
  /** Your tribe, one of TRIBES. */
  tribe: number;
  /** Computer tribes, 1 to 3. */
  foes: number;
  level: Level;
}

export function newGame({ seed, tribe, foes, level }: NewGame): Game {
  const count = Math.min(3, Math.max(1, foes)) + 1;
  const picks = [tribe, ...[0, 1, 2, 3].filter((i) => i !== tribe)].slice(0, count);
  const plan = makeMap(seed, count);
  const g: Game = {
    v: 1,
    seed,
    level,
    limit: TURN_LIMIT,
    w: plan.w,
    h: plan.h,
    tiles: plan.tiles.map((t) => ({ ...t, build: null, city: null, land: null })),
    cities: [],
    units: [],
    tribes: picks.map((of, i) => ({
      of,
      human: i === 0,
      stars: i === 0 ? 5 : LEVEL_INFO[level].start,
      techs: [TRIBES[of]!.starts],
      seen: plan.tiles.map(() => 0),
      alive: true,
      bonus: 0,
      names: 0,
      kills: 0,
    })),
    turn: 1,
    current: 0,
    pending: [],
    over: null,
    nextId: 1,
    log: [],
  };
  plan.starts.forEach((at, i) => {
    const city = found(g, i, at);
    city.capital = true;
    spawn(g, i, 'spear', at, city.id);
  });
  g.tribes.forEach((_, i) => look(g, i));
  return g;
}

// ---------------------------------------------------------------- looking up

export const cityById = (g: Game, id: number | null) => (id === null ? undefined : g.cities.find((c) => c.id === id));
export const unitById = (g: Game, id: number) => g.units.find((u) => u.id === id);
export const unitAt = (g: Game, t: number) => g.units.find((u) => u.at === t);
export const has = (g: Game, ix: number, tech: TechId) => g.tribes[ix]!.techs.includes(tech);
export const citiesOf = (g: Game, ix: number) => g.cities.filter((c) => c.tribe === ix);
export const unitsOf = (g: Game, ix: number) => g.units.filter((u) => u.tribe === ix);
/** The tribe whose land a tile is, or null. */
export const ownerOf = (g: Game, t: number) => cityById(g, g.tiles[t]!.land)?.tribe ?? null;
export const tribeName = (g: Game, ix: number) => TRIBES[g.tribes[ix]!.of]!.name;
export const tribeInfo = (g: Game, ix: number) => TRIBES[g.tribes[ix]!.of]!;

/** Stars a city brings in each turn. */
export function cityIncome(g: Game, c: City): number {
  const markets = g.tiles.filter((t) => t.land === c.id && t.build === 'market').length;
  return c.level + (c.capital ? 1 : 0) + c.bonus + markets * (BUILDS.market.income ?? 0);
}

/** Stars a tribe brings in each turn. */
export function income(g: Game, ix: number): number {
  const bonus = g.tribes[ix]!.human ? 0 : LEVEL_INFO[g.level].bonus;
  return citiesOf(g, ix).reduce((s, c) => s + cityIncome(g, c), 0) + bonus;
}

/** Units a city keeps, and how many it may. */
export function upkeep(g: Game, c: City): { used: number; max: number } {
  return { used: g.units.filter((u) => u.home === c.id && u.tribe === c.tribe).length, max: c.level + 1 };
}

export function techCost(g: Game, ix: number, tech: TechId): number {
  return TECHS[tech].tier * (citiesOf(g, ix).length + 2) + 2;
}

export function canResearch(g: Game, ix: number, tech: TechId): boolean {
  const need = TECHS[tech].needs;
  return !has(g, ix, tech) && (need === null || has(g, ix, need));
}

/** How a unit fights where it stands: on water it's a raft or a longship. */
export function statsOf(g: Game, u: Unit): { name: string; attack: number; defense: number; move: number; range: number } {
  const base = UNITS[u.kind];
  if (isWater(g.tiles[u.at]!.t)) {
    const boat = has(g, u.tribe, 'navigation') ? LONGSHIP : RAFT;
    return { name: `${base.name} (${boat.name.toLowerCase()})`, attack: boat.attack, defense: boat.defense, move: boat.move, range: boat.range };
  }
  return { name: base.name, attack: base.attack, defense: base.defense, move: base.move, range: base.range };
}

/** Can this tribe's units stand on this kind of land at all? */
export function passable(g: Game, ix: number, t: Terrain): boolean {
  if (t === 'mountain') return has(g, ix, 'climbing');
  if (t === 'shallow') return has(g, ix, 'sailing');
  if (t === 'deep') return has(g, ix, 'navigation');
  return true;
}

// ---------------------------------------------------------------- seeing

/** What a tribe can see right now. */
export function visible(g: Game, ix: number): Set<number> {
  const out = new Set<number>();
  for (const u of unitsOf(g, ix)) {
    // A unit sees one tile round, two from a hill or a mountain, and as far as it shoots (two at most).
    const tall = g.tiles[u.at]!.t === 'hill' || g.tiles[u.at]!.t === 'mountain';
    for (const t of within(g, u.at, Math.max(tall ? 2 : 1, Math.min(2, statsOf(g, u).range)))) out.add(t);
  }
  for (const c of citiesOf(g, ix)) for (const t of within(g, c.at, c.borders + 1)) out.add(t);
  return out;
}

/** Marks what a tribe sees now as seen. */
function look(g: Game, ix: number) {
  const seen = g.tribes[ix]!.seen;
  for (const t of visible(g, ix)) seen[t] = 1;
}

// ---------------------------------------------------------------- moving

/**
 * Where a unit can move this turn. Each step costs 1; stepping into a forest, hill or
 * mountain, onto or off the water, or next to an enemy, ends the move. Your own units can
 * be walked through but not stood on; enemies block.
 */
export function reach(g: Game, unitId: number): number[] {
  const u = unitById(g, unitId);
  if (!u || u.moved || u.attacked) return [];
  const start = g.tiles[u.at]!;
  const points = statsOf(g, u).move;
  const startWater = isWater(start.t);
  const enemyNear = (t: number) => neighbors(g, t).some((n) => g.units.some((o) => o.at === n && o.tribe !== u.tribe));
  const best = new Map<number, number>([[u.at, points]]);
  const queue = [u.at];
  const out = new Set<number>();
  while (queue.length) {
    const t = queue.shift()!;
    const left = best.get(t)!;
    if (left <= 0) continue;
    for (const n of neighbors(g, t)) {
      const tile = g.tiles[n]!;
      if (!passable(g, u.tribe, tile.t)) continue;
      const other = unitAt(g, n);
      if (other && other.tribe !== u.tribe) continue;
      let after = left - 1;
      const water = isWater(tile.t);
      if (water !== startWater) after = 0;
      else if (!water && (tile.t === 'forest' || tile.t === 'hill' || tile.t === 'mountain')) after = 0;
      if (enemyNear(n)) after = 0;
      if (!other) out.add(n);
      if ((best.get(n) ?? -1) < after) {
        best.set(n, after);
        queue.push(n);
      }
    }
  }
  out.delete(u.at);
  return [...out];
}

/** The enemy units a unit could attack now (only ones its tribe can see). */
export function targets(g: Game, unitId: number, seen = visible(g, unitById(g, unitId)?.tribe ?? 0)): number[] {
  const u = unitById(g, unitId);
  if (!u || u.attacked || (u.moved && UNITS[u.kind].heavy)) return [];
  const range = statsOf(g, u).range;
  return g.units.filter((o) => o.tribe !== u.tribe && seen.has(o.at) && distance(g, u.at, o.at) <= range).map((o) => o.id);
}

/** The defense bonus where a unit stands: the land's, or a city's (more with walls). */
export function defenseBonus(g: Game, u: Unit): number {
  const tile = g.tiles[u.at]!;
  const city = cityById(g, tile.city);
  const fromCity = city && city.tribe === u.tribe ? (city.walls ? 2.5 : 1.5) : 1;
  const fromLand = isWater(tile.t) ? 1 : TERRAIN[tile.t].defense;
  return Math.max(fromCity, fromLand);
}

/** What an attack would do: damage dealt, damage back (0 if the defender dies or can't reach). */
export function forecast(g: Game, attacker: Unit, defender: Unit): { dealt: number; back: number; kills: boolean } {
  const a = statsOf(g, attacker);
  const d = statsOf(g, defender);
  const aForce = a.attack * (attacker.hp / attacker.max);
  const dForce = d.defense * (defender.hp / defender.max) * defenseBonus(g, defender);
  const total = aForce + dForce || 1;
  const dealt = Math.max(1, Math.round((aForce / total) * a.attack * 5));
  const kills = dealt >= defender.hp;
  const reaches = distance(g, attacker.at, defender.at) <= d.range;
  const back = kills || !reaches ? 0 : Math.round((dForce / total) * d.defense * 5);
  return { dealt, back, kills };
}

/** Can a unit take the village or city it stands on? It must have been there since its turn began. */
export function canCapture(g: Game, unitId: number): boolean {
  const u = unitById(g, unitId);
  if (!u || u.moved || u.attacked) return false;
  const tile = g.tiles[u.at]!;
  if (tile.village) return true;
  const city = cityById(g, tile.city);
  return !!city && city.tribe !== u.tribe;
}

// ---------------------------------------------------------------- building

/** What can be built on a tile, by the tribe whose land it is (and has the tech or not). */
export function buildsFor(g: Game, ix: number, t: number): { build: Build; ok: boolean; why?: string }[] {
  const tile = g.tiles[t]!;
  if (tile.city !== null || ownerOf(g, t) !== ix || tile.build) return [];
  const out: { build: Build; ok: boolean; why?: string }[] = [];
  for (const [b, info] of Object.entries(BUILDS) as [Build, (typeof BUILDS)[Build]][]) {
    const fits = 'res' in info.on ? tile.res === info.on.res : !tile.res && info.on.terrain.includes(tile.t);
    if (!fits) continue;
    if (info.tech && !has(g, ix, info.tech)) out.push({ build: b, ok: false, why: `Needs ${TECHS[info.tech].name}` });
    else if (g.tribes[ix]!.stars < info.cost) out.push({ build: b, ok: false, why: `${info.cost} stars` });
    else out.push({ build: b, ok: true });
  }
  return out;
}

/** The units a city can train now, and why not for the rest. */
export function trainFor(g: Game, cityId: number): { kind: UnitKind; ok: boolean; why?: string }[] {
  const c = cityById(g, cityId);
  if (!c) return [];
  const full = upkeep(g, c);
  const blocked = !!unitAt(g, c.at);
  return UNIT_ORDER.filter((k) => !UNITS[k].tech || has(g, c.tribe, UNITS[k].tech!)).map((kind) => {
    if (full.used >= full.max) return { kind, ok: false, why: 'City is full' };
    if (blocked) return { kind, ok: false, why: 'A unit is in the city' };
    if (g.tribes[c.tribe]!.stars < UNITS[kind].cost) return { kind, ok: false, why: `${UNITS[kind].cost} stars` };
    return { kind, ok: true };
  });
}

// ---------------------------------------------------------------- actions

export type Action =
  | { type: 'move'; unit: number; to: number }
  | { type: 'attack'; unit: number; target: number }
  | { type: 'capture'; unit: number }
  | { type: 'train'; city: number; kind: UnitKind }
  | { type: 'build'; tile: number; build: Build }
  | { type: 'research'; tech: TechId }
  | { type: 'reward'; city: number; reward: Reward };

/** Does an action for the tribe whose turn it is, changing `g`. Returns why not, or null. */
export function apply(g: Game, a: Action): string | null {
  if (g.over) return 'The game is over';
  const ix = g.current;
  const me = g.tribes[ix]!;
  switch (a.type) {
    case 'move': {
      const u = unitById(g, a.unit);
      if (!u || u.tribe !== ix) return 'Not your unit';
      if (!reach(g, u.id).includes(a.to)) return "Can't move there";
      u.at = a.to;
      u.moved = true;
      u.acted = true;
      look(g, ix);
      return null;
    }
    case 'attack': {
      const u = unitById(g, a.unit);
      const foe = unitById(g, a.target);
      if (!u || u.tribe !== ix || !foe) return 'Not your unit';
      if (!targets(g, u.id).includes(foe.id)) return "Can't attack that";
      const f = forecast(g, u, foe);
      const melee = statsOf(g, u).range === 1 && distance(g, u.at, foe.at) === 1;
      const was = foe.at;
      foe.hp -= f.dealt;
      u.hp -= f.back;
      u.attacked = true;
      u.moved = true;
      u.acted = true;
      const you = g.tribes[foe.tribe]!.human || me.human;
      if (foe.hp <= 0) {
        g.units = g.units.filter((x) => x.id !== foe.id);
        me.kills++;
        note(g, ix, `${tribeName(g, ix)}'s ${UNITS[u.kind].name} beat ${tribeName(g, foe.tribe)}'s ${UNITS[foe.kind].name}.`, you, was);
        if (melee && u.hp > 0 && passable(g, ix, g.tiles[was]!.t)) {
          u.at = was;
          look(g, ix);
        }
      } else if (!me.human && g.tribes[foe.tribe]!.human) {
        note(g, ix, `${tribeName(g, ix)}'s ${UNITS[u.kind].name} hit your ${UNITS[foe.kind].name} (−${f.dealt}).`, true, was);
      }
      if (u.hp <= 0) {
        g.units = g.units.filter((x) => x.id !== u.id);
        g.tribes[foe.tribe]!.kills++;
        note(g, ix, `${tribeName(g, ix)}'s ${UNITS[u.kind].name} fell attacking.`, you, was);
      }
      return null;
    }
    case 'capture': {
      const u = unitById(g, a.unit);
      if (!u || u.tribe !== ix || !canCapture(g, u.id)) return "Can't take this";
      const tile = g.tiles[u.at]!;
      u.moved = true;
      u.attacked = true;
      u.acted = true;
      if (tile.village) {
        tile.village = false;
        const c = found(g, ix, u.at);
        note(g, ix, `${tribeName(g, ix)} took a village: ${c.name}.`, me.human, u.at);
      } else {
        const c = cityById(g, tile.city)!;
        const from = c.tribe;
        c.tribe = ix;
        c.capital = false;
        note(g, ix, `${tribeName(g, ix)} took ${c.name} from ${tribeName(g, from)}.`, me.human || g.tribes[from]!.human, u.at);
        if (!citiesOf(g, from).length) knockOut(g, from, ix);
      }
      look(g, ix);
      checkOver(g);
      return null;
    }
    case 'train': {
      const c = cityById(g, a.city);
      if (!c || c.tribe !== ix) return 'Not your city';
      const row = trainFor(g, c.id).find((r) => r.kind === a.kind);
      if (!row?.ok) return row?.why ?? "Can't train that";
      me.stars -= UNITS[a.kind].cost;
      const u = spawn(g, ix, a.kind, c.at, c.id);
      u.moved = u.attacked = u.acted = true;
      return null;
    }
    case 'build': {
      const row = buildsFor(g, ix, a.tile).find((r) => r.build === a.build);
      if (!row?.ok) return row?.why ?? "Can't build that";
      const info = BUILDS[a.build];
      const tile = g.tiles[a.tile]!;
      me.stars -= info.cost;
      if (a.build === 'gather' || a.build === 'hunt' || a.build === 'fish') tile.res = null;
      else tile.build = a.build;
      if (info.score) me.bonus += info.score;
      const c = cityById(g, tile.land)!;
      grow(g, c, info.pop);
      return null;
    }
    case 'research': {
      if (!canResearch(g, ix, a.tech)) return "Can't learn that yet";
      const cost = techCost(g, ix, a.tech);
      if (me.stars < cost) return `${cost} stars`;
      me.stars -= cost;
      me.techs.push(a.tech);
      return null;
    }
    case 'reward': {
      const p = g.pending.findIndex((x) => x.city === a.city);
      const c = cityById(g, a.city);
      if (p < 0 || !c) return 'Nothing to pick';
      if (!rewardsFor(g.pending[p]!.level).includes(a.reward)) return 'Not a choice here';
      g.pending.splice(p, 1);
      give(g, c, a.reward);
      return null;
    }
  }
}

/** Does an action on a copy, leaving `g` as it was. */
export function act(g: Game, a: Action): { game: Game; error: string | null } {
  const copy = structuredClone(g);
  const error = apply(copy, a);
  return error ? { game: g, error } : { game: copy, error: null };
}

/**
 * Ends the current tribe's turn and starts the next one's. Returns false (and does
 * nothing) while you still have rewards to pick.
 */
export function endTurn(g: Game): boolean {
  if (g.over) return false;
  if (g.tribes[g.current]!.human && g.pending.length) return false;
  let next = g.current;
  do {
    next = (next + 1) % g.tribes.length;
    if (next === 0) g.turn++;
  } while (!g.tribes[next]!.alive);
  if (g.turn > g.limit) {
    g.turn = g.limit;
    finish(g, 'score');
    return true;
  }
  g.current = next;
  startTurn(g, next);
  return true;
}

function startTurn(g: Game, ix: number) {
  const me = g.tribes[ix]!;
  me.stars += income(g, ix);
  for (const u of unitsOf(g, ix)) {
    if (!u.acted && u.hp < u.max) u.hp = Math.min(u.max, u.hp + (ownerOf(g, u.at) === ix ? 4 : 2));
    u.moved = u.attacked = u.acted = false;
  }
  look(g, ix);
}

// ---------------------------------------------------------------- cities

function found(g: Game, ix: number, at: number): City {
  const me = g.tribes[ix]!;
  const list = TRIBES[me.of]!.cities;
  const base = list[me.names % list.length]!;
  const name = me.names >= list.length ? `New ${base}` : base;
  me.names++;
  const c: City = { id: g.nextId++, name, tribe: ix, at, level: 1, pop: 0, capital: false, walls: false, bonus: 0, borders: 1 };
  g.cities.push(c);
  g.tiles[at]!.city = c.id;
  g.tiles[at]!.land = c.id;
  claim(g, c);
  return c;
}

/** A city takes the unclaimed land within its borders. */
function claim(g: Game, c: City) {
  for (const t of within(g, c.at, c.borders)) {
    const tile = g.tiles[t]!;
    if (tile.land === null && tile.city === null && !tile.village) tile.land = c.id;
  }
}

/** Adds people; every level + 1 people makes a new level, with a reward. */
function grow(g: Game, c: City, pop: number) {
  c.pop += pop;
  while (c.pop >= c.level + 1) {
    c.pop -= c.level + 1;
    c.level++;
    const human = g.tribes[c.tribe]!.human;
    note(g, c.tribe, `${c.name} grew to level ${c.level}.`, human, c.at);
    if (human) g.pending.push({ city: c.id, level: c.level });
    else give(g, c, pickReward(g, c));
  }
}

/** What a computer tribe's city picks. */
function pickReward(g: Game, c: City): Reward {
  const [a, b] = rewardsFor(c.level) as [Reward, Reward];
  if (a === 'walls') return g.units.some((u) => u.tribe !== c.tribe && distance(g, u.at, c.at) <= 3) ? 'walls' : 'recruit';
  if (a === 'borders') return 'market';
  if (a === 'champion') return 'champion';
  return a === 'workshop' && g.turn > 22 ? b : a;
}

function give(g: Game, c: City, r: Reward) {
  const me = g.tribes[c.tribe]!;
  switch (r) {
    case 'workshop':
      c.bonus += 1;
      break;
    case 'market':
      c.bonus += 2;
      break;
    case 'stash':
      me.stars += 5;
      break;
    case 'walls':
      c.walls = true;
      break;
    case 'borders':
      c.borders = 2;
      claim(g, c);
      look(g, c.tribe);
      break;
    case 'park':
      me.bonus += 250;
      break;
    case 'recruit':
    case 'champion': {
      const kind: UnitKind =
        r === 'recruit'
          ? has(g, c.tribe, 'shields')
            ? 'warden'
            : 'spear'
          : ([...UNIT_ORDER].reverse().find((k) => k !== 'trebuchet' && (!UNITS[k].tech || has(g, c.tribe, UNITS[k].tech!))) ?? 'spear');
      const spot = [c.at, ...neighbors(g, c.at)].find((t) => !unitAt(g, t) && !isWater(g.tiles[t]!.t) && passable(g, c.tribe, g.tiles[t]!.t));
      if (spot === undefined) {
        me.stars += 3;
        break;
      }
      const u = spawn(g, c.tribe, kind, spot, c.id);
      if (r === 'champion') u.hp = u.max = u.max + 5;
      break;
    }
  }
  if (me.human) note(g, c.tribe, `${c.name}: ${REWARD[r].name}.`, true, c.at);
}

function spawn(g: Game, ix: number, kind: UnitKind, at: number, home: number | null): Unit {
  const u: Unit = { id: g.nextId++, kind, tribe: ix, at, hp: UNITS[kind].hp, max: UNITS[kind].hp, home, moved: false, attacked: false, acted: false };
  g.units.push(u);
  return u;
}

// ---------------------------------------------------------------- the end

function knockOut(g: Game, ix: number, by: number) {
  const t = g.tribes[ix]!;
  t.alive = false;
  g.units = g.units.filter((u) => u.tribe !== ix);
  note(g, by, `${tribeName(g, ix)} ${t.human ? 'are' : 'is'} out of the game.`, true);
}

function checkOver(g: Game) {
  if (g.over) return;
  const alive = g.tribes.map((t, i) => (t.alive ? i : -1)).filter((i) => i >= 0);
  if (!g.tribes[0]!.alive) finish(g, 'conquest', alive.length === 1 ? alive[0] : undefined);
  else if (alive.length === 1) finish(g, 'conquest', alive[0]);
}

function finish(g: Game, by: Over['by'], winner?: number) {
  const scores = g.tribes.map((_, i) => score(g, i));
  const best = winner ?? scores.reduce((b, s, i) => (g.tribes[i]!.alive && (b < 0 || s > scores[b]!) ? i : b), -1);
  g.over = { winner: best, by, scores };
}

/** A tribe's score: cities and their levels, techs, land, what it has seen, its army and its shrines and gardens. */
export function score(g: Game, ix: number): number {
  const t = g.tribes[ix]!;
  if (!t.alive) return 0;
  const cities = citiesOf(g, ix);
  const land = g.tiles.filter((x) => x.land !== null && cityById(g, x.land)?.tribe === ix).length;
  const army = unitsOf(g, ix).reduce((s, u) => s + UNITS[u.kind].cost, 0);
  return (
    cities.reduce((s, c) => s + 50 + 50 * c.level, 0) +
    t.techs.length * 40 +
    land * 5 +
    t.seen.reduce((s, x) => s + x, 0) +
    army * 5 +
    t.bonus
  );
}

/** Score, split up, for the end and the score sheet. */
export function scoreParts(g: Game, ix: number) {
  const t = g.tribes[ix]!;
  const cities = citiesOf(g, ix);
  return {
    cities: cities.reduce((s, c) => s + 50 + 50 * c.level, 0),
    techs: t.techs.length * 40,
    land: g.tiles.filter((x) => x.land !== null && cityById(g, x.land)?.tribe === ix).length * 5,
    explored: t.seen.reduce((s, x) => s + x, 0),
    army: unitsOf(g, ix).reduce((s, u) => s + UNITS[u.kind].cost, 0) * 5,
    wonders: t.bonus,
  };
}

function note(g: Game, tribe: number, text: string, you = false, at?: number) {
  g.log.push({ turn: g.turn, tribe, text, you, at });
  if (g.log.length > 80) g.log.splice(0, g.log.length - 80);
}

/** Checks a saved game looks like one (from the phone's storage). */
export function isGame(x: unknown): x is Game {
  if (!x || typeof x !== 'object') return false;
  const g = x as Game;
  return (
    g.v === 1 &&
    Number.isInteger(g.w) &&
    Number.isInteger(g.h) &&
    Array.isArray(g.tiles) &&
    g.tiles.length === g.w * g.h &&
    Array.isArray(g.cities) &&
    Array.isArray(g.units) &&
    Array.isArray(g.tribes) &&
    g.tribes.length >= 2 &&
    g.tribes.every((t) => Array.isArray(t.seen) && t.seen.length === g.tiles.length && Array.isArray(t.techs)) &&
    Number.isInteger(g.turn) &&
    Number.isInteger(g.current) &&
    Array.isArray(g.pending) &&
    Array.isArray(g.log)
  );
}
