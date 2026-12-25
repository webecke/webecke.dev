/**
 * Sol & Nox as a Webecke Party activity (shared/party/activity.ts), the only way to play it
 * online. It runs on the server: each page moves its own character (physics.ts) and streams
 * where it is; the rules keep the world (world.ts) and are the only ones that change it.
 *
 * - **Seats first** (`phase: 'seats'`): four teams, each a Sol seat and a Nox seat (slots
 *   0 to 7: team × 2 + role). Each player sits in one empty seat, and picks their partner
 *   by sitting beside them; they may move to any empty seat, or stand up and watch. Someone
 *   alone on a team can take its other seat too and play both, on one keyboard (W A S D for
 *   Sol, the arrows for Nox). A player who leaves frees their seats, and someone who joins
 *   the room now can sit too. The host starts the level once every team with anyone in it
 *   is whole (`whyNot`); whoever isn't sitting watches it.
 * - **Next level, same teams**: the settings may carry the seats (`seats`), as the host's
 *   Next level and Play again send them. Everyone in them still here keeps their seat, and
 *   if that's everyone playing and every team is whole, the level starts at once. Otherwise
 *   (someone new, or a partner gone) the seat step comes first, with those seats kept.
 * - **Positions** (`{ i: slot, s: Pos }`, about 15 a second) go to every page as they
 *   are, and the rules hear them: each slot's last position is kept quietly, and plates
 *   and doors are pressed from it. A plate pressed or let go, or a team through its
 *   doors, is a saved change. A position nobody has sent again for a few seconds (a page
 *   closed) stops pressing anything (`clock`).
 * - **Levers, gems, flags and falls** are `act` messages, each checked against where that
 *   slot was last heard. A refusal changes nothing, so the page gets the world back.
 * - **Leaving mid-level:** the partner takes both characters. A team with nobody left
 *   drops out.
 * - **The result:** once every team is through its doors, the fastest team wins (both
 *   players; a tie shares it). If every team left before finishing, or everyone left
 *   while picking seats, nobody wins.
 */
import type { Activity, ActivityChange, Heard, Outgoing } from '../party/activity';
import type { Rect } from './level';
import { LEVELS } from './levels';
import { DEAD, SLOTS, parsePos, roleOf, slotOf, teamName, teamOf, type Pos } from './online';
import { BODY_H, BODY_W } from './physics';
import { checkDone, newWorld, pressPlates, pullLever, reachFlag, takeGem, TEAMS, type WorldState } from './world';

export interface SolnoxSettings {
  /** The level, from 1. */
  level: number;
  /** Who sits where, by slot (seat keys), to play with the same teams: Next level and Play again. */
  seats?: (string | null)[];
}

export const SOLNOX_MIN = 2;
export const SOLNOX_MAX = TEAMS * 2;
/** A position not heard again for this long stops pressing plates (its page closed or went to sleep). */
export const STALE_MS = 5000;
/** How often a page is told the server's clock (it draws gates and platforms from it). */
export const TELL_MS = 1000;

export interface LastPos {
  s: Pos;
  /** When it arrived, on the server's clock. */
  at: number;
}

export interface SolnoxPartyData {
  /** Picking seats (`'seats'`), or the level. Missing in a level started before seats were a step. */
  phase?: 'seats' | 'play';
  /** Everyone playing (seat keys): only they may sit. */
  players?: string[];
  level: number;
  /** When the level started, on the server's clock (ms since 1970). World time is counted from it. 0 while picking seats. */
  startedAt: number;
  /** The seat in each slot (team × 2 + role). Someone playing both has both of their team's slots. */
  slots: (string | null)[];
  /** The teams playing (none while picking seats). One whose players all left drops out. */
  teams: number[];
  world: WorldState;
  /** Each slot's last position, by slot number. Kept quietly, never shown in a view. */
  pos: Record<string, LastPos>;
  /** When each seat was last told the server's clock. */
  told: Record<string, number>;
}

