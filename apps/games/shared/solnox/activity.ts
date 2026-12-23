/**
 * Sol & Nox as a Webecke Party activity (shared/party/activity.ts). It runs on the server,
 * as a room online does today (worker/solnox/host.ts): each page moves its own character
 * (physics.ts) and streams where it is; the rules keep the world (world.ts) and are the
 * only ones that change it.
 *
 * - **Teams** pair the players in the room's order: the first two are a team (Sol, then
 *   Nox), the next two the next team, up to four. With an odd number, the last one plays
 *   both on one keyboard (W A S D for Sol, the arrows for Nox).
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
 *   players; a tie shares it). If every team left before finishing, nobody wins.
 */
import type { Activity, ActivityChange, Heard, Outgoing } from '../party/activity';
import type { Rect } from './level';
import { LEVELS } from './levels';
import { DEAD, SLOTS, parsePos, roleOf, slotOf, teamOf, type Pos } from './online';
import { BODY_H, BODY_W } from './physics';
import { checkDone, newWorld, pressPlates, pullLever, reachFlag, takeGem, TEAMS, type WorldState } from './world';

export interface SolnoxSettings {
  /** The level, from 1. */
  level: number;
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
  level: number;
  /** When the level started, on the server's clock (ms since 1970). World time is counted from it. */
  startedAt: number;
  /** The seat in each slot (team × 2 + role). A seat alone on its team has both slots. */
  slots: (string | null)[];
  /** The teams playing. One whose players all left drops out. */
  teams: number[];
  world: WorldState;
  /** Each slot's last position, by slot number. Kept quietly, never shown in a view. */
  pos: Record<string, LastPos>;
  /** When each seat was last told the server's clock. */
  told: Record<string, number>;
}

/** What a page sees. Nothing in Sol & Nox is secret, so a TV sees the same as anyone. */
export interface SolnoxPartyView {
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

export type SolnoxAct = { t: 'lever'; slot: number; id: string } | { t: 'gem'; slot: number; i: number } | { t: 'flag'; slot: number; i: number } | { t: 'died'; slot: number };

const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const rectOf = (p: Pos): Rect => ({ x: p[0], y: p[1], w: BODY_W, h: BODY_H });
const alive = (h: LastPos | undefined): h is LastPos => !!h && !(h.s[4] & DEAD);
const levelOf = (d: SolnoxPartyData) => LEVELS[d.level - 1]!;

/** A slot's team is still going: playing, and not through its doors yet. */
const going = (d: SolnoxPartyData, slot: number) => d.teams.includes(teamOf(slot)) && d.world.done[teamOf(slot)] === null;

/** Everyone still in the level and alive, where they stand. */
function standing(d: SolnoxPartyData): Rect[] {
  return Object.entries(d.pos).flatMap(([slot, h]) => (alive(h) && going(d, Number(slot)) ? [rectOf(h.s)] : []));
}

export const isOver = (d: SolnoxPartyData) => d.teams.every((t) => d.world.done[t] !== null);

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
  if (!m || typeof m !== 'object' || !int(m.slot, 0, SLOTS - 1)) return null;
  switch (m.t) {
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

export const parseSolnoxSettings = (raw: unknown): SolnoxSettings | null => {
  const level = (raw as { level?: unknown } | null)?.level;
  return int(level, 1, LEVELS.length) ? { level } : null;
};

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
  joinMidway: false,
  runsOn: 'server',
  settings: { initial: { level: 1 }, parse: parseSolnoxSettings },

  start({ players, settings }, ctx) {
    if (players.length < SOLNOX_MIN || players.length > SOLNOX_MAX) return { error: `Sol & Nox takes ${SOLNOX_MIN} to ${SOLNOX_MAX} players.` };
    const slots: (string | null)[] = Array.from({ length: SLOTS }, () => null);
    // In the room's order, two by two; someone left over plays both.
    players.forEach((p, i) => (slots[i] = p.key));
    if (players.length % 2) slots[players.length] = players.at(-1)!.key;
    const teams = Array.from({ length: Math.ceil(players.length / 2) }, (_, t) => t);
    return { data: { level: settings.level, startedAt: ctx.now.getTime(), slots, teams, world: newWorld(LEVELS[settings.level - 1]!), pos: {}, told: {} } };
  },

  parse: parseAct,

  apply(d, from, msg, ctx): ActivityChange<SolnoxPartyData> {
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

  join: () => ({ error: 'Sol & Nox doesn’t take people mid-level.' }),

  leave(d, seat, ctx) {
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
    level: d.level,
    startedAt: d.startedAt,
    now: looking.now,
    slots: d.slots,
    teams: d.teams,
    world: d.world,
    you: looking.seat ? d.slots.flatMap((k, i) => (k === looking.seat ? [i] : [])) : [],
    over: isOver(d),
  }),

  result: (d) => (isOver(d) ? { winners: fastest(d) } : null),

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
    running: (d) => !isOver(d),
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

/** How the players make teams, in words. */
export function teamsLine(players: number): string {
  const pairs = Math.floor(players / 2);
  if (players < 2) return 'Teams of two, in the order people are here.';
  const teams = `${pairs} ${pairs === 1 ? 'team' : 'teams'} of two, in the order people are here`;
  return players % 2 ? `${teams}, and the last one plays both on one keyboard.` : `${teams}.`;
}
