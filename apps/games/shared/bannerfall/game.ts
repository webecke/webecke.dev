/**
 * Bannerfall's rules: two sides, Blue and Red, each with a keep and two towers, with a
 * river (or a gorge, or a chasm) between them and big bridges over it. Players spend gold
 * on troops and drop each one anywhere on their own side, behind their deploy line. Troops
 * hold their own bank until their player sounds the charge; then each finds its own way
 * over a crossing to the enemy keep, fighting whatever it meets, and knocks down towers and
 * the keep when it gets there. The player can call them back to hold again at any time. Knock down the enemy keep to win.
 * No React, no DOM: the page (src/games/bannerfall/) runs `step` on a fixed clock, and in
 * an online game only the host's page does, sending the others what it sees (online.ts).
 *
 * A side has one or two players. Both drop troops anywhere on their side; with two, each
 * holds one power (the left player the catapult, the right player the rally horn). Each
 * player has their own gold, which comes in at the same steady rate for everyone, and
 * room for only so big an army (`ARMY_CAP`), so a battle is won by what you build and
 * when you strike, not by tapping fastest.
 * Computer players think inside `step` too (ai.ts), so a game runs the same on every page.
 */
import { botThink, BOT_LEVELS, type BotLevel } from './ai';
import { DEPLOY_Y, H, SLOW, SPIKE_DPS, W, inZone, mapById, onOwnSide, walkable, wayOn, type BattleMap, type MapId, type Pt } from './maps';
import { FORGE_STEP, TROOPS, battleTroops, type Fighter, type TroopId } from './troops';

export { W, H };
export type { Pt };

/** The rules' clock: `step` runs in ticks of this many seconds. */
export const TICK = 1 / 20;
export type Side = 0 | 1;
export const SIDE_NAMES = ['Blue', 'Red'] as const;

export const START_GOLD = 120;
export const MAX_GOLD = 999;
/** Gold a second for each player: alone on a side, and with a teammate. */
export const INCOME = { solo: 6.5, team: 4.4 } as const;
/** How much army (troops' supply) a player can have on the field at once: alone on a side, and with a teammate. */
export const ARMY_CAP = { solo: 24, team: 14 } as const;
export const KEEP_HP = { solo: 1600, team: 2200 } as const;
export const TOWER_HP = 360;
export const KEEP_R = 7;
export const TOWER_R = 3.5;
/** Seconds a fallen tower takes to rebuild. */
export const TOWER_REBUILD = 40;
/** A keep's archers: how far, how hard, how often. */
export const KEEP_SHOT = { range: 18, damage: 13, rate: 1 } as const;
/** A tower's archers. */
export const TOWER_SHOT = { range: 14, damage: 6, rate: 1 } as const;
/** How far behind the deploy line troops hold. */
const HOLD_BACK = 4;
/** How far a holding troop goes after an enemy that's crossed to its side. */
export const GUARD = 40;
/** How near an enemy has to be before a fighter turns off its way toward it. */
export const AGGRO = 8;
export const UNIT_R = 1.4;
/** How far off a sapper spots a tower or keep to run at. */
export const SAPPER_SIGHT = 24;
/** After this many seconds income goes up by half, doubles after OVERTIME[1], and after OVERTIME[2] walls crumble (towers and keeps take triple damage). */
export const OVERTIME = [180, 300, 420] as const;

export const POWERS = {
  catapult: { name: 'Catapult', blurb: 'Hurls a boulder anywhere on the field.', recharge: 28, first: 12, damage: 95, building: 45, radius: 7, flight: 1.2 },
  rally: { name: 'Rally horn', blurb: 'Your whole side moves and hits harder for a while.', recharge: 40, first: 20, boost: 0.35, lasts: 7 },
} as const;
export type PowerId = keyof typeof POWERS;
export type Stance = 'hold' | 'charge';

export interface SeatSetup {
  side: Side;
  /** The five troops this player brings. */
  troops: readonly Fighter[];
  /** Forge levels (1 to 3) for this player's troops. Missing means 1. */
  forge?: Partial<Record<TroopId, number>>;
  /** A computer player, and how good; null or missing for a person. */
  bot?: BotLevel | null;
  name?: string;
}

