/**
 * Bannerfall as a Webecke Party activity (shared/party/activity.ts). It runs on a player's
 * page (`runsOn: 'page'`): that page (the room's runner) runs the battle with the game's own
 * rules (game.ts) and plays its own seat too. Only what's around the battle is the room's:
 * who sits where, their troops, the battle's number and how it ended.
 *
 * - **Seats** first (`seats`): Bannerfall's four seats are Blue's left and right halves,
 *   then Red's (online.ts); one on one uses only each side's left. Everyone starts without
 *   a seat and picks one: a seat holds one person, anyone may move to an empty one or stand
 *   up, and a player who leaves frees theirs. Two on two, the left half holds the catapult
 *   and the right half the rally horn. The host may switch between one on one and two on
 *   two (three or four players always play two on two), seat anyone still standing in the
 *   empty seats, and starts once everyone has a seat. Computer players at the host's level
 *   take the empty seats.
 * - **Troops** next (`troops`): each phone sends its own saved loadout (and may change
 *   it). The battle starts when everyone's ready, or after `TROOPS_MS`.
 * - **The stream:** players' asks (send a troop, use a power) go to the runner only, with
 *   their seat; the runner's snaps go to every other page. Both are checked here.
 * - **The runner** says when it starts running the battle (`begin`) and how it ended
 *   (`over`, with the winning side). A battle can't be picked up on another page, so when
 *   the runner's page goes, the next runner starts it again from the beginning, with the
 *   same seats and troops: `run` counts the starts, so pages can say so.
 * - **Leaving:** a player who leaves the room frees their seat, and in the battle is played
 *   by a computer from then on; when nobody's left playing, it's over with no winner.
 *
 * Its result: everyone on the winning side. No React.
 */
import type { Activity, ActivityChange, ActivitySeat, From } from '../party/activity';
import { BOT_LEVELS, isBotLevel, type BotLevel } from './ai';
import type { GameEvent, SeatSetup, Setup, Side } from './game';
import { MAPS, isMapId, type MapId } from './maps';
import { SEATS, parseAsk, parseSnap, seatSide, seatsInPlay, type Ask, type Snap } from './online';
import { DEFAULT_LOADOUT, cleanLoadout, isTroopId, type Fighter } from './troops';

/** How long the troops step lasts at most. */
export const TROOPS_MS = 20_000;
/** The longest snap a runner may send, in characters (the room takes up to 64,000). */
export const SNAP_MAX = 60_000;

export interface PartySettings {
  map: MapId;
  /** Two on two (three or four players always are). */
  teams: boolean;
  /** How good the computer players are. */
  bots: BotLevel;
}

export const PARTY_SETTINGS: PartySettings = { map: MAPS[0]!.id, teams: false, bots: 'normal' };

export function parsePartySettings(raw: unknown): PartySettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (!isMapId(s.map) || typeof s.teams !== 'boolean' || !isBotLevel(s.bots)) return null;
  return { map: s.map, teams: s.teams, bots: s.bots };
}

/** Someone playing, in a seat or still picking one. */
export interface PartyPlayer {
  key: string;
  name: string;
  picture: string | null;
  troops: Fighter[];
  ready: boolean;
}

export interface PartyBattle {
  phase: 'seats' | 'troops' | 'battle' | 'over';
  map: MapId;
  teams: boolean;
  bots: BotLevel;
  /** Bannerfall's four seats (online.ts: Blue's left and right, then Red's). Null: a computer player, or a seat not in play. */
  seats: (PartyPlayer | null)[];
  /** Players without a seat yet, in the room's order. Only in the seats step. (Missing in a game saved before the seats step.) */
  standing?: PartyPlayer[];
  /** When the troops step ends (ms since 1970), or null. */
  deadline: number | null;
  /** How many times a runner has started the battle: more than one means it started again. */
  run: number;
  /** The seat whose page runs the battle now, as that page said. */
  runBy: string | null;
  winner: Side | null;
}

