/**
 * What a table game is: the rules one game gives the shared table (shared/table/table.ts),
 * which does everything else. No React.
 *
 * A table is a game for 2 to 4 seats, played online by a join code (a Durable Object per
 * table, worker/table/), against the computer, or with friends on one phone. Each seat is a
 * person or a computer player. The table handles the lobby, seats, who's online, rematches,
 * records and the clock; the rules handle only the game itself:
 *
 * - `start` deals a new game for this many seats.
 * - `move` applies one seat's move, or refuses it. Moves can come in any order: a game where
 *   everyone picks at once takes each seat's pick as it comes and resolves when the last is in.
 * - `view` is the game as one seat may see it (null: a watcher), with nothing hidden leaking.
 * - `toAct` is who has to move now; `result` says how it ended, once it has.
 * - `deadline` and `timeout` run a game's own clock (a turn timer), if it has one.
 * - `bot` is a computer player's move.
 * - `notifyTurn`, if it's there, says when a seat that has to move hears about it on a
 *   phone that isn't on the table (worker/turns.ts has the words, the same for every game).
 *
 * Every function is pure: it returns new state and never changes what it's given, so the
 * same rules run in the Durable Object and in the page.
 */

/** The world a move happens in: the time and a random number from 0 up to 1. */
export interface Ctx {
  now: number;
  rand: () => number;
}

/** How hard a computer player tries. */
export type BotLevel = 'easy' | 'medium' | 'hard';
export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

export interface TableRules<S, M, V, O> {
  /** The game's id (shared/games.ts). */
  id: string;
  minSeats: number;
  maxSeats: number;
  /** Seats still empty when the host starts get a computer player at this level, so a game for four can start with fewer people. */
  fill?: BotLevel;
  /** The settings a new table starts with. */
  defaultOptions: O;
  /** Settings the page sent, checked, or null if they aren't valid. */
  parseOptions(raw: unknown): O | null;
  /** A move the page sent, checked for shape (not legality), or null. */
  parseMove(raw: unknown): M | null;
  start(seats: number, options: O, ctx: Ctx): S;
  move(state: S, seat: number, move: M, ctx: Ctx): S | { error: string };
  /** The game as a seat sees it; null is someone watching. */
  view(state: S, seat: number | null, now: number): V;
  /** The seats that have to move now. */
  toAct(state: S): number[];
  /** How it ended: each seat's place, 1 the best (seats may share one), or null while it's on. */
  result(state: S): number[] | null;
  /** When `timeout` should next run, or null for never. */
  deadline?(state: S): number | null;
  /** The clock ran out: the state after, or null if nothing changes. */
  timeout?(state: S, ctx: Ctx): S | null;
  /** A computer player's move. */
  bot(state: S, seat: number, level: BotLevel, rand: () => number): M;
  /** A seat gives up: the state after. Left out, the table ends a 2-seat game and hands a bigger one's seat to the computer. */
  resign?(state: S, seat: number, ctx: Ctx): S;
  /**
   * Whether this seat, which has to move now and didn't before, gets a "your turn"
   * notification (only people who turned them on and don't have the table open do).
   * `before` is null when the game just started. Left out: every time. A game where seats
   * get the move often, or for small things, keeps it to the moves that matter.
   */
  notifyTurn?(state: S, seat: number, before: S | null): boolean;
  /**
   * A game started by invite seats the invited people first, and the first of them moves
   * first (worker/invite.ts). A game whose settings say who goes first sets them for that
   * here. Left out: the settings as they are (the first seat already goes first).
   */
  inviteFirst?(options: O): O;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyRules = TableRules<any, any, any, any>;
