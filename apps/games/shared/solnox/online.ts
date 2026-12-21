/**
 * Sol & Nox online (no React): what pages and the venue (one Durable Object per join code,
 * worker/solnox/) send each other, the teams and their colors.
 *
 * A room has four teams, each a Sol seat and a Nox seat (slots 0 to 7: team × 2 + role).
 * You pick your partner by sitting beside them. The host (whoever opened the room, signed
 * in) picks the level and starts it; every team with both seats filled plays, all on the
 * same map at once.
 *
 * In a level each page moves its own character (physics.ts) and sends where it is about
 * fifteen times a second (`pos`); the venue passes that to everyone else, presses plates
 * from where people stand, and is the only one that changes the world (world.ts): levers,
 * gems, checkpoints and finishing. It sends the whole world to everyone when it changes.
 */
import { CODE_ALPHABET, CODE_LENGTH, isCode } from '../venue';
import { LEVELS } from './levels';
import type { Role } from './level';
import { TEAMS, type WorldState } from './world';

export { CODE_ALPHABET, CODE_LENGTH, isCode };

/** A code stays this room's for a day after it was opened. */
export const GAME_FOR_MS = 24 * 60 * 60 * 1000;
/** A page sends where its character is this often. */
export const POS_MS = 66;
/** Others are drawn this far in the past, so their moves between messages look smooth. */
export const SHOW_BEHIND_MS = 110;

export const SLOTS = TEAMS * 2;
export const teamOf = (slot: number) => Math.floor(slot / 2);
export const roleOf = (slot: number): Role => (slot % 2) as Role;
export const slotOf = (team: number, role: Role) => team * 2 + role;

/**
 * Each team's shades: every Sol is a shade of gold and every Nox a shade of night blue,
 * so you can tell which team is which.
 */
export const TEAM_COLORS: { sol: { name: string; color: string }; nox: { name: string; color: string } }[] = [
  { sol: { name: 'Sunflower', color: '#ffc93c' }, nox: { name: 'Midnight', color: '#4656c8' } },
  { sol: { name: 'Bumblebee', color: '#f2a900' }, nox: { name: 'Indigo', color: '#6b46c1' } },
  { sol: { name: 'Marigold', color: '#ff8f1f' }, nox: { name: 'Twilight', color: '#2f80c0' } },
  { sol: { name: 'Lemon', color: '#f3e45a' }, nox: { name: 'Lavender', color: '#8f84e8' } },
];
export const teamName = (team: number) => `${TEAM_COLORS[team]!.sol.name} & ${TEAM_COLORS[team]!.nox.name}`;
export const colorOf = (team: number, role: Role) => (role === 0 ? TEAM_COLORS[team]!.sol.color : TEAM_COLORS[team]!.nox.color);

export interface Lobby {
  phase: 'lobby' | 'play' | 'results';
  /** The level picked, from 1. */
  level: number;
  /** A new number for each level started (0 before the first). */
  round: number;
  /** When the level started, on the venue's clock (ms since 1970). */
  startedAt: number;
  /** The teams playing this level (both seats filled when it started). */
  teams: number[];
}

export const NEW_LOBBY: Lobby = { phase: 'lobby', level: 1, round: 0, startedAt: 0, teams: [] };

export interface SeatView {
  name: string;
  picture: string | null;
  /** Has a page connected right now. */
  online: boolean;
  /** This seat is the host's. */
  host: boolean;
}

export interface RoomView {
  code: string;
  seats: (SeatView | null)[];
  lobby: Lobby;
  /** Your slot, or null. */
  you: number | null;
  /** You're the host. */
  host: boolean;
  hostOnline: boolean;
}

/**
 * Where a character is: x, y, vx, vy (tiles, tiles a second) and flags. Sent as a short
 * array, fifteen times a second for each player.
 */
export type Pos = [number, number, number, number, number];
export const FACE_LEFT = 1;
export const GROUND = 2;
/** Dead, waiting to come back: drawn as a puff, presses nothing. */
export const DEAD = 4;

export type ClientMessage =
  | { t: 'sit'; slot: number }
  | { t: 'stand' }
  | { t: 'pos'; s: Pos }
  | { t: 'lever'; id: string }
  | { t: 'gem'; i: number }
  | { t: 'flag'; i: number }
  | { t: 'died' }
  /** Host only: */
  | { t: 'level'; level: number }
  | { t: 'start' }
  | { t: 'lobby' };

export type ServerMessage =
  | { t: 'state'; game: RoomView }
  /** The world, whenever it changes, with the venue's clock. */
  | { t: 'world'; round: number; w: WorldState; now: number }
  /** Where someone else is, with the venue's clock when it arrived. */
  | { t: 'p'; i: number; s: Pos; now: number }
  | { t: 'error'; message: string }
  | { t: 'gone' };

const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function parsePos(v: unknown): Pos | null {
  if (!Array.isArray(v) || v.length !== 5) return null;
  if (!v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1000)) return null;
  if (!int(v[4], 0, 15)) return null;
  return v.map((n: number, i) => (i < 4 ? Math.round(n * 1000) / 1000 : n)) as Pos;
}

/** Reads what a page sent, or null if it makes no sense. */
export function parseClientMessage(raw: string | null): ClientMessage | null {
  if (!raw || raw.length > 2000) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  switch (m.t) {
    case 'sit':
      return int(m.slot, 0, SLOTS - 1) ? { t: 'sit', slot: m.slot } : null;
    case 'stand':
    case 'start':
    case 'lobby':
    case 'died':
      return { t: m.t };
    case 'level':
      return int(m.level, 1, LEVELS.length) ? { t: 'level', level: m.level } : null;
    case 'pos': {
      const s = parsePos(m.s);
      return s ? { t: 'pos', s } : null;
    }
    case 'lever':
      return typeof m.id === 'string' && m.id.length <= 20 ? { t: 'lever', id: m.id } : null;
    case 'gem':
    case 'flag':
      return int(m.i, 0, 999) ? { t: m.t, i: m.i } : null;
    default:
      return null;
  }
}

/** Why a level can't start with these seats filled, or null if it can: every team playing needs both a Sol and a Nox. */
export function cantStart(filled: boolean[]): string | null {
  let teams = 0;
  for (let team = 0; team < TEAMS; team++) {
    const sol = filled[slotOf(team, 0)];
    const nox = filled[slotOf(team, 1)];
    if (sol !== nox) return `${teamName(team)} needs a ${sol ? 'Nox' : 'Sol'}.`;
    if (sol) teams++;
  }
  return teams ? null : 'Sit down as a Sol and a Nox to play.';
}

/** The teams that play when a level starts with these seats filled. */
export const teamsReady = (filled: boolean[]) => Array.from({ length: TEAMS }, (_, t) => t).filter((t) => filled[slotOf(t, 0)] && filled[slotOf(t, 1)]);

/** A page's own made-up id (not secret: it only keeps its seat). */
export const isPageId = (v: string | null): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);