export interface Setup {
  map: MapId;
  /** One or two seats a side. */
  seats: SeatSetup[];
  seed: number;
  /** A campaign's extra for one side: more gold to start. */
  edge?: { side: Side; gold: number };
}

export interface Player {
  side: Side;
  /** 0 for a side's left player (or only player), 1 for its right. */
  slot: number;
  name: string;
  gold: number;
  income: number;
  troops: TroopId[];
  /** Whether this player's troops hold their bank or charge the enemy keep. */
  stance: Stance;
  /** When the stance last changed (game seconds). */
  stanceAt: number;
  /** Supply of this player's troops on the field now, and the most it may be. */
  army: number;
  cap: number;
  forge: Partial<Record<TroopId, number>>;
  /** Seconds before each troop can be sent again. */
  ready: Partial<Record<TroopId, number>>;
  powers: PowerId[];
  bot: BotLevel | null;
  /** Seconds to the bot's next thought. */
  think: number;
  /** A computer player's troop it's saving up for. */
  plan?: TroopId;
}

export interface Building {
  kind: 'keep' | 'tower';
  side: Side;
  /** Which tower (0 or 1, from the side's own left); -1 for the keep. */
  index: number;
  x: number;
  y: number;
  r: number;
  hp: number;
  max: number;
  /** Seconds until a fallen tower stands again. */
  down: number;
  /** Seconds to its archers' next shot. */
  cd: number;
}

export interface Unit {
  id: number;
  troop: TroopId;
  side: Side;
  /** The player who sent it. */
  owner: number;
  x: number;
  y: number;
  hp: number;
  max: number;
  /** Where it stands while its side holds. */
  hx: number;
  hy: number;
  cd: number;
  /** A knight's first strike charges, for double. */
  charged: boolean;
  /** Fighting this tick (for drawing). */
  busy: boolean;
  /** Which way it faces: 1 right, -1 left. */
  face: number;
}

/** A stone in the air: a catapult's boulder or a mangonel's. */
export interface Stone {
  side: Side;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  /** When it was thrown and when it lands (game seconds). */
  at: number;
  land: number;
  damage: number;
  building: number;
  r: number;
  big: boolean;
}

export type GameEvent =
  | { kind: 'send'; side: Side; troop: TroopId; x: number; y: number }
  | { kind: 'shot'; side: Side; fromX: number; fromY: number; x: number; y: number; bolt: 'arrow' | 'keep' }
  | { kind: 'hit'; x: number; y: number; big: boolean }
  | { kind: 'heal'; x: number; y: number }
  | { kind: 'fall'; side: Side; troop: TroopId; x: number; y: number }
  | { kind: 'boom'; x: number; y: number; r: number }
  | { kind: 'stance'; side: Side; charge: boolean; x: number; y: number }
  | { kind: 'tower'; side: Side; index: number; up: boolean }
  | { kind: 'keep'; side: Side; x: number; y: number }
  | { kind: 'power'; side: Side; power: PowerId; x: number; y: number }
  | { kind: 'won'; side: Side };

export interface SideState {
  /** Seconds before each power can be used again. */
  cd: Record<PowerId, number>;
  /** Seconds of rally left. */
  rally: number;
  sent: number;
  lost: number;
  felled: number;
}

export interface Game {
  setup: Setup;
  map: BattleMap;
  /** Game seconds. */
  t: number;
  players: Player[];
  buildings: Building[];
  units: Unit[];
  stones: Stone[];
  sides: [SideState, SideState];
  winner: Side | null;
  /** What happened in the last `step` calls since the page last cleared it. */
  events: GameEvent[];
  nextId: number;
  rand: number;
}

export type Command =
  /** Drop a troop at (x, y) on the player's own side. */
  | { kind: 'send'; player: number; troop: TroopId; x: number; y: number }
  /** Hold the bank, or charge the enemy keep. */
  | { kind: 'stance'; player: number; stance: Stance }
  | { kind: 'catapult'; player: number; x: number; y: number }
  | { kind: 'rally'; player: number };

