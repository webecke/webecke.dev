/**
 * Rang Riot's arenas (no React). Each is a grid of tiles, written as its left half and
 * mirrored, so both sides are fair. One character per tile:
 *
 * - `#` wall: blocks everyone and everything; boomerangs bounce off it
 * - `.` floor, `~` ice (slippery), `_` a pit (fall in and you're out, unless you dash
 *   over it; throws fly over it)
 * - `x` a crate: blocks like a wall until a throw, a shot or a swipe breaks it
 * - `1` to `6` where each critter starts, `*` where power-ups turn up (both floor)
 * - letters are portals, a capital and its small letter a pair. In the left half, `A`
 *   and `B` pair with the mirrored tile on the right (`a`, `b`): they jump across the map.
 *   `C`/`c` and `E`/`e` are a pair on the left; the mirror makes them `D`/`d` and `F`/`f`
 *   on the right.
 */

export const TILE = 32;

export const ARENA_IDS = ['court', 'isles', 'maze', 'market', 'frost', 'works'] as const;
export type ArenaId = (typeof ARENA_IDS)[number];

export interface ArenaInfo {
  id: ArenaId;
  name: string;
  blurb: string;
  /** The left half, a string per row. */
  half: string[];
}

const MIRROR: Record<string, string> = { '1': '2', '3': '4', '5': '6', A: 'a', B: 'b', C: 'D', c: 'd', E: 'F', e: 'f' };

/** The whole map: each row, then the same row backwards with the mirror's letters. */
export function mirror(half: string[]): string[] {
  return half.map((row) => row + [...row].reverse().map((c) => MIRROR[c] ?? c).join(''));
}

