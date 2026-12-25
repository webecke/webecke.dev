/**
 * Bannerfall's battle between pages (no React): what a battle run on one page (the Webecke
 * Party runner's, shared/bannerfall/activity.ts) and every other page send each other.
 *
 * The runner's page runs the battle (game.ts). Each other player's page sends the troops it
 * drops, the orders it gives and the powers it uses (an `Ask`) to the runner; the runner sends what the battle
 * looks like ten times a second (a `Snap`) to everyone else, who draw it as a `Scene`.
 */
import type { BotLevel } from './ai';
import { KEEP_HP, KEEP_R, ORDER_KINDS, TOWER_HP, TOWER_R, type Building, type Game, type GameEvent, type OrderKind, type Player, type PowerId, type Side, type Stone, type Unit } from './game';
import { isMapId, type BattleMap, type MapId } from './maps';
import { TROOP_IDS, isTroopId, type TroopId } from './troops';

/** The runner sends a snap this often. */
export const SNAP_MS = 100;
/** Seats: Blue's left and right, then Red's left and right. In one against one, only 0 and 2. */
export const SEATS = 4;
export const seatSide = (seat: number): Side => (seat < 2 ? 0 : 1);
export const seatsInPlay = (teams: boolean) => (teams ? [0, 1, 2, 3] : [0, 2]);
/** The game's player for a seat: the order createGame makes them in. */
export const playerOfSeat = (teams: boolean, seat: number) => (teams ? seat : seat === 0 ? 0 : seat === 2 ? 1 : -1);

/** What a player asks for in a battle. The runner turns it into a game Command for their seat. */
export type Ask =
  | { kind: 'send'; troop: TroopId; x: number; y: number }
  | { kind: 'order'; unit: number; order: OrderKind; x: number; y: number }
  | { kind: 'catapult'; x: number; y: number }
  | { kind: 'rally' };
/** Orders as a snap numbers them (0 is none: marching). */
const ORDER_CODES = [null, 'hold', 'defend', 'attack'] as const;

// ---------- the battle as the others see it ----------

/** What a page draws and plays from: the game itself on the runner's page, a snap's copy elsewhere. */
export interface Scene {
  t: number;
  map: BattleMap;
  players: Pick<Player, 'side' | 'slot' | 'name' | 'gold' | 'troops' | 'hand' | 'queue' | 'powers' | 'bot' | 'army' | 'cap'>[];
  buildings: Building[];
  units: (Pick<Unit, 'id' | 'troop' | 'side' | 'owner' | 'x' | 'y' | 'hp' | 'max' | 'busy' | 'face' | 'order'> & { stun?: number })[];
  stones: Stone[];
  sides: { cd: Record<PowerId, number>; rally: number; sent: number; lost: number; felled: number }[];
  winner: Side | null;
}

/** A snap: the scene, rounded, plus what happened since the last one. */
export interface Snap {
  map: MapId;
  t: number;
  players: {
    side: Side;
    slot: number;
    name: string;
    gold: number;
    troops: TroopId[];
    hand: TroopId[];
    /** The card that comes up next (the queue's first), or null. */
    next: TroopId | null;
    powers: PowerId[];
    army: number;
    cap: number;
    bot: BotLevel | null;
  }[];
  /** Each building's health and seconds down, in the game's order. */
  buildings: [number, number][];
  /** id, troop, side, x, y, hp, max, flags (1 busy, 2 facing left, 4 stunned), owner, order (0 none, 1 hold, 2 defend, 3 attack), order x, order y. */
  units: [number, number, number, number, number, number, number, number, number, number, number, number][];
  stones: [number, number, number, number, number, number, number, number, number][];
  sides: { cd: Record<PowerId, number>; rally: number; sent: number; lost: number; felled: number }[];
  winner: Side | null;
  events: GameEvent[];
}

const r1 = (v: number) => Math.round(v * 10) / 10;

export function toSnap(g: Game, events: GameEvent[]): Snap {
  return {
    map: g.map.id,
    t: r1(g.t),
    players: g.players.map((p) => ({
      side: p.side,
      slot: p.slot,
      name: p.name,
      gold: Math.floor(p.gold),
      troops: p.troops,
      hand: p.hand,
      next: p.queue[0] ?? null,
      powers: p.powers,
      army: p.army,
      cap: p.cap,
      bot: p.bot,
    })),
    buildings: g.buildings.map((b) => [Math.round(b.hp), r1(b.down)]),
    units: g.units.map((u) => [
      u.id,
      TROOP_IDS.indexOf(u.troop),
      u.side,
      r1(u.x),
      r1(u.y),
      Math.round(u.hp),
      u.max,
      (u.busy ? 1 : 0) | (u.face < 0 ? 2 : 0) | (u.stun > 0 ? 4 : 0),
      u.owner,
      u.order ? ORDER_CODES.indexOf(u.order.kind) : 0,
      r1(u.order?.x ?? 0),
      r1(u.order?.y ?? 0),
    ]),
    stones: g.stones.map((s) => [s.side, r1(s.fromX), r1(s.fromY), r1(s.x), r1(s.y), r1(s.at), r1(s.land), s.r, s.big ? 1 : 0]),
    sides: g.sides.map((s) => ({ cd: { catapult: r1(s.cd.catapult), rally: r1(s.cd.rally) }, rally: r1(s.rally), sent: s.sent, lost: s.lost, felled: s.felled })),
    winner: g.winner,
    events: events.filter((e) => e.kind !== 'hit').slice(-60),
  };
}