export type PartyMessage =
  /** The seats step: take an empty seat (or move to one), or stand up. */
  | { t: 'sit'; seat: number }
  | { t: 'stand' }
  /** The host, in the seats step: one on one or two on two; seat everyone standing; start picking troops. */
  | { t: 'teams'; teams: boolean }
  | { t: 'fill' }
  | { t: 'start' }
  /** The troops step. */
  | { t: 'troops'; troops: Fighter[] }
  | { t: 'ready' };

/** What the runner's page says. */
export type RunnerMessage = { t: 'begin'; seat: string | null } | { t: 'over'; winner: Side };

/** What every page sees: nothing in Bannerfall is secret. */
export interface PartyView {
  phase: PartyBattle['phase'];
  map: MapId;
  teams: boolean;
  bots: BotLevel;
  seats: (PartyPlayer | null)[];
  /** Players still picking a seat. */
  standing: PartyPlayer[];
  /** Your seat (0 to 3), or null. */
  you: number | null;
  /** You're playing (seated or not). */
  playing: boolean;
  run: number;
  /** Whose page runs the battle (their name), once it has started. */
  runBy: string | null;
  winner: Side | null;
  /** Milliseconds left in the troops step, or null. */
  timeLeft: number | null;
}

/** The seats in the order Seat the rest fills them: Blue, then Red, then Blue's right half, then Red's. */
export const seatOrder = (teams: boolean): number[] => (teams ? [0, 2, 1, 3] : [0, 2]);

const standingOf = (d: PartyBattle) => d.standing ?? [];
/** Everyone playing: seated, then standing. */
const people = (d: PartyBattle) => [...d.seats.filter((s): s is PartyPlayer => s !== null), ...standingOf(d)];

/** Sits everyone standing in the empty seats in play, in seatOrder. */
function fill(d: PartyBattle): PartyBattle {
  const seats = [...d.seats];
  const rest = [...standingOf(d)];
  for (const i of seatOrder(d.teams)) if (!seats[i] && rest.length) seats[i] = rest.shift()!;
  return { ...d, seats, standing: rest };
}

/** The seats step: who may sit where, and what the host may do. */
function applySeats(d: PartyBattle, from: From, msg: PartyMessage, now: number): ActivityChange<PartyBattle> {
  const seated = d.seats.findIndex((s) => s?.key === from.seat);
  const stand = standingOf(d).find((p) => p.key === from.seat);
  const me = seated >= 0 ? d.seats[seated]! : stand;
  if (msg.t === 'sit' || msg.t === 'stand') {
    if (!me) return { error: 'You’re watching this battle.' };
    if (msg.t === 'stand') {
      if (seated < 0) return { data: d };
      return { data: { ...d, seats: d.seats.map((s, j) => (j === seated ? null : s)), standing: [...standingOf(d), me] } };
    }
    if (!seatsInPlay(d.teams).includes(msg.seat)) return { error: 'That seat isn’t in this battle.' };
    if (msg.seat === seated) return { data: d };
    if (d.seats[msg.seat]) return { error: 'That seat is taken.' };
    const seats = d.seats.map((s, j) => (j === msg.seat ? me : j === seated ? null : s));
    return { data: { ...d, seats, standing: standingOf(d).filter((p) => p.key !== me.key) } };
  }
  if (msg.t === 'troops' || msg.t === 'ready') return { error: me ? 'Pick your seat first.' : 'You’re watching this battle.' };
  if (!from.host) return { error: 'Only the host can do that.' };
  if (msg.t === 'teams') {
    if (!msg.teams && people(d).length > 2) return { error: 'Three or four players play two on two.' };
    // One on one frees the right halves: whoever sat there stands.
    const inPlay = seatsInPlay(msg.teams);
    const freed = d.seats.filter((s, i): s is PartyPlayer => s !== null && !inPlay.includes(i));
    return { data: { ...d, teams: msg.teams, seats: d.seats.map((s, i) => (inPlay.includes(i) ? s : null)), standing: [...standingOf(d), ...freed] } };
  }
  if (msg.t === 'start') {
    if (standingOf(d).length) return { error: 'Everyone needs a seat first.' };
    return { data: { ...d, phase: 'troops', standing: [], deadline: now + TROOPS_MS } };
  }
  // Seat the rest.
  return { data: fill(d) };
}

