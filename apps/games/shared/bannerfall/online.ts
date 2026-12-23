/**
 * Bannerfall online (no React): what the host's page, the other players' pages and the
 * venue (a Durable Object per join code, worker/bannerfall/) send each other.
 *
 * The host (whoever opened the game, signed in) picks the map and one against one or two
 * against two, and their page runs the battle (game.ts). Everyone, the host too, sits in a
 * seat; empty seats get computer players. Each page sends the troops it sends and the
 * powers it uses to the venue, which passes them to the host's page; the host's page sends
 * what the battle looks like a few times a second (a `Snap`), which the venue passes to
 * everyone else. Only the lobby (seats, settings, the result) is saved.
 */
import { isBotLevel, type BotLevel } from './ai';
import { GATE_HP, GATE_R, KEEP_HP, KEEP_R, gateOf, keepOf, type Building, type Game, type GameEvent, type Player, type PowerId, type Side, type Stone, type Unit } from './game';
import { isMapId, mapById, MAPS, type BattleMap, type MapId } from './maps';
import { TROOP_IDS, cleanLoadout, isTroopId, type Fighter, type TroopId } from './troops';
import { CODE_ALPHABET, CODE_LENGTH, isCode } from '../venue';

export { CODE_ALPHABET, CODE_LENGTH, isCode };

/** A code stays this game's for a day after it was opened. */
export const GAME_FOR_MS = 24 * 60 * 60 * 1000;
/** The host sends a snap this often. */
export const SNAP_MS = 100;
/** Seats: Blue's left and right, then Red's left and right. In one against one, only 0 and 2. */
export const SEATS = 4;
export const seatSide = (seat: number): Side => (seat < 2 ? 0 : 1);
export const seatsInPlay = (teams: boolean) => (teams ? [0, 1, 2, 3] : [0, 2]);
/** The game's player for a seat: the order createGame makes them in. */
export const playerOfSeat = (teams: boolean, seat: number) => (teams ? seat : seat === 0 ? 0 : seat === 2 ? 1 : -1);

export interface Lobby {
  phase: 'lobby' | 'battle' | 'over';
  map: MapId;
  teams: boolean;
  /** How good the computer players in empty seats are. */
  bots: BotLevel;
  /** A new number for each battle the host starts (0 before the first). */
  battle: number;
  /** The side that won the last battle. */
  winner: Side | null;
}

export const NEW_LOBBY: Lobby = { phase: 'lobby', map: MAPS[0]!.id, teams: false, bots: 'normal', battle: 0, winner: null };

export interface SeatView {
  name: string;
  picture: string | null;
  /** Has a page connected right now. */
  online: boolean;
  /** This seat is the host's. */
  host: boolean;
  loadout: Fighter[];
}

export interface BannerView {
  code: string;
  seats: (SeatView | null)[];
  lobby: Lobby;
  /** Your seat, or null. */
  you: number | null;
  /** You're the host. */
  host: boolean;
  /** The host's page is connected. */
  hostOnline: boolean;
}

/** What a player asks for in a battle. The host turns it into a game Command for their seat. */
export type Ask = { kind: 'send'; troop: TroopId; gate: number } | { kind: 'catapult'; x: number; y: number } | { kind: 'rally' };

export type ClientMessage =
  | { t: 'sit'; seat: number }
  | { t: 'stand' }
  | { t: 'loadout'; troops: Fighter[] }
  | { t: 'ask'; ask: Ask }
  /** Host only: */
  | { t: 'lobby'; lobby: Lobby }
  | { t: 'snap'; snap: Snap };

export type ServerMessage =
  | { t: 'view'; view: BannerView }
  | { t: 'snap'; snap: Snap }
  /** To the host: a player's ask, from their seat. */
  | { t: 'ask'; seat: number; ask: Ask }
  | { t: 'gone' }
  | { t: 'error'; message: string };

// ---------- the battle as the others see it ----------

/** What a page draws and plays from: the game itself on the host's page, a snap's copy elsewhere. */
export interface Scene {
  t: number;
  map: BattleMap;
  players: Pick<Player, 'side' | 'slot' | 'name' | 'gold' | 'ready' | 'troops' | 'gates' | 'powers' | 'bot'>[];
  buildings: Building[];
  units: Pick<Unit, 'id' | 'troop' | 'side' | 'x' | 'y' | 'hp' | 'max' | 'busy' | 'face' | 'job'>[];
  stones: Stone[];
  sides: { cd: Record<PowerId, number>; rally: number; sent: number; lost: number; felled: number }[];
  winner: Side | null;
}

