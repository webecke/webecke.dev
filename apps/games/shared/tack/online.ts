/**
 * Tack online: what the page and the Worker send each other. Each game lives in its own
 * Durable Object (worker/tack/), which the page talks to over a WebSocket; the lobby and
 * everyone's win/loss records are in the app's database.
 */
import { isEmote, type Emote, type EmoteMessage } from '../emotes';
import { isLevel, type Level } from './ai';
import { isVariant, type Mark, type Variant } from './rules';

export type Status = 'waiting' | 'active' | 'finished' | 'cancelled';

export interface Player {
  /** First name only: the app is public, so full names stay out of it. */
  name: string;
  picture: string | null;
}

/** How a round ended: three in a row, every board closed with no winner, or a resignation. */
export type Ending = { winner: Mark; reason: 'line' | 'resigned' } | { winner: 'draw'; reason: 'full' };

/** One game as a person sees it. */
export interface GameView {
  id: string;
  variant: Variant;
  status: Status;
  /** Who plays X and O this round. Players swap marks each rematch, so X starts in turn. */
  players: Record<Mark, Player | null>;
  /** The mark the person looking plays this round, or null if they're watching. */
  you: Mark | null;
  /** True if the person looking started this game (they can cancel it while it waits). */
  host: boolean;
  /** Every move this round, as cells (see shared/tack/rules.ts). Replay them for the board. */
  moves: number[];
  ending: Ending | null;
  /** Rounds played in this game, counting this one. */
  round: number;
  /** Rounds each of this round's players has won in this game, and draws. */
  series: { X: number; O: number; draws: number };
  /** The marks that asked for a rematch since the round ended. */
  rematch: Mark[];
  /** Each player's last emote since the round ended, so someone who opens the game later sees it. */
  emotes: Record<Mark, Emote | null>;
  /** People watching who aren't playing. */
  watching: number;
  updatedAt: string;
}

/** What the page sends the game. `ply` is how many moves the page saw, so a stale move is refused. */
export type ClientMessage =
  | { t: 'join' }
  | { t: 'move'; cell: number; ply: number }
  | { t: 'resign' }
  | { t: 'rematch' }
  | { t: 'cancel' }
  /** A reaction, once the round is over (shared/emotes.ts). */
  | { t: 'emote'; emote: Emote };

/** What the game sends the page: the whole game after every change, or why something was refused. */
export type ServerMessage = { t: 'state'; game: GameView } | { t: 'error'; message: string } | { t: 'gone' } | EmoteMessage<Mark>;

/** The page's message, or null if it isn't one. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  let m: unknown;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  const { t, cell, ply, emote } = m as Record<string, unknown>;
  if (t === 'join' || t === 'resign' || t === 'rematch' || t === 'cancel') return { t };
  if (t === 'emote' && isEmote(emote)) return { t, emote };
  if (t === 'move' && Number.isInteger(cell) && Number.isInteger(ply)) return { t, cell: cell as number, ply: ply as number };
  return null;
}

/** Game ids: 10 letters and digits that can't be mixed up (no 0/o, 1/l/i). */
export const ID_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export const ID_LENGTH = 10;
export const isGameId = (id: string) => id.length === ID_LENGTH && [...id].every((c) => ID_ALPHABET.includes(c));

/** Pick X, O, or random, when starting a game. */
export type SidePick = Mark | 'random';
export const isSidePick = (v: unknown): v is SidePick => v === 'X' || v === 'O' || v === 'random';

/** How many waiting or active games one person may have at once. */
export const MAX_OPEN_GAMES = 20;
/** The lobby stops showing a game nobody joined after this long (its link still works). */
export const WAITING_SHOWN_MS = 2 * 24 * 60 * 60 * 1000;
/** …and a game nobody has moved in after this long. */
export const ACTIVE_SHOWN_MS = 14 * 24 * 60 * 60 * 1000;

/** A game in the lobby. */
export interface LobbyGame {
  id: string;
  variant: Variant;
  status: Status;
  players: Record<Mark, Player | null>;
  /** Whose turn it is, while the game is on. */
  turn: Mark | null;
  you: Mark | null;
  moves: number;
  round: number;
  createdAt: string;
  updatedAt: string;
}

export interface Lobby {
  /** The person's own games, waiting or being played (empty when signed out). */
  mine: LobbyGame[];
  /** Games waiting for someone to join. */
  waiting: LobbyGame[];
  /** Other people's games being played, to watch, most recently moved first. */
  live: LobbyGame[];
}

/** Wins, losses and draws. */
export interface Tally {
  wins: number;
  losses: number;
  draws: number;
}
export const emptyTally = (): Tally => ({ wins: 0, losses: 0, draws: 0 });

/** A signed-in person's records. */
export interface Records {
  /** Against the computer, by board and level. */
  computer: Record<Variant, Record<Level, Tally>>;
  /** Online, by board. */
  online: Record<Variant, Tally>;
  /** Online against each person (their account id; the page looks names up), most played first. */
  opponents: (Tally & { id: string })[];
}

/** A finished game against the computer, as the page sends it to be recorded. */
export interface ComputerResult {
  /** A random id the page makes for the game, so sending it twice records it once. */
  id: string;
  variant: Variant;
  level: Level;
  /** The mark the person played. */
  mark: Mark;
  moves: number[];
  /** The person gave up before the end: a loss, whatever the board says. */
  forfeit?: boolean;
  /** Played with nobody signed in, and claimed by the person who signed in next. */
  claimed?: true;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The result the page sent, or null if it isn't one (whether the moves add up is checked separately). */
export function parseComputerResult(body: unknown): ComputerResult | null {
  if (!body || typeof body !== 'object') return null;
  const { id, variant, level, mark, moves, forfeit, claimed } = body as Record<string, unknown>;
  if (typeof id !== 'string' || !UUID.test(id)) return null;
  if (!isVariant(variant) || !isLevel(level) || (mark !== 'X' && mark !== 'O')) return null;
  if (!Array.isArray(moves) || moves.length > 81 || !moves.every((m) => Number.isInteger(m))) return null;
  if (forfeit !== undefined && typeof forfeit !== 'boolean') return null;
  if (claimed !== undefined && claimed !== true) return null;
  return { id, variant, level, mark, moves: moves as number[], ...(forfeit && { forfeit: true }), ...(claimed && { claimed: true }) };
}