/** Once everyone playing is ready, the battle starts. */
function maybeBattle(d: PartyBattle): PartyBattle {
  const all = people(d);
  return d.phase === 'troops' && all.length > 0 && all.every((p) => p.ready) ? { ...d, phase: 'battle', deadline: null } : d;
}

/** The battle a runner's page runs: the seats in play, computer players in the empty ones. */
export function partySetup(v: Pick<PartyView, 'map' | 'teams' | 'bots' | 'seats'>, seed: number): Setup {
  return {
    map: v.map,
    seed,
    seats: seatsInPlay(v.teams).map((i): SeatSetup => {
      const s = v.seats[i];
      return s
        ? { side: seatSide(i), troops: s.troops, name: s.name }
        : { side: seatSide(i), troops: cleanLoadout(null), bot: v.bots, name: `${BOT_LEVELS[v.bots].name} computer` };
    }),
  };
}

const EVENT_KINDS = new Set<GameEvent['kind']>(['send', 'shot', 'hit', 'heal', 'fall', 'boom', 'grain', 'gate', 'keep', 'power', 'won']);
const plain = (v: unknown) => (typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 20);

/**
 * A runner's snap, or null. Stricter than the game's own pages check one: at most
 * `SNAP_MAX` characters, everything parseSnap checks, and each player and event too.
 */
export function parseRunnerSnap(raw: unknown): Snap | null {
  let text: string;
  try {
    text = JSON.stringify(raw);
  } catch {
    return null;
  }
  if (typeof text !== 'string' || text.length > SNAP_MAX) return null;
  const s = parseSnap(raw);
  if (!s) return null;
  for (const p of s.players) {
    if (p.name.length > 40 || !(p.slot === 0 || p.slot === 1) || p.troops.length > 6) return null;
    if (!p.gates.every((g) => Number.isInteger(g) && g >= 0 && g < 4) || !p.powers.every((w) => w === 'catapult' || w === 'rally')) return null;
    if (!(p.bot === null || isBotLevel(p.bot)) || !Object.entries(p.ready).every(([k, v]) => isTroopId(k) && typeof v === 'number' && Number.isFinite(v))) return null;
  }
  if (s.events.length > 60) return null;
  for (const e of s.events) if (!e || typeof e !== 'object' || !EVENT_KINDS.has(e.kind) || !Object.values(e).every(plain)) return null;
  for (const sd of s.sides)
    if (!sd || typeof sd !== 'object' || !sd.cd || ![sd.cd.catapult, sd.cd.rally, sd.rally, sd.sent, sd.lost, sd.felled].every((v) => typeof v === 'number' && Number.isFinite(v)))
      return null;
  return s;
}

export function parseRunnerMessage(raw: unknown): RunnerMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (m.t === 'begin') return { t: 'begin', seat: typeof m.seat === 'string' && m.seat.length <= 12 ? m.seat : null };
  if (m.t === 'over' && (m.winner === 0 || m.winner === 1)) return { t: 'over', winner: m.winner };
  return null;
}

const asPlayer = (s: ActivitySeat): PartyPlayer => ({ key: s.key, name: s.name, picture: s.picture, troops: [...DEFAULT_LOADOUT], ready: false });