/** A small seeded random number generator (mulberry32), kept in the game so it runs the same everywhere. */
export function random(g: { rand: number }): number {
  let t = (g.rand = (g.rand + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const enemy = (s: Side): Side => (s === 0 ? 1 : 0);

export function createGame(setup: Setup): Game {
  const map = mapById(setup.map);
  const players: Player[] = [];
  for (const side of [0, 1] as Side[]) {
    const seats = setup.seats.filter((s) => s.side === side).slice(0, 2);
    const team = seats.length > 1;
    seats.forEach((seat, slot) => {
      const income = team ? INCOME.team : INCOME.solo;
      const edge = setup.edge?.side === side ? setup.edge : null;
      players.push({
        side,
        slot,
        name: seat.name ?? '',
        gold: START_GOLD + (edge?.gold ?? 0),
        income,
        troops: battleTroops(seat.troops),
        stance: 'hold',
        stanceAt: 0,
        army: 0,
        cap: team ? ARMY_CAP.team : ARMY_CAP.solo,
        forge: { ...(seat.forge ?? {}) },
        ready: {},
        powers: team ? (slot === 0 ? ['catapult'] : ['rally']) : ['catapult', 'rally'],
        bot: seat.bot ?? null,
        think: 1 + slot * 0.4,
      });
    });
  }
  const buildings: Building[] = [];
  for (const side of [0, 1] as Side[]) {
    const team = players.filter((p) => p.side === side).length > 1;
    const keepHp = team ? KEEP_HP.team : KEEP_HP.solo;
    const k = map.keeps[side];
    buildings.push({ kind: 'keep', side, index: -1, x: k.x, y: k.y, r: KEEP_R, hp: keepHp, max: keepHp, down: 0, cd: 0 });
    map.towers[side].forEach((p, index) => buildings.push({ kind: 'tower', side, index, x: p.x, y: p.y, r: TOWER_R, hp: TOWER_HP, max: TOWER_HP, down: 0, cd: 1 }));
  }
  const side = (): SideState => ({ cd: { catapult: POWERS.catapult.first, rally: POWERS.rally.first }, rally: 0, sent: 0, lost: 0, felled: 0 });
  return { setup, map, t: 0, players, buildings, units: [], stones: [], sides: [side(), side()], winner: null, events: [], nextId: 1, rand: setup.seed | 0 || 1 };
}

export const keepOf = (g: Pick<Game, 'buildings'>, side: Side) => g.buildings.find((b) => b.kind === 'keep' && b.side === side)!;
export const towerOf = (g: Pick<Game, 'buildings'>, side: Side, index: number) => g.buildings.find((b) => b.kind === 'tower' && b.side === side && b.index === index)!;
export const forgeOf = (p: Player, t: TroopId) => 1 + FORGE_STEP * (Math.max(1, Math.min(3, p.forge[t] ?? 1)) - 1);

/** How close to a building's edge a troop can be dropped. */
const PLACE_GAP = 1.5;

/** Can a side's player drop a troop here: their own side, open ground, not on a building. */
export function canPlace(g: Pick<Game, 'map' | 'buildings'>, side: Side, x: number, y: number): boolean {
  if (!(x >= 1 && x <= W - 1 && y >= 1 && y <= H - 1) || !onOwnSide(side, y) || !walkable(g.map, x, y)) return false;
  return !g.buildings.some((b) => Math.hypot(b.x - x, b.y - y) < b.r + PLACE_GAP);
}

/** Why a player can't send this troop now (at this spot), or null if they can. */
export function cantSend(g: Game, player: number, troop: TroopId, at?: Pt): string | null {
  const p = g.players[player];
  if (!p || g.winner !== null) return 'over';
  if (!p.troops.includes(troop)) return 'not yours';
  if ((p.ready[troop] ?? 0) > 0) return 'not ready';
  if (p.gold < TROOPS[troop].cost) return 'gold';
  if (p.army + TROOPS[troop].supply > p.cap) return 'army full';
  if (!at || !canPlace(g, p.side, at.x, at.y)) return 'place';
  return null;
}

/** Does what a player asked, if they can. True if it happened. */
export function apply(g: Game, c: Command): boolean {
  const p = g.players[c.player];
  if (!p || g.winner !== null) return false;
  if (c.kind === 'stance') {
    if (c.stance !== 'hold' && c.stance !== 'charge') return false;
    if (p.stance === c.stance) return true;
    p.stance = c.stance;
    p.stanceAt = g.t;
    const k = keepOf(g, p.side);
    g.events.push({ kind: 'stance', side: p.side, charge: c.stance === 'charge', x: k.x, y: k.y });
    return true;
  }
  if (c.kind === 'send') {
    if (cantSend(g, c.player, c.troop, { x: c.x, y: c.y }) !== null) return false;
    const t = TROOPS[c.troop];
    p.gold -= t.cost;
    p.ready[c.troop] = t.recharge;
    spawn(g, c.player, c.troop, c.x, c.y);
    return true;
  }
  const s = g.sides[p.side];
  if (!p.powers.includes(c.kind) || s.cd[c.kind] > 0) return false;
  if (c.kind === 'rally') {
    s.cd.rally = POWERS.rally.recharge;
    s.rally = POWERS.rally.lasts;
    const k = keepOf(g, p.side);
    g.events.push({ kind: 'power', side: p.side, power: 'rally', x: k.x, y: k.y });
    return true;
  }
  if (!(c.x >= 0 && c.x <= W && c.y >= 0 && c.y <= H)) return false;
  s.cd.catapult = POWERS.catapult.recharge;
  const k = keepOf(g, p.side);
  const c2 = POWERS.catapult;
  g.stones.push({ side: p.side, fromX: k.x, fromY: k.y, x: c.x, y: c.y, at: g.t, land: g.t + c2.flight, damage: c2.damage, building: c2.building, r: c2.radius, big: true });
  g.events.push({ kind: 'power', side: p.side, power: 'catapult', x: c.x, y: c.y });
  return true;
}

function spawn(g: Game, owner: number, troop: TroopId, x: number, y: number) {
  const p = g.players[owner]!;
  const t = TROOPS[troop];
  const max = Math.round(t.hp * forgeOf(p, troop));
  // It holds just behind its bank, where it was dropped; ones that shoot or heal a little further back.
  const back = HOLD_BACK + (t.ranged || t.healer ? 6 : 0) + random(g) * 3;
  const bank = p.side === 0 ? DEPLOY_Y + back : H - DEPLOY_Y - back;
  const hy = p.side === 0 ? Math.max(y, bank) : Math.min(y, bank);
  g.units.push({
    id: g.nextId++,
    troop,
    side: p.side,
    owner,
    x,
    y,
    hp: max,
    max,
    hx: Math.max(3, Math.min(W - 3, x)),
    hy,
    cd: 0.4,
    charged: false,
    busy: false,
    face: 1,
  });
  p.army += t.supply;
  g.sides[p.side].sent++;
  g.events.push({ kind: 'send', side: p.side, troop, x, y });
}

/** How fast ground lets a troop walk here (1 is full speed). */
function ground(g: Game, x: number, y: number): number {
  let f = 1;
  for (const z of g.map.zones) if (z.kind !== 'spikes' && inZone(z, x, y)) f = Math.min(f, SLOW[z.kind]);
  return f;
}

function moveToward(u: Unit, x: number, y: number, step: number): boolean {
  const dx = x - u.x;
  const dy = y - u.y;
  const d = Math.hypot(dx, dy);
  if (Math.abs(dx) > 0.05) u.face = dx > 0 ? 1 : -1;
  if (d <= step) {
    u.x = x;
    u.y = y;
    return true;
  }
  u.x += (dx / d) * step;
  u.y += (dy / d) * step;
  return false;
}

/** Moves a unit toward a point, but never into water or a chasm: false if it couldn't. */
function stepTo(g: Game, u: Unit, x: number, y: number, step: number): boolean {
  const ox = u.x;
  const oy = u.y;
  const face = u.face;
  moveToward(u, x, y, step);
  if (walkable(g.map, u.x, u.y)) return true;
  u.x = ox;
  u.y = oy;
  u.face = face;
  return false;
}

/** Walks a unit on its way over a crossing to the enemy keep. */
function walkOn(g: Game, u: Unit, step: number): void {
  const far = wayOn(g.map, u.side, u.x, u.y);
  if (!far) {
    const k = keepOf(g, enemy(u.side));
    stepTo(g, u, k.x, k.y, step);
    return;
  }
  if (stepTo(g, u, far.x, far.y, step)) return;
  // Round a corner: just the next cell.
  const near = wayOn(g.map, u.side, u.x, u.y, 1);
  if (near) stepTo(g, u, near.x, near.y, step);
}

/** Goes for something it wants to hit: straight at it if it can, otherwise on its way. */
function chase(g: Game, u: Unit, x: number, y: number, step: number): void {
  if (!stepTo(g, u, x, y, step)) advance(g, u, step);
}

/** The edge-to-middle distance from a unit to a building. */
const toBuilding = (u: Unit, b: Building) => Math.max(0, dist(u.x, u.y, b.x, b.y) - b.r);
const standing = (b: Building) => b.hp > 0 && b.down <= 0;

function hurtUnit(g: Game, target: Unit, amount: number, by: Side | null) {
  if (target.hp <= 0) return;
  target.hp -= amount;
  if (target.hp <= 0) {
    target.hp = 0;
    g.sides[target.side].lost++;
    if (by !== null && by !== target.side) g.sides[by].felled++;
    g.events.push({ kind: 'fall', side: target.side, troop: target.troop, x: target.x, y: target.y });
    // A sapper's powder goes up when it falls, hurting everyone near (its own side too).
    if (target.troop === 'sapper') blast(g, target.x, target.y, 5, 40, 0, null, null);
  }
}

function hurtBuilding(g: Game, b: Building, amount: number) {
  if (!standing(b)) return;
  b.hp -= amount * (g.t >= OVERTIME[2] ? 3 : 1);
  if (b.kind === 'keep') g.events.push({ kind: 'keep', side: b.side, x: b.x, y: b.y });
  if (b.hp <= 0) {
    b.hp = 0;
    if (b.kind === 'tower') {
      b.down = TOWER_REBUILD;
      g.events.push({ kind: 'tower', side: b.side, index: b.index, up: false });
    } else if (g.winner === null) {
      g.winner = enemy(b.side);
      g.events.push({ kind: 'won', side: g.winner });
    }
  }
}

/** Damage to everyone of `hits` (null: both sides) within r, and to their buildings. */
function blast(g: Game, x: number, y: number, r: number, damage: number, building: number, hits: Side | null, by: Side | null) {
  g.events.push({ kind: 'boom', x, y, r });
  for (const u of g.units) if (u.hp > 0 && (hits === null || u.side === hits) && dist(u.x, u.y, x, y) <= r + UNIT_R) hurtUnit(g, u, damage, by);
  if (building > 0) for (const b of g.buildings) if ((hits === null || b.side === hits) && dist(x, y, b.x, b.y) <= r + b.r) hurtBuilding(g, b, building);
}

function strikeUnit(g: Game, u: Unit, target: Unit, mult: number) {
  const t = TROOPS[u.troop];
  const p = g.players[u.owner]!;
  let dmg = t.damage * forgeOf(p, u.troop) * mult;
  if (t.mounted && !u.charged) {
    dmg *= 2;
    u.charged = true;
  }
  if (u.troop === 'mangonel') return throwStone(g, u, target.x, target.y, dmg);
  const vs = (v: Unit) => (TROOPS[v.troop].mounted && t.vsMounted ? t.vsMounted : 1) * (u.troop === 'knight' && v.troop === 'archer' ? 1.5 : 1);
  if (t.ranged) g.events.push({ kind: 'shot', side: u.side, fromX: u.x, fromY: u.y, x: target.x, y: target.y, bolt: 'arrow' });
  if (t.splash && !t.ranged) {
    for (const v of g.units) if (v.hp > 0 && v.side !== u.side && dist(v.x, v.y, target.x, target.y) <= t.splash) hurtUnit(g, v, dmg * vs(v), u.side);
    g.events.push({ kind: 'hit', x: target.x, y: target.y, big: true });
  } else {
    hurtUnit(g, target, dmg * vs(target), u.side);
    g.events.push({ kind: 'hit', x: target.x, y: target.y, big: false });
  }
}

function strikeBuilding(g: Game, u: Unit, b: Building, mult: number) {
  const t = TROOPS[u.troop];
  const p = g.players[u.owner]!;
  let dmg = t.damage * forgeOf(p, u.troop) * mult * (t.vsBuilding ?? 1);
  if (t.mounted && !u.charged) {
    dmg *= 2;
    u.charged = true;
  }
  if (u.troop === 'mangonel') return throwStone(g, u, b.x, b.y, t.damage * forgeOf(p, u.troop) * mult, dmg);
  if (t.ranged) g.events.push({ kind: 'shot', side: u.side, fromX: u.x, fromY: u.y, x: b.x, y: b.y, bolt: 'arrow' });
  hurtBuilding(g, b, dmg);
  g.events.push({ kind: 'hit', x: b.x + (u.x - b.x) * 0.5, y: b.y + (u.y - b.y) * 0.5, big: false });
}

function throwStone(g: Game, u: Unit, x: number, y: number, damage: number, building = damage * (TROOPS.mangonel.vsBuilding ?? 1)) {
  const flight = 0.4 + dist(u.x, u.y, x, y) / 40;
  g.stones.push({ side: u.side, fromX: u.x, fromY: u.y, x, y, at: g.t, land: g.t + flight, damage, building, r: TROOPS.mangonel.splash ?? 4, big: false });
}

/** The nearest enemy unit within `range` of a unit, at least `min` away. */
function nearestEnemy(g: Game, u: Unit, range: number, min = 0): Unit | null {
  let best: Unit | null = null;
  let bd = Infinity;
  for (const v of g.units) {
    if (v.side === u.side || v.hp <= 0) continue;
    const d = dist(u.x, u.y, v.x, v.y);
    if (d <= range && d >= min && d < bd) {
      best = v;
      bd = d;
    }
  }
  return best;
}

/** The nearest enemy on a unit's own side of the river, within GUARD of it. */
function nearestInvader(g: Game, u: Unit): Unit | null {
  let best: Unit | null = null;
  let bd = GUARD;
  for (const v of g.units) {
    if (v.side === u.side || v.hp <= 0 || !onOwnSide(u.side, v.y)) continue;
    const d = dist(u.x, u.y, v.x, v.y);
    if (d < bd) {
      best = v;
      bd = d;
    }
  }
  return best;
}

function nearestBuilding(g: Game, u: Unit, range: number): Building | null {
  let best: Building | null = null;
  let bd = Infinity;
  for (const b of g.buildings) {
    if (b.side === u.side || !standing(b)) continue;
    const d = toBuilding(u, b);
    if (d <= range && d < bd) {
      best = b;
      bd = d;
    }
  }
  return best;
}

/** Walks a unit back to its own side (by the way to its own keep) and then to where it holds. */
function holdOn(g: Game, u: Unit, step: number): void {
  if (!onOwnSide(u.side, u.y)) {
    const back = wayOn(g.map, enemy(u.side), u.x, u.y);
    if (back && stepTo(g, u, back.x, back.y, step)) return;
    const near = wayOn(g.map, enemy(u.side), u.x, u.y, 1);
    if (near) stepTo(g, u, near.x, near.y, step);
    return;
  }
  if (dist(u.x, u.y, u.hx, u.hy) > 0.6) stepTo(g, u, u.hx, u.hy, step);
}

/** Where a unit goes when nothing's in reach: on to the enemy keep, or back to hold, as its player says. */
function advance(g: Game, u: Unit, step: number): void {
  if (g.players[u.owner]?.stance === 'charge') walkOn(g, u, step);
  else holdOn(g, u, step);
}

function act(g: Game, u: Unit) {
  const t = TROOPS[u.troop];
  const rally = g.sides[u.side].rally > 0 ? 1 + POWERS.rally.boost : 1;
  const step = t.speed * ground(g, u.x, u.y) * rally * TICK;
  u.cd = Math.max(0, u.cd - TICK);
  u.busy = false;

  if (t.bomber) {
    const b = nearestBuilding(g, u, t.range);
    if (b) {
      // It goes up, and takes itself with it.
      const p = g.players[u.owner]!;
      blast(g, u.x, u.y, t.splash ?? 6, 40, 0, enemy(u.side), u.side);
      hurtBuilding(g, b, t.damage * forgeOf(p, u.troop) * rally);
      u.hp = 0;
      g.sides[u.side].lost++;
      g.events.push({ kind: 'fall', side: u.side, troop: u.troop, x: u.x, y: u.y });
      return;
    }
    // Charging, it makes for the nearest tower it can see, past any fight.
    const aim = g.players[u.owner]?.stance === 'charge' ? nearestBuilding(g, u, SAPPER_SIGHT) : null;
    if (aim) chase(g, u, aim.x, aim.y, step);
    else advance(g, u, step);
    return;
  }

  if (t.healer) {
    if (u.cd <= 0) {
      let best: Unit | null = null;
      let missing = 0;
      for (const v of g.units) {
        if (v.side !== u.side || v === u || v.hp <= 0) continue;
        const m = v.max - v.hp;
        if (m > 1 && dist(u.x, u.y, v.x, v.y) <= t.range && m > missing) {
          best = v;
          missing = m;
        }
      }
      if (best) {
        best.hp = Math.min(best.max, best.hp + t.damage * forgeOf(g.players[u.owner]!, u.troop) * rally);
        g.events.push({ kind: 'heal', x: best.x, y: best.y });
        u.cd = t.rate;
        u.busy = true;
      }
    }
    // A friar hangs back from a fight.
    if (nearestEnemy(g, u, 10)) return;
    advance(g, u, step);
    return;
  }

  const look = t.ranged ? t.range : Math.max(AGGRO, t.range + 1);
  const charging = g.players[u.owner]?.stance === 'charge';
  // Called back across the river, it leaves the enemy's walls alone and heads home.
  const goingHome = !charging && !onOwnSide(u.side, u.y);
  // A mangonel would rather hit a wall.
  const wall = u.troop === 'mangonel' && !goingHome ? nearestBuilding(g, u, t.range) : null;
  // Holding, it goes after anyone who's crossed to its side, not just what's close.
  const holding = !charging && !goingHome;
  const foe = wall ? null : (nearestEnemy(g, u, look, t.minRange ?? 0) ?? (holding ? nearestInvader(g, u) : null));
  if (foe) {
    const d = dist(u.x, u.y, foe.x, foe.y) - UNIT_R;
    if (d <= t.range) {
      u.busy = true;
      if (Math.abs(foe.x - u.x) > 0.05) u.face = foe.x > u.x ? 1 : -1;
      if (u.cd <= 0) {
        strikeUnit(g, u, foe, rally);
        u.cd = t.rate;
      }
    } else chase(g, u, foe.x, foe.y, step);
    return;
  }
  const b = goingHome ? null : (wall ?? nearestBuilding(g, u, look));
  if (b) {
    if (toBuilding(u, b) <= t.range) {
      u.busy = true;
      if (u.cd <= 0) {
        strikeBuilding(g, u, b, rally);
        u.cd = t.rate;
      }
    } else chase(g, u, b.x, b.y, step);
    return;
  }
  advance(g, u, step);
}

/** Pushes troops of a side apart a little, so a crowd doesn't stand in one spot. */
function spread(g: Game) {
  const list = g.units.filter((u) => u.hp > 0);
  const min = UNIT_R * 2;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j]!;
      if (a.side !== b.side) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= min || d === 0) continue;
      const push = (min - d) * 0.25;
      const ax = a.x - (dx / d) * push;
      const ay = a.y - (dy / d) * push;
      const bx = b.x + (dx / d) * push;
      const by = b.y + (dy / d) * push;
      // Nobody gets shoved into the river.
      if (walkable(g.map, ax, ay)) {
        a.x = ax;
        a.y = ay;
      }
      if (walkable(g.map, bx, by)) {
        b.x = bx;
        b.y = by;
      }
    }
  }
}

