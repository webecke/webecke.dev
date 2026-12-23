/**
 * Webecke Party online (docs/party.md): what a room's pages and its venue send each other.
 * A room is one code for an evening: people take seats (guests with a name, or signed in
 * with their goat), the host picks game after game, and the room counts each person's
 * wins. Pages know seats by a short `key`; a seat's secret (the phone's own id) and any
 * account id never leave the Worker. No React.
 */
import type { ActivityId } from './activities';

/** A room keeps its code for a day after it was last used. */
export const ROOM_FOR_MS = 24 * 60 * 60 * 1000;
/** How many open rooms one person may have. */
export const MAX_ROOMS = 5;
/** The most seats a room has. */
export const MAX_SEATS = 24;
/** A name's length, in characters. */
export const NAME_MAX = 20;
/** How long the host's phone must be away before someone else may take host. */
export const HOST_AWAY_MS = 2 * 60 * 1000;
/** How many finished games the room remembers. */
export const HISTORY_MAX = 20;

/** When more people are here than a game takes: the host picks who plays, or the room takes turns. */
export type WhoPlays = 'host' | 'turns';
export const WHO_PLAYS: readonly WhoPlays[] = ['host', 'turns'];

/** A phone's own id for its seat, made on the phone: like Goat Royale's. */
export const isSeatSecret = (v: string | null | undefined): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);

/** Tidies a typed name: no control characters, single spaces, at most NAME_MAX characters. Empty if nothing's left. */
export function tidyName(raw: string): string {
  return [...raw.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, NAME_MAX).join('').trim();
}

export interface SeatView {
  key: string;
  name: string;
  picture: string | null;
  online: boolean;
  host: boolean;
  /** Signed in (their goat and name come from their account) or a guest. */
  guest: boolean;
  wins: number;
  /** Games played tonight: who plays next, with take turns. */
  played: number;
}

/** A game being played, or just finished, in the room. */
export interface ActivityView {
  id: ActivityId;
  /** Which game this is in the room, counting from 1: phones count a play once per game. */
  game: number;
  /** Who's playing (seat keys). */
  players: string[];
  /** The activity, as this page may see it. */
  view: unknown;
  /** Its winners (seat keys) once it's over, or null while it's going. */
  winners: string[] | null;
}

export interface PastGame {
  id: ActivityId;
  /** The winners' names as they were then. */
  winners: string[];
  at: string;
}

export interface RoomView {
  code: string;
  host: string;
  hostName: string;
  whoPlays: WhoPlays;
  seats: SeatView[];
  /** This page's seat, or null (a TV, or someone not seated). */
  you: string | null;
  /** This page is a TV. */
  tv: boolean;
  /** TVs showing the room now. */
  tvs: number;
  /** Pages open without a seat (TVs aside). */
  watching: number;
  activity: ActivityView | null;
  /** The settings each game was last played with, so Play again and the shelf keep them. */
  shelf: Partial<Record<ActivityId, unknown>>;
  history: PastGame[];
  /** You may take host: the host's phone has been away a while. */
  canTakeHost: boolean;
  /** You were removed from this room's game in progress; you can join again from the lobby. */
  kicked: boolean;
}

export type ClientMessage =
  | { t: 'join'; name: string }
  | { t: 'rename'; name: string }
  | { t: 'leave' }
  | { t: 'kick'; seat: string }
  | { t: 'host'; seat: string }
  | { t: 'take-host' }
  | { t: 'who-plays'; whoPlays: WhoPlays }
  | { t: 'pick'; activity: ActivityId; settings: unknown; players: string[] | null }
  | { t: 'again' }
  | { t: 'end' }
  | { t: 'lobby' }
  | { t: 'act'; m: unknown };

export type ServerMessage = { t: 'state'; game: RoomView } | { t: 'error'; message: string } | { t: 'gone' };

const isKey = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v);

/** The page's message, or null if it isn't one. `activities` says which games there are. */
export function parseClientMessage(raw: unknown, activities: readonly string[]): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 4000) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  switch (o.t) {
    case 'join':
    case 'rename':
      return typeof o.name === 'string' && o.name.length <= 200 ? { t: o.t, name: o.name } : null;
    case 'leave':
    case 'take-host':
    case 'again':
    case 'end':
    case 'lobby':
      return { t: o.t };
    case 'kick':
    case 'host':
      return isKey(o.seat) ? { t: o.t, seat: o.seat } : null;
    case 'who-plays':
      return WHO_PLAYS.includes(o.whoPlays as WhoPlays) ? { t: 'who-plays', whoPlays: o.whoPlays as WhoPlays } : null;
    case 'pick': {
      if (typeof o.activity !== 'string' || !activities.includes(o.activity)) return null;
      const players = o.players === null || o.players === undefined ? null : o.players;
      if (players !== null && !(Array.isArray(players) && players.length <= MAX_SEATS && players.every(isKey))) return null;
      return { t: 'pick', activity: o.activity as ActivityId, settings: o.settings ?? null, players: players as string[] | null };
    }
    case 'act':
      return 'm' in o ? { t: 'act', m: o.m } : null;
  }
  return null;
}

/** What GET /api/party/rooms/<code> answers. */
export interface RoomSummary {
  code: string;
  seats: number;
}
