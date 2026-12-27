/**
 * Webecke Party online (docs/party.md): what a room's pages and its venue send each other.
 * A room is one code for an evening: people take seats (guests with a name, or signed in
 * with their goat), the host picks game after game, and the room counts each person's
 * wins. Pages know seats by a short `key`; a seat's secret (the phone's own id) and any
 * account id never leave the Worker. No React.
 */
import { isEmote, type Emote, type EmoteMessage } from '../emotes';
import type { ActivityId } from './activities';
import type { RunsOn } from './activity';

/** A room keeps its code for a day after it was last used. */
export const ROOM_FOR_MS = 24 * 60 * 60 * 1000;
/** How many open rooms one person may have. */
export const MAX_ROOMS = 5;
/** The most seats a room has. */
export const MAX_SEATS = 24;
/** A name's length, in characters. */
export const NAME_MAX = 20;
/** After the host taps Resume, how long until the game carries on (a 3, 2, 1). */
export const RESUME_MS = 3000;
/** How long the host's phone must be away before someone else may take host. */
export const HOST_AWAY_MS = 2 * 60 * 1000;
/** The longest stream or runner message, in characters. */
export const STREAM_MAX = 64_000;
/** The longest any other message may be, but for a game's own with `bigActs` (activity.ts). */
export const ACT_MAX = 4000;
/** How many finished games the room remembers. */
export const HISTORY_MAX = 20;

/**
 * The room's sound, as the host sets it (0 to 100 each): the TVs' whole volume, and its
 * music and its sound effects under it. Every TV in the room plays at these, unless it's
 * muted itself (src/sound.ts).
 */
export interface AudioLevels {
  master: number;
  music: number;
  effects: number;
}
export const AUDIO_KEYS = ['master', 'music', 'effects'] as const;
/** A new room's sound: music well under the effects, so the game's own sounds come through. */
export const DEFAULT_AUDIO: AudioLevels = { master: 80, music: 50, effects: 100 };

/** A level from a page: a number, rounded and kept to 0 to 100; null if it isn't a number. */
export function tidyLevel(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.min(100, Math.max(0, Math.round(v)));
}

/** A phone's own id for its seat, made on the phone: like Goat Royale's. */
export const isSeatSecret = (v: string | null | undefined): v is string => !!v && /^[a-zA-Z0-9]{16,40}$/.test(v);