const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const side = (v: unknown): v is Side => v === 0 || v === 1;

/** A snap read back on a player's page, or null if it doesn't make sense. */
export function parseSnap(raw: unknown): Snap | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Snap;
  if (!isMapId(s.map) || !num(s.t, 0, 1e6) || !Array.isArray(s.players) || s.players.length > SEATS || !Array.isArray(s.buildings) || s.buildings.length !== 6) return null;
  if (!Array.isArray(s.units) || s.units.length > 400 || !Array.isArray(s.stones) || s.stones.length > 100 || !Array.isArray(s.sides) || s.sides.length !== 2) return null;
  if (!(s.winner === null || side(s.winner)) || !Array.isArray(s.events)) return null;
  for (const p of s.players) {
    if (!p || !side(p.side) || !num(p.gold, 0, 9999) || !Array.isArray(p.troops) || !p.troops.every(isTroopId) || !Array.isArray(p.powers) || !Array.isArray(p.hand) || !p.hand.every(isTroopId) || !(p.next === null || isTroopId(p.next)) || !num(p.army, 0, 999) || !num(p.cap, 0, 999)) return null;
    if (typeof p.name !== 'string') return null;
  }
  for (const b of s.buildings) if (!Array.isArray(b) || !num(b[0], -1, 1e5) || !num(b[1], -1, 1e3)) return null;
  for (const u of s.units) if (!Array.isArray(u) || u.length !== 12 || !u.every((v) => num(v, -1e6, 1e9)) || !TROOP_IDS[u[1]] || !side(u[2]) || !(u[9] >= 0 && u[9] <= 3)) return null;
  for (const st of s.stones) if (!Array.isArray(st) || st.length !== 9 || !st.every((v) => num(v, -1e6, 1e9))) return null;
  return s;
}

/** A snap as a scene, on top of the last one (so buildings keep their places). */
export function sceneFromSnap(s: Snap, map: BattleMap, base: Building[]): Scene {
  return {
    t: s.t,
    map,
    players: s.players.map((p) => ({ side: p.side, slot: p.slot, name: p.name, gold: p.gold, troops: p.troops, hand: p.hand, queue: p.next ? [p.next] : [], powers: p.powers, bot: p.bot, army: p.army, cap: p.cap })),
    buildings: base.map((b, i) => ({ ...b, hp: s.buildings[i]?.[0] ?? b.hp, down: s.buildings[i]?.[1] ?? b.down })),
    units: s.units.map(([id, k, sd, x, y, hp, max, f, owner, o, ox, oy]) => ({
      id,
      troop: TROOP_IDS[k]!,
      side: sd as Side,
      owner,
      x,
      y,
      hp,
      max,
      busy: (f & 1) > 0,
      face: f & 2 ? -1 : 1,
      stun: f & 4 ? 1 : 0,
      order: o ? { kind: ORDER_CODES[o]!, x: ox, y: oy } : null,
    })),
    stones: s.stones.map(([sd, fromX, fromY, x, y, at, land, r, big]) => ({ side: sd as Side, fromX, fromY, x, y, at, land, r, big: big === 1, damage: 0, building: 0 })),
    sides: s.sides,
    winner: s.winner,
  };
}

/** The buildings of a fresh battle on a map: where each stands, before any snap says how it's doing. */
export function freshBuildings(map: BattleMap, teams: boolean): Building[] {
  const out: Building[] = [];
  const hp = teams ? KEEP_HP.team : KEEP_HP.solo;
  for (const sd of [0, 1] as Side[]) {
    const k = map.keeps[sd];
    out.push({ kind: 'keep', side: sd, index: -1, x: k.x, y: k.y, r: KEEP_R, hp, max: hp, down: 0, cd: 0 });
    map.towers[sd].forEach((p, index) => out.push({ kind: 'tower', side: sd, index, x: p.x, y: p.y, r: TOWER_R, hp: TOWER_HP, max: TOWER_HP, down: 0, cd: 0 }));
  }
  return out;
}

// ---------- reading what pages send ----------

/** A player's ask, or null if it doesn't make sense. */
export function parseAsk(v: unknown): Ask | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  if (a.kind === 'send' && isTroopId(a.troop) && num(a.x, 0, 100) && num(a.y, 0, 160)) return { kind: 'send', troop: a.troop, x: a.x as number, y: a.y as number };
  if (a.kind === 'catapult' && num(a.x, 0, 100) && num(a.y, 0, 160)) return { kind: 'catapult', x: a.x as number, y: a.y as number };
  if (a.kind === 'order' && Number.isInteger(a.unit) && num(a.unit, 0, 1e9) && (ORDER_KINDS as readonly unknown[]).includes(a.order) && num(a.x, 0, 100) && num(a.y, 0, 160))
    return { kind: 'order', unit: a.unit as number, order: a.order as OrderKind, x: a.x as number, y: a.y as number };
  if (a.kind === 'rally') return { kind: 'rally' };
  return null;
}
