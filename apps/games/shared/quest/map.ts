/**
 * Webecke Quest's maps as data (docs/quest.md, "A map"): the spaces, where each leads,
 * where the Box can be. The rules (shared/quest/) and the board (src/games/quest/) both
 * read this. No React.
 */

/** What a space does when a piece lands on it (docs/quest.md, "Goat Mountain"). */
export type SpaceKind =
  | 'start' // where every piece begins, and slides back to after the summit; landing on it at the end of a walk pays START_MARBLES
  | 'marbles' // +3 marbles
  | 'thorns' // −3 marbles
  | 'powerup' // a random power-up, free
  | 'shop' // buy power-ups (passing stops you here to decide)
  | 'duel' // pick another piece to duel
  | 'surprise' // a Surprise card
  | 'fork' // pick a way: next[0] is the short way (straight on, on a grid), next[1] the long way (the turn)
  | 'summit' // where the Box waits on a line map (its Box space: landing on it pays, like a boxspot)
  | 'boxspot'; // where the Box can be on a loop or a grid (a beach, a room): landing on it pays BOX_SPACE_MARBLES, the Box there or not, and the Box is offered when it's here

export const SPACE_KINDS: readonly SpaceKind[] = ['start', 'marbles', 'thorns', 'powerup', 'shop', 'duel', 'surprise', 'fork', 'summit', 'boxspot'];

export interface Space {
  id: number;
  kind: SpaceKind;
  /** Where it's drawn, in the map's own units (0 to MAP_W across, 0 to MAP_H down). */
  x: number;
  y: number;
  /** Where a piece goes from here, one step on. Two for a fork; none for the summit. */
  next: number[];
}

export type MapShape = 'line' | 'loop' | 'grid';
export const MAP_IDS = ['mountain', 'isles', 'station'] as const;
export type MapId = (typeof MAP_IDS)[number];

/** Every map is drawn on a 16:9 field, the TV's shape. */
export const MAP_W = 1600;
export const MAP_H = 900;

export interface QuestMap {
  id: MapId;
  name: string;
  shape: MapShape;
  spaces: Space[];
  /** The start space's id. */
  start: number;
  /**
   * The spaces the Box can be on: on a line map, just the summit; where the Box moves, a few
   * `boxspot`s spread round the map (3 or 4), and every `boxspot` is one of them.
   */
  boxSpots: number[];
  /**
   * The Box moves (the loop and the grid): it starts on one of `boxSpots`, a goat that
   * reaches it with the marbles buys it and walks on, and it's delivered to another spot.
   * Left out (the line): the Box stays at the summit, and every goat that reaches it goes
   * back to the start.
   */
  boxMoves?: true;
  /**
   * On a map where the Box moves: once bought, it's delivered at most this many steps ahead
   * (the way the goats go) of a goat who could buy it next, so on a loop it lands where
   * someone can reach it this lap, not just behind everyone. Left out: anywhere far enough away.
   */
  boxAhead?: number;
}

/**
 * How many steps each space is from `from`, following `next` (or either way, `both`).
 * Spaces it can't reach are Infinity.
 */
export function stepsFrom(map: QuestMap, from: number, both = false): number[] {
  const out = map.spaces.map(() => Infinity);
  const back: number[][] = map.spaces.map(() => []);
  if (both) for (const s of map.spaces) for (const n of s.next) back[n]?.push(s.id);
  out[from] = 0;
  const todo = [from];
  for (let i = 0; i < todo.length; i++) {
    const at = todo[i]!;
    for (const n of [...map.spaces[at]!.next, ...(back[at] ?? [])]) {
      if (out[n] !== Infinity) continue;
      out[n] = out[at]! + 1;
      todo.push(n);
    }
  }
  return out;
}

/**
 * The shortest way from `from` to `to` following `next`, both ends included (the first way
 * at a fork when two are as short), or null if `to` can't be reached.
 */
export function wayBetween(map: QuestMap, from: number, to: number): number[] | null {
  const came = map.spaces.map(() => -1);
  came[from] = from;
  const todo = [from];
  for (let i = 0; i < todo.length; i++) {
    const at = todo[i]!;
    if (at === to) break;
    for (const n of map.spaces[at]!.next) {
      if (came[n] !== -1) continue;
      came[n] = at;
      todo.push(n);
    }
  }
  if (came[to] === -1 || came[to] === undefined) return null;
  const out = [to];
  while (out[0] !== from) out.unshift(came[out[0]!]!);
  return out;
}
