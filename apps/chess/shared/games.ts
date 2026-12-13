/** Types and limits used by both the page (src/) and the Worker (worker/). */

export type Color = 'w' | 'b';
export type Status = 'waiting' | 'active' | 'finished' | 'cancelled';

export interface Player {
  /** First name only: the app is public, so full names stay out of it. */
  name: string;
  picture: string | null;
}

export interface Game {
  id: string;
  status: Status;
  /** Which side the person asking plays, or null if they're watching. */
  you: Color | null;
  /** True if the person asking started this game (they can cancel it while it waits). */
  yours: boolean;
  white: Player | null;
  black: Player | null;
  /** The position now. */
  fen: string;
  /** Every move so far, in UCI ("e2e4"). */
  moves: string[];
  /** Moves played; send it back with a move. */
  ply: number;
  /** Whose turn it is. */
  turn: Color;
  result: '1-0' | '0-1' | '1/2-1/2' | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Lobby {
  /** Games waiting for a second player, newest first. */
  waiting: Game[];
  /** The signed-in person's own waiting and active games (empty when signed out). */
  mine: Game[];
  /** Other games being played now, to watch. */
  live: Game[];
}

/** A waiting game nobody joined within this long drops out of the lobby. */
export const WAITING_EXPIRES_MS = 24 * 60 * 60 * 1000;
/** Most games one person can have going (waiting or active) at once. */
export const MAX_OPEN_GAMES = 20;
/** Longest game, in moves by either side; past this it's recorded as a draw. */
export const MAX_PLY = 600;

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