const odd2 = (g: Game) => Math.round(g.t / TICK) % 2 === 1;

/** Income goes up as a long battle drags on. */
export const incomeBoost = (t: number) => (t >= OVERTIME[1] ? 2 : t >= OVERTIME[0] ? 1.5 : 1);

/** One tick of the battle. Commands from people are `apply`d before it; computer players think in it. */
export function step(g: Game): void {
  if (g.winner !== null) return;
  g.t += TICK;
  const boost = incomeBoost(g.t);
  const turnOrder = Math.round(g.t / TICK) % 2 === 1 ? [...g.players.entries()].reverse() : [...g.players.entries()];
  for (const [i, p] of turnOrder) {
    p.gold = Math.min(MAX_GOLD, p.gold + p.income * boost * TICK);
    for (const k of Object.keys(p.ready) as TroopId[]) p.ready[k] = Math.max(0, (p.ready[k] ?? 0) - TICK);
    if (p.bot) {
      p.think -= TICK;
      if (p.think <= 0) {
        p.think = BOT_LEVELS[p.bot].think * (0.8 + random(g) * 0.4);
        for (const c of botThink(g, i)) apply(g, c);
      }
    }
  }
  for (const s of g.sides) {
    s.cd.catapult = Math.max(0, s.cd.catapult - TICK);
    s.cd.rally = Math.max(0, s.cd.rally - TICK);
    s.rally = Math.max(0, s.rally - TICK);
  }
  for (const b of odd2(g) ? [...g.buildings].reverse() : g.buildings) {
    if (b.kind === 'tower' && b.down > 0) {
      b.down -= TICK;
      if (b.down <= 0) {
        b.down = 0;
        b.hp = b.max;
        g.events.push({ kind: 'tower', side: b.side, index: b.index, up: true });
      }
    }
    if (standing(b)) {
      const shot = b.kind === 'keep' ? KEEP_SHOT : TOWER_SHOT;
      b.cd = Math.max(0, b.cd - TICK);
      if (b.cd <= 0) {
        let best: Unit | null = null;
        let bd = shot.range + b.r;
        for (const u of g.units) {
          if (u.side === b.side || u.hp <= 0) continue;
          const d = dist(u.x, u.y, b.x, b.y);
          if (d < bd) {
            best = u;
            bd = d;
          }
        }
        if (best) {
          g.events.push({ kind: 'shot', side: b.side, fromX: b.x, fromY: b.y - (b.side === 0 ? 3 : -3), x: best.x, y: best.y, bolt: 'keep' });
          hurtUnit(g, best, shot.damage, b.side);
          b.cd = shot.rate;
        }
      }
    }
  }
  // Every other tick the other way round, so neither side always strikes first.
  const odd = Math.round(g.t / TICK) % 2 === 1;
  const order = odd ? [...g.units].reverse() : g.units;
  for (const u of order) if (u.hp > 0) act(g, u);
  // Spikes hurt anyone on them.
  for (const z of g.map.zones) {
    if (z.kind !== 'spikes') continue;
    for (const u of g.units) if (u.hp > 0 && inZone(z, u.x, u.y)) hurtUnit(g, u, SPIKE_DPS * TICK, null);
  }
  spread(g);
  const landed = g.stones.filter((s) => s.land <= g.t);
  if (landed.length) {
    g.stones = g.stones.filter((s) => s.land > g.t);
    for (const s of landed) blast(g, s.x, s.y, s.r, s.damage, s.building, enemy(s.side), s.side);
  }
  g.units = g.units.filter((u) => u.hp > 0);
  for (const p of g.players) p.army = 0;
  for (const u of g.units) {
    const p = g.players[u.owner];
    if (p) p.army += TROOPS[u.troop].supply;
  }
}

/** A tick's worth of commands and the tick, as the page runs it. */
export function run(g: Game, commands: Command[]): void {
  for (const c of commands) apply(g, c);
  step(g);
}

/** Which side's keep is ahead, by the share of health left (ties go to Blue). For a battle stopped before it ends. */
export function leader(g: Game): Side {
  const a = keepOf(g, 0);
  const b = keepOf(g, 1);
  return a.hp / a.max >= b.hp / b.max ? 0 : 1;
}

export type { BotLevel };
export type { Fighter, TroopId };
