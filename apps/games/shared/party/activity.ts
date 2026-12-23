/**
 * What a game brings to Webecke Party (docs/party.md): an **activity**, its rules as plain
 * functions on its saved data. The room (shared/party/room.ts) owns everything else:
 * people, the host, the TV, saving, the clock, and counting wins from each game's result.
 *
 * Players are room seats, known by their seat key. An activity never sees an account id,
 * so the same rules serve guests and people signed in alike. No React.
 *
 * Where it runs (`runsOn`):
 * - `'server'`: its rules decide everything; pages only ask (Tuned In, Mafia).
 * - `'tv'`: the **lead TV** runs it (Goat Royale, Rang Riot). The room picks the first TV
 *   open when it starts, and another if that one goes.
 * - `'page'`: one player's page runs it (Bannerfall): the host's, if they're playing, or
 *   another player's. It moves on to another player's page if that one goes.
 * The page running a game is its **runner**. Its messages go to `runner()`, and its
 * results are taken on its word.
 *
 * Optional parts, each for games that need it:
 * - `stream`: many small messages a second (a stick, a position), passed on and never
 *   saved through the room, which the rules may also hear (`hear`).
 * - `clock`: a clock in the Durable Object, a few times a second while the game is on and
 *   anyone is here (Undertow).
 * - `records`: rows written for each signed-in player when the game ends (Mafia).
 */
import type { GameId } from '../games';

/** Someone playing, as an activity knows them. */
export interface ActivitySeat {
  key: string;
  name: string;
  picture: string | null;
}

export interface ActivityCtx {
  now: Date;
  /** A number from 0 up to (not including) 1. */
  rand: () => number;
}

/** How a game ended: who won (seat keys). Nobody for a game nobody won. */
export interface Result {
  winners: string[];
}

export type ActivityChange<D> = { data: D } | { error: string };

/** Who sent a message: a seat, and whether it's the room's host right now. */
export interface From {
  seat: string;
  host: boolean;
}

/** Who's looking: a seat (null for a TV or someone watching), the room's host, and who's online. */
export interface Looking {
  seat: string | null;
  host: { key: string; name: string };
  online: Set<string>;
  tv: boolean;
  /** This page runs the game (a game that runs on the TV or a page). */
  runner: boolean;
  now: number;
}

/**
 * Who a stream message goes to. `runner`: the page running the game. `tvs`: every TV.
 * `players`: the pages of everyone playing. `watchers`: pages here that aren't playing (TVs
 * aside). `everyone`: every page. `{ seat }`: that seat's pages. A message passed on never
 * goes back to the page that sent it.
 */
export type StreamTo = 'runner' | 'tvs' | 'players' | 'watchers' | 'everyone' | { seat: string };

/** A stream message to send: pages get `{ t: 's', from: null, m }`. */
export interface Outgoing {
  to: StreamTo;
  m: unknown;
}

/**
 * What the rules make of a stream message or a tick of the clock. `data`: the game changed.
 * It's saved and sent to every page as usual, unless `quiet`, when it's only kept in memory
 * (where people are, ten times a second) and saved with the next change that isn't.
 * `send`: stream messages to pages.
 */
export interface Heard<D> {
  data?: D;
  quiet?: boolean;
  send?: Outgoing[];
}

export interface Stream<D> {
  /**
   * A player's stream message (already JSON), or null to drop it. `to`: who gets it as it
   * is, as `{ t: 's', from: <their seat>, m }`; null for nobody (only the rules hear it).
   */
  player?: { parse(raw: unknown): unknown | null; to: StreamTo | null };
  /** The runner's stream message (a snapshot of the battle), the same way, as `{ t: 's', from: null, m }`. */
  runner?: { parse(raw: unknown): unknown | null; to: StreamTo | null };
  /** The rules hear a player's stream message (after it's passed on): to check it, change the game, or answer. */
  hear?(d: D, seat: string, m: unknown, ctx: ActivityCtx): Heard<D> | null;
}

/**
 * A row to write when the game ends, for one player. The room writes it only for a seat
 * signed in, binding their account id first and then `values`: so `sql`'s first `?` is the
 * account id. Write `insert or ignore`, keyed so writing it twice keeps one.
 */
export interface RecordRow {
  seat: string;
  sql: string;
  values: (string | number | null)[];
}

export interface Activity<D = unknown, S = unknown, M = unknown> {
  /** Its game's id, so plays count for that game. */
  id: GameId;
  name: string;
  players: { min: number; max: number };
  /** It can only start with a TV in the room. */
  needsTv: boolean;
  /** A new seat joins a game in progress (or watches until the next one). */
  joinMidway: boolean;
  /** Where the game runs (see the top of this file). */
  runsOn: 'server' | 'tv' | 'page';
  settings: { initial: S; parse(raw: unknown): S | null };
  /** `game` counts the room's games from 1, so `${code}:${game}` names this one. */
  start(input: { code: string; game: number; players: ActivitySeat[]; host: string; settings: S }, ctx: ActivityCtx): ActivityChange<D>;
  /** A message from a page (already JSON), or null when it makes no sense. */
  parse(raw: unknown): M | null;
  apply(d: D, from: From, msg: M, ctx: ActivityCtx): ActivityChange<D>;
  join(d: D, seat: ActivitySeat, ctx: ActivityCtx): ActivityChange<D>;
  leave(d: D, seat: string, ctx: ActivityCtx): ActivityChange<D>;
  /** When its clock next runs out (ms since 1970), or null. */
  deadline(d: D): number | null;
  timeout(d: D, ctx: ActivityCtx): ActivityChange<D> | null;
  /** What this page may see. */
  view(d: D, looking: Looking): unknown;
  /** How it ended, or null while it's going. */
  result(d: D): Result | null;
  /** A game that runs on the TV or a page: a message from its runner (already JSON; check it), such as what phones show, or the end. */
  runner?(d: D, raw: unknown, ctx: ActivityCtx): ActivityChange<D>;
  stream?: Stream<D>;
  /** A clock in the Durable Object every `ms` (at least 50) while the game is on, `running` says so, and anyone is here. */
  clock?: { ms: number; running?(d: D): boolean; tick(d: D, ctx: ActivityCtx): Heard<D> | null };
  /** Rows to write once it's over (see RecordRow). `game` names it, as in `start`. */
  records?(d: D, game: { code: string; game: number; at: string }): RecordRow[];
}
