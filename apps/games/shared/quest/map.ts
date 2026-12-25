/**
 * Webecke Quest's maps as data (docs/quest.md, "A map"): the spaces, where each leads,
 * where the Box can be. The rules (shared/quest/) and the board (src/games/quest/) both
 * read this. No React.
 */

/** What a space does when a piece lands on it (docs/quest.md, "Goat Mountain"). */
export type SpaceKind =
  | 'start' // where every piece begins, and comes back to after the summit
  | 'marbles' // +3 marbles
  | 'thorns' // −3 marbles
  | 'powerup' // a random power-up, free
  | 'shop' // buy power-ups (passing stops you here to decide)
  | 'duel' // pick another piece to duel
  | 'surprise' // a Surprise card
  | 'fork' // pick a way: next[0] is the short, steep way, next[1] the long, easy one
  | 'summit'; // where the Box waits on a line map

export const SPACE_KINDS: readonly SpaceKind[] = ['start', 'marbles', 'thorns', 'powerup', 'shop', 'duel', 'surprise', 'fork', 'summit'];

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
export const MAP_IDS = ['mountain'] as const;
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
  /** The spaces the Box can be on: on a line map, just the summit. */
  boxSpots: number[];
}
