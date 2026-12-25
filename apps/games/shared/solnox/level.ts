/**
 * Sol & Nox's levels as data (no React): a grid of tiles drawn as text, plus the things
 * that move or are wired together (levers, plates, gates, lifts…), and what the rules
 * need to read them.
 *
 * Coordinates are in tiles. x runs right and y runs down, so a tile at column c, row r
 * covers x from c to c+1 and y from r to r+1. A body's (x, y) is its top-left corner.
 *
 * The grid's characters:
 *
 *   .  air                      #  ground (solid)
 *   =  a ledge: solid from above only, so you can jump up through it
 *   L  a light bridge: Sol stands on it (and jumps up through it, like a ledge); Nox falls through
 *   N  a shadow bridge: the same for Nox; Sol falls through
 *   s  a sun pool: Sol wades through it, it burns Nox
 *   n  a shadow pool: Nox wades through it, it swallows Sol
 *   x  brambles: deadly to both
 *   j  a spring: lands you high in the air
 *   *  a sun gem (Sol's)        +  a moon gem (Nox's)
 *   F  a checkpoint flag
 *   A  Sol's door               B  Nox's door (the bottom tile of each; doors are 2 tall)
 *   1  where Sol starts         2  where Nox starts
 */

/** Sol is Day (0), Nox is Night (1). */
export type Role = 0 | 1;
export const SOL: Role = 0;
export const NOX: Role = 1;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A lever, toggled by standing at it and pressing down (S or ↓). */
export interface LeverDef {
  kind: 'lever';
  id: string;
  x: number;
  y: number;
}

/** A pressure plate on the floor, pressed while anyone stands on it. `w` tiles wide (1 if left out). */
export interface PlateDef {
  kind: 'plate';
  id: string;
  x: number;
  y: number;
  w?: number;
}

/**
 * A gate: a solid block that pulls up into its top edge while its switches have it on: any
 * of its plates pressed, or its levers flipped an odd number of times (see `wantsOn`).
 */
export interface GateDef {
  kind: 'gate';
  x: number;
  y: number;
  w: number;
  h: number;
  by: string[];
}

/** A lift: a platform that moves by `to` while its switches have it on (like a gate), and back when they don't. */
export interface LiftDef {
  kind: 'lift';
  x: number;
  y: number;
  w: number;
  to: [number, number];
  by: string[];
}

/** A platform that drifts back and forth by `to` forever, once each `period` seconds. */
export interface MoverDef {
  kind: 'mover';
  x: number;
  y: number;
  w: number;
  to: [number, number];
  period: number;
}

/** A thorn beetle walking back and forth by `to` tiles along the floor, once each `period` seconds. Deadly to both. */
export interface CrawlerDef {
  kind: 'crawler';
  x: number;
  y: number;
  to: number;
  period: number;
}

export type ThingDef = LeverDef | PlateDef | GateDef | LiftDef | MoverDef | CrawlerDef;

export interface LevelDef {
  name: string;
  /** One line about what's new here. */
  blurb: string;
  /** The way through goes up, not right, so flags count from the bottom (one to a floor). */
  climb?: boolean;
  rows: string[];
  things: ThingDef[];
}

export const TILE_CHARS = '.#=LNsnxj*+FAB12';

/** A gem: where it is and whose it is. */
export interface Gem {
  x: number;
  y: number;
  role: Role;
}

/** A level read and ready to play. */
export interface Level {
  name: string;
  blurb: string;
  w: number;
  h: number;
  /** The grid, row by row, with gems, flags, doors and starts taken out (they're below). */
  tiles: string[];
  gems: Gem[];
  /** Checkpoint flags in the order they're reached, left to right (or bottom to top, `climb`): the tile each stands on. */
  flags: { x: number; y: number }[];
  /** Each door's bottom tile, by role. */
  doors: [{ x: number; y: number }, { x: number; y: number }];
  /** Where each role starts (the tile its feet stand in). */
  starts: [{ x: number; y: number }, { x: number; y: number }];
  levers: LeverDef[];
  plates: PlateDef[];
  /** Gates and lifts, which move when switched: a device's index is its place here. */
  devices: (GateDef | LiftDef)[];
  movers: MoverDef[];
  crawlers: CrawlerDef[];
}

/** Reads a level, or throws saying what's wrong with it. */
export function readLevel(def: LevelDef): Level {
  const h = def.rows.length;
  const w = def.rows[0]?.length ?? 0;
  if (!h || !w) throw new Error(`${def.name}: no rows`);
  const gems: Gem[] = [];
  const flags: { x: number; y: number }[] = [];
  const doors: ({ x: number; y: number } | null)[] = [null, null];
  const starts: ({ x: number; y: number } | null)[] = [null, null];
  const tiles = def.rows.map((row, y) => {
    if (row.length !== w) throw new Error(`${def.name}: row ${y} is ${row.length} wide, not ${w}`);
    return [...row]
      .map((c, x) => {
        if (!TILE_CHARS.includes(c)) throw new Error(`${def.name}: "${c}" at ${x},${y}`);
        if (c === '*' || c === '+') gems.push({ x, y, role: c === '*' ? SOL : NOX });
        else if (c === 'F') flags.push({ x, y });
        else if (c === 'A' || c === 'B') doors[c === 'A' ? 0 : 1] = { x, y };
        else if (c === '1' || c === '2') starts[c === '1' ? 0 : 1] = { x, y };
        else return c;
        return '.';
      })
      .join('');
  });
  if (!doors[0] || !doors[1]) throw new Error(`${def.name}: needs both doors`);
  if (!starts[0] || !starts[1]) throw new Error(`${def.name}: needs both starts`);
  flags.sort((a, b) => (def.climb ? b.y - a.y || a.x - b.x : a.x - b.x || a.y - b.y));
  const ids = new Set<string>();
  for (const t of def.things) {
    if (t.kind === 'lever' || t.kind === 'plate') {
      if (ids.has(t.id)) throw new Error(`${def.name}: two switches called ${t.id}`);
      ids.add(t.id);
    }
  }
  for (const t of def.things) {
    if ((t.kind === 'gate' || t.kind === 'lift') && (t.by.length === 0 || t.by.some((id) => !ids.has(id))))
      throw new Error(`${def.name}: a ${t.kind} at ${t.x},${t.y} is wired to a switch that isn't there`);
  }
  return {
    name: def.name,
    blurb: def.blurb,
    w,
    h,
    tiles,
    gems,
    flags,
    doors: doors as Level['doors'],
    starts: starts as Level['starts'],
    levers: def.things.filter((t): t is LeverDef => t.kind === 'lever'),
    plates: def.things.filter((t): t is PlateDef => t.kind === 'plate'),
    devices: def.things.filter((t): t is GateDef | LiftDef => t.kind === 'gate' || t.kind === 'lift'),
    movers: def.things.filter((t): t is MoverDef => t.kind === 'mover'),
    crawlers: def.things.filter((t): t is CrawlerDef => t.kind === 'crawler'),
  };
}

/** The tile at a column and row; outside the level's sides and top is ground, below it is air. */
export function tileAt(level: Level, x: number, y: number): string {
  if (y >= level.h) return '.';
  if (x < 0 || x >= level.w || y < 0) return '#';
  return level.tiles[y]![x]!;
}

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