/** What a page sees. Nothing in Sol & Nox is secret, so a TV sees the same as anyone. */
export interface SolnoxPartyView {
  phase: 'seats' | 'play';
  /** Everyone playing: those not sitting watch the level. */
  players: string[];
  /** While picking seats: why the host can't start yet, or null when they can. */
  why: string | null;
  level: number;
  startedAt: number;
  /** The server's clock when this view was made. */
  now: number;
  slots: (string | null)[];
  teams: number[];
  world: WorldState;
  /** This page's slots: one, two for someone on their own, or none. */
  you: number[];
  over: boolean;
}

/** A position, as pages stream it. */
export interface StreamPos {
  i: number;
  s: Pos;
}

/** What the rules stream to one page: the server's clock. */
export interface StreamNow {
  now: number;
}

export type SolnoxAct =
  /** The level: */
  | { t: 'lever'; slot: number; id: string }
  | { t: 'gem'; slot: number; i: number }
  | { t: 'flag'; slot: number; i: number }
  | { t: 'died'; slot: number }
  /** Picking seats: sit in an empty seat (moving from yours), or keep just this one of the two you have. */
  | { t: 'sit'; slot: number }
  /** Take the other seat of your team too, and play both. */
  | { t: 'both' }
  /** Stand up and watch. */
  | { t: 'stand' }
  /** The host starts the level. */
  | { t: 'go' };

const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const rectOf = (p: Pos): Rect => ({ x: p[0], y: p[1], w: BODY_W, h: BODY_H });
const alive = (h: LastPos | undefined): h is LastPos => !!h && !(h.s[4] & DEAD);
const levelOf = (d: SolnoxPartyData) => LEVELS[d.level - 1]!;

const picking = (d: SolnoxPartyData) => d.phase === 'seats';
/** Everyone playing. A level from before seats were a step didn't keep them: whoever has a slot. */
const playersOf = (d: SolnoxPartyData) => d.players ?? [...new Set(d.slots.filter((k): k is string => !!k))];
const TEAM_LIST = Array.from({ length: TEAMS }, (_, t) => t);
/** The teams with both seats filled. */
const wholeTeams = (slots: (string | null)[]) => TEAM_LIST.filter((t) => slots[slotOf(t, 0)] && slots[slotOf(t, 1)]);

/** A slot's team is still going: playing, and not through its doors yet. */
const going = (d: SolnoxPartyData, slot: number) => !picking(d) && d.teams.includes(teamOf(slot)) && d.world.done[teamOf(slot)] === null;

/** Why the level can't start with these seats, or null if it can: every team with anyone in it needs both its Sol and its Nox. */
export function whyNot(slots: (string | null)[]): string | null {
  for (const team of TEAM_LIST) {
    const sol = slots[slotOf(team, 0)];
    const nox = slots[slotOf(team, 1)];
    if (!sol !== !nox) return `${teamName(team)} needs a ${sol ? 'Nox' : 'Sol'}.`;
  }
  return wholeTeams(slots).length ? null : 'Sit down as a Sol and a Nox to play.';
}

/** The level starts, with every whole team. */
function begin(d: SolnoxPartyData, now: number): SolnoxPartyData {
  return { ...d, phase: 'play', startedAt: now, teams: wholeTeams(d.slots), world: newWorld(LEVELS[d.level - 1]!), pos: {}, told: {} };
}

/** Everyone still in the level and alive, where they stand. */
function standing(d: SolnoxPartyData): Rect[] {
  return Object.entries(d.pos).flatMap(([slot, h]) => (alive(h) && going(d, Number(slot)) ? [rectOf(h.s)] : []));
}

export const isOver = (d: SolnoxPartyData) => !picking(d) && d.teams.every((t) => d.world.done[t] !== null);

