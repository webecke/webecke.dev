/**
 * A Webecke Quest minigame (docs/quest.md, "A minigame"): a short game that ends in
 * places. Quest starts one between turns (everyone plays) or on a Duel space (two play),
 * passes its players' messages to it, and pays marbles by its places. A minigame never
 * hears about the board, marbles or Boxes.
 *
 * It's shaped like a party activity (shared/party/activity.ts), cut down: players are
 * seat keys, and it reports `Result.places`. No React.
 *
 * The layers (tests/quest-structure.test.ts checks them): this spec and the kits
 * (`kits/`) know no game; a minigame (`minigames/<id>.ts`) is Quest's own or a game's
 * rules fitted to a kit; `minigames/index.ts` lists them all, and only Quest's rules
 * read that list. No file outside Quest imports Quest.
 */
import type { ActivityChange, ActivityCtx, ActivitySeat, Looking, Result, RunsOn } from '../party/activity';

/** How a minigame with two sides splits the room: `few` is one or two teams against everyone else, `half` is half against half. */
export type SidesShape = 'few' | 'half';

/** Who's on each side, by seat. In a `few` minigame, `a` is the few and `b` the crowd. */
export interface Sides {
  shape: SidesShape;
  a: string[];
  b: string[];
}

/** One side of a minigame: what to call one of them and all of them, and what they do. */
export interface SideRole {
  one: string;
  many: string;
  /** One line for their phones' intro card. */
  how: string;
}

export interface Minigame<D = any, M = any> {
  /** Its key in the list (`minigames/index.ts`), which checks they match. */
  id: string;
  name: string;
  /** One line for the intro card. */
  how: string;
  /** How you play it on your phone, in a few words. */
  controls: string;
  /**
   * A few short, plain lines more: how it ranks you, and how to do well. The phone's ?
   * shows them with `how` and `controls`, and the TV's intro cycles through them all. Every
   * listed minigame has them (tests/quest-howto.test.ts checks).
   */
  tips?: string[];
  players: { min: number; max: number };
  /** It can be a round's minigame, with everyone playing. */
  round: boolean;
  /** It can settle a duel: exactly two players. */
  duel: boolean;
  /**
   * It's played by two sides (shared/quest/sides.ts), and only ever that way: `round` and
   * `duel` are false. `start` gets who's on each, and `result` puts the winning side first,
   * the other second.
   */
  sides?: { shape: SidesShape; a: SideRole; b: SideRole };
  /**
   * The same minigame played half against half (red, `a`, against blue, `b`), for one played one
   * on one (kits/pairs.ts): a minigame of its own with `sides`, under the same id, name and
   * screens, so a duel, a round between two pieces and The Library's play stay just as they are. Its views carry `pairs`,
   * which is how the screens tell. Quest's rules pick between them (`gameFor` in rules.ts).
   */
  halves?: Minigame<any, any>;
  runsOn: RunsOn;
  start(players: ActivitySeat[], ctx: ActivityCtx, sides?: Sides): D;
  parse(raw: unknown): M | null;
  apply(d: D, seat: string, msg: M, ctx: ActivityCtx): ActivityChange<D>;
  /** Someone left the room mid-minigame. */
  leave(d: D, seat: string, ctx: ActivityCtx): D;
  /** For one that runs on the TV: a message from the page running it (check it), like an activity's. */
  runner?(d: D, raw: unknown, ctx: ActivityCtx): ActivityChange<D>;
  deadline(d: D): number | null;
  timeout(d: D, ctx: ActivityCtx): D | null;
  view(d: D, looking: Looking): unknown;
  /**
   * Its places once it's over, or null while it's going. A minigame with sides can give some
   * players marbles of their own besides their side's (`bonus`, by seat): a piece gets its
   * players' together, doubled in a double round.
   */
  result(d: D): (Result & { side?: 'a' | 'b'; bonus?: Record<string, number> }) | null;
}

/** A sided minigame's places: the winning side together, then the other. Anyone who left is in neither, so `side` says which won even once it's empty. */
export function sidePlaces(sides: Pick<Sides, 'a' | 'b'>, winner: 'a' | 'b'): Result & { side: 'a' | 'b' } {
  const [won, lost] = winner === 'a' ? [sides.a, sides.b] : [sides.b, sides.a];
  return { winners: won, places: [won, lost].filter((side) => side.length), side: winner };
}

/** What a minigame played half against half says for itself, instead of the free-for-all's words. */
export interface HalvesWords {
  how: string;
  tips: string[];
}

/** A minigame's halves: the same rules, told its sides at the start (its data has them after that). It goes on while each side has someone. */
export function asHalves<D, M>(game: Minigame<D, M>, words: HalvesWords): Minigame<D, M> {
  const side = (name: string): SideRole => ({ one: name, many: name, how: 'Beat the one you’re paired with.' });
  return { ...game, ...words, players: { min: 2, max: game.players.max }, round: false, duel: false, sides: { shape: 'half', a: side('Red side'), b: side('Blue side') } };
}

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
