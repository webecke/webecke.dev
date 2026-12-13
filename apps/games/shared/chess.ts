/** Chess: types and limits used by both the page (src/games/chess/) and the Worker (worker/chess.ts). */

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
  /** The chess clock, or null for a game without one. */
  clock: Clock | null;
  result: '1-0' | '0-1' | '1/2-1/2' | null;
  reason: string | null;
  createdAt: string;
  updatedAt: string;
}

/** How long each player gets: minutes for the whole game, plus seconds added after each move. */
export interface TimeControl {
  minutes: number;
  increment: number;
}

export interface Clock extends TimeControl {
  /** Milliseconds each side has left, as of when the server answered. */
  white: number;
  black: number;
  /**
   * Whose clock is ticking, or null. No clock runs before white's first move; after
   * that, each move stops the mover's clock and starts the other one.
   */
  running: Color | null;
}

/** The choices on the start screen. Any minutes and increment within the limits below work. */
export const TIME_CONTROLS: (TimeControl & { label: string })[] = [
  { label: '3 min', minutes: 3, increment: 0 },
  { label: '3 min + 2 sec', minutes: 3, increment: 2 },
  { label: '5 min', minutes: 5, increment: 0 },
  { label: '10 min', minutes: 10, increment: 0 },
  { label: '15 min + 10 sec', minutes: 15, increment: 10 },
  { label: '30 min', minutes: 30, increment: 0 },
  { label: '60 min', minutes: 60, increment: 0 },
];
export const MAX_CLOCK_MINUTES = 180;
export const MAX_INCREMENT_SECONDS = 60;

/** "10 min", "15 min + 10 sec": how a game's time control reads. */
export function timeControlLabel(t: TimeControl | null): string {
  if (!t) return 'No clock';
  return t.increment ? `${t.minutes} min + ${t.increment} sec` : `${t.minutes} min`;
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