/** The level with new positions: plates pressed from them, and the team through its doors if both stand in them. */
function press(d: SolnoxPartyData, pos: Record<string, LastPos>, t: number, team: number | null): { data: SolnoxPartyData; changed: boolean } {
  const level = levelOf(d);
  const world = structuredClone(d.world);
  const n: SolnoxPartyData = { ...d, pos, world };
  let changed = pressPlates(level, world, standing(n), t);
  if (team !== null) {
    const sol = pos[slotOf(team, 0)];
    const nox = pos[slotOf(team, 1)];
    if (alive(sol) && alive(nox) && checkDone(level, world, team, rectOf(sol.s), rectOf(nox.s), t)) {
      changed = true;
      const rest = { ...pos };
      delete rest[slotOf(team, 0)];
      delete rest[slotOf(team, 1)];
      n.pos = rest;
      pressPlates(level, world, standing(n), t);
    }
  }
  return changed ? { data: n, changed } : { data: { ...d, pos }, changed };
}

function parseAct(raw: unknown): SolnoxAct | null {
  const m = raw as Record<string, unknown> | null;
  if (!m || typeof m !== 'object') return null;
  if (m.t === 'both' || m.t === 'stand' || m.t === 'go') return { t: m.t };
  if (!int(m.slot, 0, SLOTS - 1)) return null;
  switch (m.t) {
    case 'sit':
      return { t: 'sit', slot: m.slot };
    case 'lever':
      return typeof m.id === 'string' && m.id.length <= 20 ? { t: 'lever', slot: m.slot, id: m.id } : null;
    case 'gem':
    case 'flag':
      return int(m.i, 0, 999) ? { t: m.t, slot: m.slot, i: m.i } : null;
    case 'died':
      return { t: 'died', slot: m.slot };
    default:
      return null;
  }
}

export function parseStreamPos(raw: unknown): StreamPos | null {
  const m = raw as { i?: unknown; s?: unknown } | null;
  if (!m || typeof m !== 'object' || !int(m.i, 0, SLOTS - 1)) return null;
  const s = parsePos(m.s);
  return s ? { i: m.i, s } : null;
}

/** Seats sent with the settings: a seat key or nobody in each slot, and nobody in two seats unless they're both of one team. */
function parseSeats(raw: unknown): (string | null)[] | null {
  if (!Array.isArray(raw) || raw.length !== SLOTS) return null;
  if (!raw.every((k) => k === null || (typeof k === 'string' && k.length >= 1 && k.length <= 40))) return null;
  const seats = raw as (string | null)[];
  for (const k of new Set(seats)) {
    if (k === null) continue;
    const mine = seats.flatMap((x, j) => (x === k ? [j] : []));
    if (mine.length > 2 || (mine.length === 2 && teamOf(mine[0]!) !== teamOf(mine[1]!))) return null;
  }
  return seats;
}

export const parseSolnoxSettings = (raw: unknown): SolnoxSettings | null => {
  const r = raw as { level?: unknown; seats?: unknown } | null;
  const level = r?.level;
  if (!int(level, 1, LEVELS.length)) return null;
  if (r!.seats === undefined) return { level };
  const seats = parseSeats(r!.seats);
  return seats ? { level, seats } : null;
};

/** The settings for another level with the same teams: Next level, or Play again. */
export const sameTeams = (level: number, v: Pick<SolnoxPartyView, 'slots'>): SolnoxSettings => ({ level, seats: v.slots });

