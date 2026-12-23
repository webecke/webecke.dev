/**
 * What a game brings to Webecke Party (docs/party.md): an **activity**, its rules as plain
 * functions on its saved data. The room (shared/party/room.ts) owns everything else:
 * people, the host, the TV, saving, the clock, and counting wins from each game's result.
 *
 * Players are room seats, known by their seat key. An activity never sees an account id,
 * so the same rules serve guests and people signed in alike. No React.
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
  now: number;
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
  /** Where the game runs. Only the server so far; the TV and players' pages come later. */
  runsOn: 'server';
  settings: { initial: S; parse(raw: unknown): S | null };
  start(input: { code: string; players: ActivitySeat[]; host: string; settings: S }, ctx: ActivityCtx): ActivityChange<D>;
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
}