export const ARENAS: Record<ArenaId, ArenaInfo> = {
  court: {
    id: 'court',
    name: 'Sun Court',
    blurb: 'A sunny yard with a pond in the middle and one portal across.',
    half: [
      '#############',
      '#1.....*.....',
      '#............',
      '#..##........',
      '#..##....____',
      '#........____',
      '#A.......____',
      '#.....3......',
      '#............',
      '#..x.........',
      '#..x.....x...',
      '#..##....x...',
      '#..##........',
      '#5.....*.....',
      '#............',
      '#############',
    ],
  },
  isles: {
    id: 'isles',
    name: 'Twin Isles',
    blurb: 'Two islands, one bridge of ice between them, and portals across the gap.',
    half: [
      '#################',
      '#1.....*......___',
      '#.............___',
      '#..xx.........___',
      '#..xx....A....___',
      '#.............___',
      '#....~~~~.....___',
      '#....~~~~........',
      '#3...~~~~.......*',
      '#....~~~~........',
      '#.............___',
      '#..##.........___',
      '#..##....B....___',
      '#.............___',
      '#.......*.....___',
      '#.............___',
      '#..xx.........___',
      '#5............___',
      '#.............___',
      '#################',
    ],
  },
  maze: {
    id: 'maze',
    name: 'Hedge Maze',
    blurb: 'Tight hedges to bounce throws around corners, with two portals across.',
    half: [
      '##################',
      '#1.......#........',
      '#.######.#.######.',
      '#.#....#...#......',
      '#.#.*..#.x.#.####.',
      '#.#....#...#.#....',
      '#.###.##.#.#.#.##.',
      '#........#...#....',
      '####.#####.###.#..',
      '#A...#.......*.#..',
      '#.####.#####.###..',
      '#3.....#..........',
      '#......#...x......',
      '####.#.#####.####.',
      '#....#.....#......',
      '#.##.###.#.#.##.#.',
      '#.#......#...#..#.',
      '#.#.####.###.#.##.',
      '#.#.#B.......#....',
      '#...#.####.#.#.##.',
      '#.*.#....#.#......',
      '#5..#.xx.#.#..*...',
      '#.........#.......',
      '##################',
    ],
  },
  market: {
    id: 'market',
    name: 'Lantern Market',
    blurb: 'A huge night market: stalls of crates to smash, wells, and three portals.',
    half: [
      '####################',
      '#1.................*',
      '#...................',
      '#..xxx....##....xx..',
      '#..x.x....##........',
      '#..xxx..........A...',
      '#.........__........',
      '#.........__....##..',
      '#...##..............',
      '#...##....xxx.......',
      '#C........x.........',
      '#.........x.....*...',
      '#3......~~~~~~......',
      '#.......~~~~~~......',
      '#.........x.........',
      '#.........x.....##..',
      '#...##....xxx...##..',
      '#...##.........c....',
      '#.........__....B...',
      '#.........__........',
      '#..xxx..........xx..',
      '#..x.x....##........',
      '#..xxx....##........',
      '#5..................',
      '#.......*...........',
      '####################',
    ],
  },
  frost: {
    id: 'frost',
    name: 'Frostbite Bowl',
    blurb: 'A frozen lake with holes in the ice. Hard to stop, easy to slide in.',
    half: [
      '################',
      '#1.....*........',
      '#...............',
      '#..A..~~~~~~~~~~',
      '#....~~~~~~~~~~~',
      '#...~~~__~~~~~~~',
      '#...~~~__~~~~~~~',
      '#..~~~~~~~~~~x~~',
      '#..~~~~~~~~~~~~~',
      '#3.~~~~~~~__~~~*',
      '#..~~~~~~~__~~~~',
      '#..~~~~~~~~~~~~~',
      '#..~~~~~~~~~~~~~',
      '#..~~x~~~~~~~~~~',
      '#...~~~~~~~__~~~',
      '#...~~~~~~~__~~~',
      '#....~~~~~~~~~~~',
      '#..B..~~~~~~~~~~',
      '#...............',
      '#5.....*........',
      '#...............',
      '################',
    ],
  },
  works: {
    id: 'works',
    name: 'Portal Works',
    blurb: 'Two islands over a pit that only portals reach, and portals across the top.',
    half: [
      '##################',
      '#1.......*........',
      '#.................',
      '#..##.............',
      '#..#A.............',
      '#.......__________',
      '#.......__________',
      '#.......__.......#',
      '#3......__.*.....#',
      '#.......__...c...#',
      '#.C.....__.......#',
      '#.......__..x....#',
      '#.......__.......#',
      '#.......__________',
      '#.......__________',
      '#..#B.............',
      '#..##.............',
      '#.................',
      '#5.......*........',
      '#.................',
      '#.................',
      '##################',
    ],
  },
};

export interface Grid {
  w: number;
  h: number;
  /** Row by row, one character per tile (see the top of this file). */
  tiles: string[];
}

export function gridOf(id: ArenaId): Grid {
  const rows = mirror(ARENAS[id].half);
  return { w: rows[0]!.length, h: rows.length, tiles: rows.flatMap((r) => [...r]) };
}

export const isPortal = (c: string) => /^[A-Fa-f]$/.test(c);
export const isWall = (c: string | undefined) => c === undefined || c === '#' || c === 'x';
export const isPit = (c: string | undefined) => c === '_';
export const isIce = (c: string | undefined) => c === '~';
/** A tile a critter can stand on. */
export const isFloor = (c: string | undefined) => c !== undefined && !isWall(c) && !isPit(c);

/** Each portal tile and the tile it leads to, by tile index. */
export function portalsOf(g: Grid): Map<number, number> {
  const at = new Map<string, number>();
  g.tiles.forEach((c, i) => isPortal(c) && at.set(c, i));
  const out = new Map<number, number>();
  for (const [c, i] of at) {
    const pair = c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase();
    const j = at.get(pair);
    if (j !== undefined) out.set(i, j);
  }
  return out;
}

/** How far a tile is from the edge of the map, in tiles: the order the floor falls in sudden death. */
export const ringOf = (g: Grid, i: number) => {
  const x = i % g.w;
  const y = Math.floor(i / g.w);
  return Math.min(x, y, g.w - 1 - x, g.h - 1 - y);
};