/** Picking seats: what a player's seat message does. */
function seat(d: SolnoxPartyData, from: string, msg: Extract<SolnoxAct, { t: 'sit' | 'both' | 'stand' }>): ActivityChange<SolnoxPartyData> {
  if (!playersOf(d).includes(from)) return { error: 'You’re watching this one.' };
  const mine = d.slots.flatMap((k, i) => (k === from ? [i] : []));
  const slots = [...d.slots];
  if (msg.t === 'stand') {
    if (!mine.length) return { data: d };
    for (const i of mine) slots[i] = null;
  } else if (msg.t === 'both') {
    if (mine.length !== 1) return { error: mine.length ? 'You’re playing both already.' : 'Sit down first.' };
    const other = slotOf(teamOf(mine[0]!), roleOf(mine[0]!) === 0 ? 1 : 0);
    if (slots[other]) return { error: 'Someone’s sitting there.' };
    slots[other] = from;
  } else if (mine.includes(msg.slot)) {
    // Playing both: keep just this one.
    if (mine.length === 1) return { data: d };
    for (const i of mine) if (i !== msg.slot) slots[i] = null;
  } else {
    if (slots[msg.slot]) return { error: 'Someone’s sitting there.' };
    for (const i of mine) slots[i] = null;
    slots[msg.slot] = from;
  }
  return { data: { ...d, slots } };
}

/** The seats on the fastest team (a tie shares it). */
export function fastest(d: SolnoxPartyData): string[] {
  const times = d.teams.flatMap((t) => (d.world.done[t] !== null ? [d.world.done[t]!] : []));
  if (!times.length) return [];
  const best = Math.min(...times);
  const seats = d.teams.filter((t) => d.world.done[t] === best).flatMap((t) => [d.slots[slotOf(t, 0)], d.slots[slotOf(t, 1)]]);
  return [...new Set(seats.filter((k): k is string => !!k))];
}

