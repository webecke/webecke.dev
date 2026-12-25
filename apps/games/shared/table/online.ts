/**
 * Table games online: what the page and the table's Durable Object (worker/table/) send
 * each other. A table is joined by a code, the same kind as Mafia's. The table
 * sends everyone the table as *they* may see it after every change; the page sends one
 * of these messages. Seats are known by number; account ids never reach the page.
 */
import { BOT_LEVELS, type BotLevel } from './rules';
import { isEmote, type Emote, type EmoteMessage } from '../emotes';
import { isTableGame, type TableGameId } from './games';
import type { Phase } from './table';

export { CODE_ALPHABET, CODE_LENGTH, isCode, normalizeCode } from '../venue';

export type ClientMessage =
  | { t: 'join' }
  | { t: 'leave' }
  | { t: 'bot'; level: BotLevel }
  | { t: 'remove'; seat: number }
  | { t: 'options'; options: unknown }
  | { t: 'start' }
  | { t: 'move'; move: unknown }
  | { t: 'resign' }
  | { t: 'again' }
  | { t: 'lobby' }
  | { t: 'cancel' }
  /** A reaction, once the game is over (shared/emotes.ts). */
  | { t: 'emote'; emote: Emote };

export interface SeatView {
  /** First name only: the app is public. */
  name: string;
  picture: string | null;
  /** A computer player's level, or null for a person. */
  bot: BotLevel | null;
  /** Has the table open right now (computer players always do). */
  online: boolean;
  host: boolean;
  /** Has to move now. */
  toAct: boolean;
  /** Asked for another game. */
  again: boolean;
  /** Where they finished, once the game is over (1 the best). */
  place: number | null;
  /** Gave up this game. */
  resigned: boolean;
  /** Their last emote since the game ended, so someone who opens the table later sees it. */
  emote: Emote | null;
}

export interface TableView<V = unknown, O = unknown> {
  code: string;
  game: TableGameId;
  phase: Phase;
  round: number;
  /** The person looking is the host. */
  host: boolean;
  hostName: string;
  seats: SeatView[];
  /** The seat of the person looking, or null for someone watching. */
  you: number | null;
  options: O;
  /** The game as the person looking may see it, while it's played and after. */
  state: V | null;
  /** The person looking may take a seat. */
  canJoin: boolean;
  minSeats: number;
  maxSeats: number;
  /** Empty seats get computer players when the game starts. */
  fill: boolean;
  /** People connected who aren't playing. */
  watching: number;
}

export type ServerMessage = { t: 'state'; game: TableView } | { t: 'error'; message: string } | { t: 'gone' } | EmoteMessage<number>;

/** The page's message, or null if it isn't one. Moves and settings are checked by the game's rules. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 8000) return null;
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
    case 'leave':
    case 'start':
    case 'resign':
    case 'again':
    case 'lobby':
    case 'cancel':
      return { t: o.t };
    case 'bot':
      return BOT_LEVELS.includes(o.level as BotLevel) ? { t: 'bot', level: o.level as BotLevel } : null;
    case 'remove':
      return Number.isInteger(o.seat) && (o.seat as number) >= 0 && (o.seat as number) < 8 ? { t: 'remove', seat: o.seat as number } : null;
    case 'options':
      return 'options' in o ? { t: 'options', options: o.options } : null;
    case 'emote':
      return isEmote(o.emote) ? { t: 'emote', emote: o.emote } : null;
    case 'move':
      return 'move' in o ? { t: 'move', move: o.move } : null;
    default:
      return null;
  }
}

/** A table, as GET /api/<game>/tables/<code> tells the join box. */
export interface TableSummary {
  code: string;
  game: TableGameId;
  phase: Phase;
  players: number;
}

/** One of your tables, for "Continue" on a game's page. */
export interface YourTable {
  code: string;
  phase: Phase;
  /** Everyone at it, computer players included. */
  players: number;
  /** The other people at it, by id. */
  others: string[];
  /** It's your move. */
  yourMove: boolean;
  updatedAt: string;
}

/** A signed-in person's record at one game, online. */
export interface TableRecord {
  played: number;
  won: number;
  /** Games against people only (no computer players at the table). */
  people: { played: number; won: number };
  /** Games by table size: 2, 3 or 4 seats. */
  bySeats: { seats: number; played: number; won: number }[];
}

/** A table's code may start a new table after this long without a change. Turn-by-turn games last longer than an evening. */
export const CODE_REUSE_MS = 30 * 24 * 60 * 60 * 1000;
/** How many unfinished tables one person may host at once, per game. */
export const MAX_HOSTED = 8;

export function isTableGameId(v: unknown): v is TableGameId {
  return isTableGame(v);
}