/** Tidies a typed name: no control characters, single spaces, at most NAME_MAX characters. Empty if nothing's left. */
export function tidyName(raw: string): string {
  return [
    ...raw
      .replace(/[\p{Cc}\p{Cf}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim(),
  ]
    .slice(0, NAME_MAX)
    .join('')
    .trim();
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
  /** Games played tonight. */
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
  /** A page is running it (always, for a game the server runs). False: waiting for a TV, or a player's page. */
  runnerHere: boolean;
  /** Where it runs right now (`runsNow` in shared/party/activity.ts). */
  runsOn: RunsOn;
  /**
   * The host paused it, or null. `resumesIn`: ms until it carries on after a Resume (the
   * 3, 2, 1), or null while it stays paused. A game running on a page stands still until then.
   */
  paused: { resumesIn: number | null } | null;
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
  seats: SeatView[];
  /** This page's seat, or null (a TV, or someone not seated). */
  you: string | null;
  /** This page is a TV. */
  tv: boolean;
  /** This page runs the game being played (a game that runs on the TV or a page). */
  runner: boolean;
  /** TVs showing the room now. */
  tvs: number;
  /** Pages open without a seat (TVs aside). */
  watching: number;
  activity: ActivityView | null;
  /** The host picked a game with fewer spots than people here: who's in so far (seat keys, first come). */
  signup: SignupView | null;
  /** The game the host has chosen to play next (and the one on, or just played), or null for none yet. */
  choice: ActivityId | null;
  /** The settings each game was last played with, so Play again and the shelf keep them. */
  shelf: Partial<Record<ActivityId, unknown>>;
  history: PastGame[];
  /** You may take host: the host's phone has been away a while. */
  canTakeHost: boolean;
  /** The room's sound levels (the host's Sound button). */
  audio: AudioLevels;
  /** You were removed from this room's game in progress; you can join again from the lobby. */
  kicked: boolean;
}

export interface SignupView {
  id: ActivityId;
  in: string[];
  min: number;
  max: number;
}

export type ClientMessage =
  | { t: 'join'; name: string }
  | { t: 'rename'; name: string }
  | { t: 'leave' }
  | { t: 'kick'; seat: string }
  | { t: 'host'; seat: string }
  | { t: 'take-host' }
  /** The host chooses the next game (null for none), with its settings to keep, if given. */
  | { t: 'choose'; activity: ActivityId | null; settings?: unknown }
  | { t: 'pick'; activity: ActivityId; settings: unknown }
  | { t: 'in' }
  | { t: 'out' }
  | { t: 'go' }
  | { t: 'again' }
  | { t: 'end' }
  /** The host ends the whole party: every page is told it's over, and the code is free again. */
  | { t: 'end-party' }
  | { t: 'lobby' }
  /** The host stops the game for a moment, and starts it again (after a 3, 2, 1). */
  | { t: 'pause' }
  | { t: 'resume' }
  /** The host sets the room's sound: any of its levels, each 0 to 100. */
  | { t: 'audio' } & Partial<AudioLevels>
  | { t: 'act'; m: unknown }
  /** A reaction, once a game is over (shared/emotes.ts): passed on, never saved. */
  | { t: 'emote'; emote: Emote }
  /** From the page running the game: for its rules (`runner` in activity.ts). */
  | { t: 'run'; m: unknown }
  /** A stream message (`stream` in activity.ts): passed on, never saved. */
  | { t: 's'; m: unknown };

/** `s`: a stream message, from a seat, or null from the runner or the rules. */
export type ServerMessage = { t: 'state'; game: RoomView } | { t: 'error'; message: string } | { t: 'gone' } | { t: 's'; from: string | null; m: unknown } | EmoteMessage<string>;

const isKey = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{1,12}$/.test(v);

/** The page's message, or null if it isn't one. `activities` says which games there are. */
export function parseClientMessage(raw: unknown, activities: readonly string[]): ClientMessage | null {
  // A runner's snapshots can be big (a whole battle), and so can a drawing (a game with
  // `bigActs`: the room checks which); anything else is small.
  if (typeof raw !== 'string' || raw.length > STREAM_MAX) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const o = m as Record<string, unknown>;
  if (o.t !== 's' && o.t !== 'run' && o.t !== 'act' && raw.length > ACT_MAX) return null;
  switch (o.t) {
    case 'join':
    case 'rename':
      return typeof o.name === 'string' && o.name.length <= 200 ? { t: o.t, name: o.name } : null;
    case 'leave':
    case 'take-host':
    case 'again':
    case 'end':
    case 'end-party':
    case 'lobby':
    case 'in':
    case 'out':
    case 'go':
    case 'pause':
    case 'resume':
      return { t: o.t };
    case 'kick':
    case 'host':
      return isKey(o.seat) ? { t: o.t, seat: o.seat } : null;
    case 'choose': {
      if (o.activity === null) return { t: 'choose', activity: null };
      if (typeof o.activity !== 'string' || !activities.includes(o.activity)) return null;
      return 'settings' in o ? { t: 'choose', activity: o.activity as ActivityId, settings: o.settings } : { t: 'choose', activity: o.activity as ActivityId };
    }
    case 'pick': {
      if (typeof o.activity !== 'string' || !activities.includes(o.activity)) return null;
      return { t: 'pick', activity: o.activity as ActivityId, settings: o.settings ?? null };
    }
    case 'audio': {
      const out: { t: 'audio' } & Partial<AudioLevels> = { t: 'audio' };
      for (const k of AUDIO_KEYS) {
        if (!(k in o)) continue;
        const v = tidyLevel(o[k]);
        if (v === null) return null;
        out[k] = v;
      }
      return Object.keys(out).length > 1 ? out : null;
    }
    case 'emote':
      return isEmote(o.emote) ? { t: 'emote', emote: o.emote } : null;
    case 'act':
    case 'run':
    case 's':
      return 'm' in o ? { t: o.t, m: o.m } : null;
  }
  return null;
}

/** What GET /api/party/rooms/<code> answers. */
export interface RoomSummary {
  code: string;
  seats: number;
}