export const solnoxActivity: Activity<SolnoxPartyData, SolnoxSettings, SolnoxAct> = {
  id: 'solnox',
  name: 'Sol & Nox',
  players: { min: SOLNOX_MIN, max: SOLNOX_MAX },
  needsTv: false,
  // Only while seats are picked: a level that's on doesn't take anyone (join says no, so they watch).
  joinMidway: true,
  runsOn: 'server',
  settings: { initial: { level: 1 }, parse: parseSolnoxSettings },

  start({ players, settings }, ctx) {
    if (players.length < SOLNOX_MIN || players.length > SOLNOX_MAX) return { error: `Sol & Nox takes ${SOLNOX_MIN} to ${SOLNOX_MAX} players.` };
    const keys = players.map((p) => p.key);
    // The same teams, for those still here.
    const slots = Array.from({ length: SLOTS }, (_, i) => settings.seats?.[i] ?? null).map((k) => (k && keys.includes(k) ? k : null));
    const d: SolnoxPartyData = {
      phase: 'seats',
      players: keys,
      level: settings.level,
      startedAt: 0,
      slots,
      teams: [],
      world: newWorld(LEVELS[settings.level - 1]!),
      pos: {},
      told: {},
    };
    // Everyone has their seat, and every team is whole: straight into the level.
    const seated = keys.every((k) => slots.includes(k));
    return { data: settings.seats && seated && !whyNot(slots) ? begin(d, ctx.now.getTime()) : d };
  },

  parse: parseAct,

  apply(d, from, msg, ctx): ActivityChange<SolnoxPartyData> {
    if (msg.t === 'sit' || msg.t === 'both' || msg.t === 'stand' || msg.t === 'go') {
      if (!picking(d)) return { error: 'The level’s on. Wait for the next one.' };
      if (msg.t !== 'go') return seat(d, from.seat, msg);
      if (!from.host) return { error: 'Only the host starts the level.' };
      const why = whyNot(d.slots);
      return why ? { error: why } : { data: begin(d, ctx.now.getTime()) };
    }
    // A level act while seats are picked: nothing to do.
    if (picking(d)) return { data: d };
    if (d.slots[msg.slot] !== from.seat) return { error: 'You’re not playing this level.' };
    // A finished team, or a game that's over, changes nothing.
    if (!going(d, msg.slot)) return { data: d };
    const level = levelOf(d);
    const team = teamOf(msg.slot);
    const world = structuredClone(d.world);
    let changed = false;
    if (msg.t === 'died') {
      world.deaths[team]!++;
      changed = true;
    } else {
      // Checked against where this character was last heard; dead, it reaches nothing.
      const p = d.pos[msg.slot];
      if (alive(p)) {
        const body = rectOf(p.s);
        const t = ctx.now.getTime() - d.startedAt;
        if (msg.t === 'lever') changed = pullLever(level, world, msg.id, body, t);
        else if (msg.t === 'gem') changed = takeGem(level, world, msg.i, team, roleOf(msg.slot), body);
        else changed = reachFlag(level, world, msg.i, team, body);
      }
    }
    // A no changes nothing: the page gets the world back and puts back what it guessed.
    return { data: changed ? { ...d, world } : d };
  },

  join: (d, seat) => (picking(d) ? { data: { ...d, players: [...playersOf(d).filter((k) => k !== seat.key), seat.key] } } : { error: 'Sol & Nox doesn’t take people mid-level.' }),

  leave(d, seat, ctx) {
    if (d.players) d = { ...d, players: d.players.filter((k) => k !== seat) };
    if (picking(d)) return { data: { ...d, slots: d.slots.map((k) => (k === seat ? null : k)) } };
    const mine = d.slots.flatMap((k, i) => (k === seat ? [i] : []));
    if (!mine.length) return { data: d };
    const slots = [...d.slots];
    const pos = { ...d.pos };
    let teams = d.teams;
    for (const slot of mine) {
      delete pos[slot];
      const partner = slots[slotOf(teamOf(slot), roleOf(slot) === 0 ? 1 : 0)];
      // Their partner plays both now; a team with nobody left drops out (unless it already finished).
      slots[slot] = partner === seat ? null : (partner ?? null);
      if (!slots[slot] && d.world.done[teamOf(slot)] === null) teams = teams.filter((t) => t !== teamOf(slot));
    }
    return { data: press({ ...d, slots, teams }, pos, ctx.now.getTime() - d.startedAt, null).data };
  },

  deadline: () => null,
  timeout: () => null,

  view: (d, looking): SolnoxPartyView => ({
    phase: picking(d) ? 'seats' : 'play',
    players: playersOf(d),
    why: picking(d) ? whyNot(d.slots) : null,
    level: d.level,
    startedAt: d.startedAt,
    now: looking.now,
    slots: d.slots,
    teams: d.teams,
    world: d.world,
    you: looking.seat ? d.slots.flatMap((k, i) => (k === looking.seat ? [i] : [])) : [],
    over: isOver(d),
  }),

  // Everyone left while picking seats: over, and nobody won.
  result: (d) => (isOver(d) ? { winners: fastest(d) } : picking(d) && !playersOf(d).length ? { winners: [] } : null),

  stream: {
    player: { parse: parseStreamPos, to: 'everyone' },
    hear(d, seat, raw, ctx): Heard<SolnoxPartyData> | null {
      const m = raw as StreamPos;
      if (d.slots[m.i] !== seat || !going(d, m.i)) return null;
      const now = ctx.now.getTime();
      const tell = now - (d.told[seat] ?? 0) >= TELL_MS;
      const send: Outgoing[] | undefined = tell ? [{ to: { seat }, m: { now } satisfies StreamNow }] : undefined;
      const { data, changed } = press(tell ? { ...d, told: { ...d.told, [seat]: now } } : d, { ...d.pos, [m.i]: { s: m.s, at: now } }, now - d.startedAt, teamOf(m.i));
      return { data, quiet: !changed, send };
    },
  },

  clock: {
    ms: 1000,
    running: (d) => !picking(d) && !isOver(d),
    tick(d, ctx) {
      const now = ctx.now.getTime();
      const stale = Object.keys(d.pos).filter((slot) => now - d.pos[slot]!.at >= STALE_MS);
      if (!stale.length) return null;
      const pos = { ...d.pos };
      for (const slot of stale) delete pos[slot];
      const { data, changed } = press(d, pos, now - d.startedAt, null);
      return { data, quiet: !changed };
    },
  },
};