/** A snap: the scene, rounded, plus what happened since the last one. */
export interface Snap {
  map: MapId;
  t: number;
  players: { side: Side; slot: number; name: string; gold: number; ready: Partial<Record<TroopId, number>>; troops: TroopId[]; gates: number[]; powers: PowerId[]; bot: BotLevel | null }[];
  /** Each building's health and seconds down, in the game's order. */
  buildings: [number, number][];
  /** id, troop, side, x, y, hp, max, flags (1 busy, 2 facing left, 4 gathering, 8 carrying). */
  units: [number, number, number, number, number, number, number, number][];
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
    players: g.players.map((p) => ({ side: p.side, slot: p.slot, name: p.name, gold: Math.floor(p.gold), ready: Object.fromEntries(Object.entries(p.ready).map(([k, v]) => [k, r1(v ?? 0)])), troops: p.troops, gates: p.gates, powers: p.powers, bot: p.bot })),
    buildings: g.buildings.map((b) => [Math.round(b.hp), r1(b.down)]),
    units: g.units.map((u) => [u.id, TROOP_IDS.indexOf(u.troop), u.side, r1(u.x), r1(u.y), Math.round(u.hp), u.max, (u.busy ? 1 : 0) | (u.face < 0 ? 2 : 0) | (u.job === 'gather' ? 4 : 0) | (u.job === 'home' ? 8 : 0)]),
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
  if (!isMapId(s.map) || !num(s.t, 0, 1e6) || !Array.isArray(s.players) || s.players.length > SEATS || !Array.isArray(s.buildings) || s.buildings.length !== 10) return null;
  if (!Array.isArray(s.units) || s.units.length > 400 || !Array.isArray(s.stones) || s.stones.length > 100 || !Array.isArray(s.sides) || s.sides.length !== 2) return null;
  if (!(s.winner === null || side(s.winner)) || !Array.isArray(s.events)) return null;
  for (const p of s.players) {
    if (!p || !side(p.side) || !num(p.gold, 0, 9999) || !Array.isArray(p.troops) || !p.troops.every(isTroopId) || !Array.isArray(p.gates) || !Array.isArray(p.powers)) return null;
    if (typeof p.name !== 'string' || !p.ready || typeof p.ready !== 'object') return null;
  }
  for (const b of s.buildings) if (!Array.isArray(b) || !num(b[0], -1, 1e5) || !num(b[1], -1, 1e3)) return null;
  for (const u of s.units) if (!Array.isArray(u) || u.length !== 8 || !u.every((v) => num(v, -1e6, 1e9)) || !TROOP_IDS[u[1]] || !side(u[2])) return null;
  for (const st of s.stones) if (!Array.isArray(st) || st.length !== 9 || !st.every((v) => num(v, -1e6, 1e9))) return null;
  return s;
}

/** A snap as a scene, on top of the last one (so buildings keep their places). */
export function sceneFromSnap(s: Snap, map: BattleMap, base: Building[]): Scene {
  return {
    t: s.t,
    map,
    players: s.players.map((p) => ({ side: p.side, slot: p.slot, name: p.name, gold: p.gold, ready: p.ready, troops: p.troops, gates: p.gates, powers: p.powers, bot: p.bot })),
    buildings: base.map((b, i) => ({ ...b, hp: s.buildings[i]?.[0] ?? b.hp, down: s.buildings[i]?.[1] ?? b.down })),
    units: s.units.map(([id, k, sd, x, y, hp, max, f]) => ({ id, troop: TROOP_IDS[k]!, side: sd as Side, x, y, hp, max, busy: (f & 1) > 0, face: f & 2 ? -1 : 1, job: f & 4 ? 'gather' : f & 8 ? 'home' : 'out' })),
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
    map.gates[sd].forEach((p, index) => out.push({ kind: 'gate', side: sd, index, x: p.x, y: p.y, r: GATE_R, hp: GATE_HP, max: GATE_HP, down: 0, cd: 0 }));
  }
  return out;
}

export { gateOf, keepOf, mapById };

// ---------- reading what pages send ----------

/** A player's ask, or null if it doesn't make sense. */
export function parseAsk(v: unknown): Ask | null {
  if (!v || typeof v !== 'object') return null;
  const a = v as Record<string, unknown>;
  if (a.kind === 'send' && isTroopId(a.troop) && Number.isInteger(a.gate) && (a.gate as number) >= 0 && (a.gate as number) < 4) return { kind: 'send', troop: a.troop, gate: a.gate as number };
  if (a.kind === 'catapult' && num(a.x, 0, 100) && num(a.y, 0, 160)) return { kind: 'catapult', x: a.x as number, y: a.y as number };
  if (a.kind === 'rally') return { kind: 'rally' };
  return null;
}

export function parseLobby(v: unknown): Lobby | null {
  if (!v || typeof v !== 'object') return null;
  const l = v as Record<string, unknown>;
  if (!['lobby', 'battle', 'over'].includes(l.phase as string) || !isMapId(l.map) || typeof l.teams !== 'boolean' || !isBotLevel(l.bots)) return null;
  const battle = typeof l.battle === 'number' && Number.isSafeInteger(l.battle) && l.battle >= 0 ? l.battle : 0;
  return { phase: l.phase as Lobby['phase'], map: l.map, teams: l.teams, bots: l.bots, battle, winner: l.winner === 0 || l.winner === 1 ? l.winner : null };
}

/** What a page sent, or null. Snaps can be big; everything else is small. */
export function parseClientMessage(raw: string | null): ClientMessage | null {
  if (!raw || raw.length > 60_000) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  if (m.t !== 'snap' && raw.length > 2000) return null;
  switch (m.t) {
    case 'sit':
      return Number.isInteger(m.seat) && (m.seat as number) >= 0 && (m.seat as number) < SEATS ? { t: 'sit', seat: m.seat as number } : null;
    case 'stand':
      return { t: 'stand' };
    case 'loadout':
      return Array.isArray(m.troops) ? { t: 'loadout', troops: cleanLoadout(m.troops) } : null;
    case 'ask': {
      const ask = parseAsk(m.ask);
      return ask ? { t: 'ask', ask } : null;
    }
    case 'lobby': {
      const lobby = parseLobby(m.lobby);
      return lobby ? { t: 'lobby', lobby } : null;
    }
    case 'snap':
      return m.snap && typeof m.snap === 'object' ? { t: 'snap', snap: m.snap as Snap } : null;
    default:
      return null;
  }
}

/** A page's own made-up id (kept on the phone), so it gets its seat back after a reconnect. */
export const isPageId = (v: string | null): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);