export const bannerfallActivity: Activity<PartyBattle, PartySettings, PartyMessage> = {
  id: 'bannerfall',
  name: 'Bannerfall',
  players: { min: 1, max: 4 },
  needsTv: false,
  joinMidway: false,
  runsOn: 'page',
  settings: { initial: PARTY_SETTINGS, parse: parsePartySettings },

  start({ players, settings }) {
    if (players.length < 1 || players.length > 4) return { error: 'Bannerfall takes one to four players.' };
    const teams = settings.teams || players.length > 2;
    const seats: (PartyPlayer | null)[] = Array.from({ length: SEATS }, () => null);
    return { data: { phase: 'seats', map: settings.map, teams, bots: settings.bots, seats, standing: players.map(asPlayer), deadline: null, run: 0, runBy: null, winner: null } };
  },

  parse(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const m = raw as Record<string, unknown>;
    if (m.t === 'sit' && Number.isInteger(m.seat) && (m.seat as number) >= 0 && (m.seat as number) < SEATS) return { t: 'sit', seat: m.seat as number };
    if (m.t === 'teams' && typeof m.teams === 'boolean') return { t: 'teams', teams: m.teams };
    if (m.t === 'stand' || m.t === 'fill' || m.t === 'start' || m.t === 'ready') return { t: m.t };
    if (m.t === 'troops' && Array.isArray(m.troops) && m.troops.length <= 10) return { t: 'troops', troops: cleanLoadout(m.troops) };
    return null;
  },

  apply(d, from, msg, ctx): ActivityChange<PartyBattle> {
    if (d.phase === 'seats') return applySeats(d, from, msg, ctx.now.getTime());
    const i = d.seats.findIndex((s) => s?.key === from.seat);
    if (i < 0) return { error: 'You’re watching this battle.' };
    if (d.phase !== 'troops') return { error: 'The battle has started.' };
    if (msg.t !== 'troops' && msg.t !== 'ready') return { error: 'The seats are set.' };
    const me = d.seats[i]!;
    if (me.ready) return msg.t === 'ready' ? { data: d } : { error: 'You’re ready: your troops are set.' };
    const next = msg.t === 'ready' ? { ...me, ready: true } : { ...me, troops: msg.troops };
    return { data: maybeBattle({ ...d, seats: d.seats.map((s, j) => (j === i ? next : s)) }) };
  },

  join: (d) => ({ data: d }),

  leave(d, seat) {
    if (!people(d).some((p) => p.key === seat)) return { data: d };
    const n: PartyBattle = {
      ...d,
      seats: d.seats.map((s) => (s?.key === seat ? null : s)),
      standing: standingOf(d).filter((p) => p.key !== seat),
      runBy: d.runBy === seat ? null : d.runBy,
    };
    if (d.phase !== 'over' && people(n).length === 0) return { data: { ...n, phase: 'over', deadline: null, winner: null } };
    return { data: maybeBattle(n) };
  },

  deadline: (d) => (d.phase === 'troops' ? d.deadline : null),
  timeout: (d, ctx) => (d.phase === 'troops' && d.deadline !== null && ctx.now.getTime() >= d.deadline ? { data: { ...d, phase: 'battle', deadline: null } } : null),

  view(d, looking): PartyView {
    const you = looking.seat ? d.seats.findIndex((s) => s?.key === looking.seat) : -1;
    const runBy = d.runBy ? (d.seats.find((s) => s?.key === d.runBy)?.name ?? null) : null;
    return {
      phase: d.phase,
      map: d.map,
      teams: d.teams,
      bots: d.bots,
      seats: d.seats,
      standing: standingOf(d),
      you: you >= 0 ? you : null,
      playing: !!looking.seat && people(d).some((p) => p.key === looking.seat),
      run: d.run,
      runBy,
      winner: d.winner,
      timeLeft: d.phase === 'troops' && d.deadline !== null ? Math.max(0, d.deadline - looking.now) : null,
    };
  },

  result(d) {
    if (d.phase !== 'over') return null;
    if (d.winner === null) return { winners: [] };
    return { winners: seatsInPlay(d.teams).flatMap((i) => (seatSide(i) === d.winner && d.seats[i] ? [d.seats[i]!.key] : [])) };
  },

  runner(d, raw) {
    const m = parseRunnerMessage(raw);
    if (!m) return { error: 'That message didn’t make sense.' };
    if (d.phase !== 'battle') return { data: d };
    if (m.t === 'begin') {
      const seat = m.seat && d.seats.some((s) => s?.key === m.seat) ? m.seat : null;
      return { data: { ...d, run: d.run + 1, runBy: seat } };
    }
    if (d.run === 0) return { data: d };
    return { data: { ...d, phase: 'over', winner: m.winner } };
  },

  stream: {
    player: { parse: (raw): Ask | null => parseAsk(raw), to: 'runner' },
    runner: { parse: parseRunnerSnap, to: 'everyone' },
  },
};
