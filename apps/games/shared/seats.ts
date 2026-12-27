/**
 * Seats: who is in each online game, and whose move it is, kept the same way for every
 * game so the front page's "Your games" can list them all (worker/seats.ts). No React.
 *
 * Every online game where people take turns writes its seats each time it saves (the
 * shared table does it for every table game; Tack and Pen Pals do their own), with the same rule: a
 * write only lands if it's newer, so a late retry never sets a game back. Only ids are
 * kept, never names: the page looks people up when it shows them.
 */
import { TABLE_GAME_IDS } from './table/games';
import type { GameId } from './games';

/** Where a game is: waiting for players, being played, or done with. */
export const SEAT_PHASES = ['waiting', 'playing', 'over', 'cancelled'] as const;
export type SeatPhase = (typeof SEAT_PHASES)[number];

/**
 * The games that keep seats, every online game where people take turns, and where one of
 * your games is, by its id: a table at `/<game>/<CODE>`, a Tack game at `/tack/g/<id>`, a Pen Pals book at `/penpals/<id>`. A
 * test checks each one writes its seats.
 */
export const SEAT_PATHS: Partial<Record<GameId, (ref: string) => string>> = {
  ...Object.fromEntries(TABLE_GAME_IDS.map((g) => [g, (code: string) => `/${g}/${code}`])),
  tack: (id) => `/tack/g/${id}`,
  penpals: (id) => `/penpals/${id}`,
};

export const SEAT_GAMES = Object.keys(SEAT_PATHS) as GameId[];

/**
 * Each seat game's name, as its notifications say it ("Steve played, it's your turn in
 * Chess"; worker/turns.ts). The Worker can't read the page's list (src/games/index.ts),
 * so it's here too, and a test checks the two match.
 */
export const SEAT_NAMES: Partial<Record<GameId, string>> = {
  chess: 'Chess',
  runes: 'Rune Duel',
  orbit: 'Orbit Artillery',
  tidepool: 'Tidepool',
  skyfleet: 'Skyfleet',
  heist: 'Heist Night',
  crowns: 'Four Crowns',
  mahjong: 'Mahjong',
  connect4: 'Connect 4',
  filler: 'Filler',
  dots: 'Dots and Boxes',
  tack: 'Tack',
  penpals: 'Pen Pals',
};

/** Where one of your online games is, or the game's own page if it keeps no seats. */
export const seatPath = (game: GameId, ref: string): string => SEAT_PATHS[game]?.(ref) ?? `/${game}`;

/** Open games are listed for this long after their last change. */
export const SEAT_DAYS = 30;

/** How many people you played with last `GET /api/seats/people` gives, newest first. */
export const RECENT_PEOPLE = 6;

/** One of your open online games, as `GET /api/seats` gives it: your move first, then newest. */
export interface YourSeat {
  game: GameId;
  /** The game's own id for it: a table's join code, a Tack game's id. */
  ref: string;
  phase: 'waiting' | 'playing';
  yourMove: boolean;
  /** Everyone in it, computer players included. */
  players: number;
  /** The other people in it, by id. */
  others: string[];
  updatedAt: string;
}
