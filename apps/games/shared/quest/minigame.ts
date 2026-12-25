/**
 * A Webecke Quest minigame (docs/quest.md, "A minigame"): a short game that ends in
 * places. Quest starts one between turns (everyone plays) or on a Duel space (two play),
 * passes its players' messages to it, and pays marbles by its places. A minigame never
 * hears about the board, marbles or Boxes.
 *
 * It's shaped like a party activity (shared/party/activity.ts), cut down: players are
 * seat keys, and it reports `Result.places`. No React.
 */
import type { ActivityChange, ActivityCtx, ActivitySeat, Looking, Result, RunsOn } from '../party/activity';

export interface Minigame<D = any, M = any> {
  id: MinigameId;
  name: string;
  /** One line for the intro card. */
  how: string;
  /** How you play it on your phone, in a few words. */
  controls: string;
  players: { min: number; max: number };
  /** It can be a round's minigame, with everyone playing. */
  round: boolean;
  /** It can settle a duel: exactly two players. */
  duel: boolean;
  runsOn: RunsOn;
  start(players: ActivitySeat[], ctx: ActivityCtx): D;
  parse(raw: unknown): M | null;
  apply(d: D, seat: string, msg: M, ctx: ActivityCtx): ActivityChange<D>;
  /** Someone left the room mid-minigame. */
  leave(d: D, seat: string, ctx: ActivityCtx): D;
  deadline(d: D): number | null;
  timeout(d: D, ctx: ActivityCtx): D | null;
  view(d: D, looking: Looking): unknown;
  /** Its places once it's over, or null while it's going. */
  result(d: D): Result | null;
}

export const MINIGAME_IDS = ['dial', 'quickdraw'] as const;
export type MinigameId = (typeof MINIGAME_IDS)[number];

/** Competition ranking: equal scores share a place, and the next place skips past them. */
export function rankBy<T>(items: T[], better: (a: T, b: T) => number): T[][] {
  const sorted = [...items].sort(better);
  const out: T[][] = [];
  for (const it of sorted) {
    const last = out.at(-1);
    if (last && better(last[0]!, it) === 0) last.push(it);
    else out.push([it]);
  }
  return out;
}
