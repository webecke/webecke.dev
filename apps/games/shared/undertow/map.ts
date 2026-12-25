/**
 * How an Undertow map works: rooms on the sea floor joined by corridors, laid out on a
 * grid of tiles. Distances are in tiles. The maps themselves are in maps.ts. No React: the
 * page draws a map, the rules check moves and sight against it, and the computer divers
 * find their way around it.
 *
 * Every tile is one of:
 * - sea: outside the rooms. Blocks moving and seeing (the hull is drawn where it meets a floor).
 * - floor: walk here.
 * - low: furniture you can't walk through but can see over (the moon pool, benches, beds).
 * - tall: furniture that blocks both (the reactor core, tanks, crates).
 */

export const SEA = 0;
export const FLOOR = 1;
export const LOW = 2;
export const TALL = 3;

/** A diver is a circle this wide (radius), for bumping into walls. */
export const RADIUS = 0.3;
/** Walking speed, in tiles a second. Ghosts drift a little faster. */
export const SPEED = 4.2;
export const GHOST_SPEED = 5.2;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomDef extends Rect {
  id: string;
  name: string;
  /** The floor's tint on the page. */
  tint: string;
  /** More floor joined onto it, for a room that isn't a plain box (round, L-shaped, a ship's bow). */
  more?: Rect[];
}

/** Every box of floor a room is made of. */
export const roomParts = (r: RoomDef): Rect[] => [r, ...(r.more ?? [])];

export type FurnitureKind =
  | 'pool'
  | 'core'
  | 'bench'
  | 'table'
  | 'bed'
  | 'tank'
  | 'planter'
  | 'scope'
  | 'dish'
  | 'bell'
  | 'boiler'
  | 'crate'
  | 'wheel'
  | 'piano'
  | 'chandelier'
  | 'sub'
  | 'drill'
  | 'vent';

export interface Furniture extends Rect {
  kind: FurnitureKind;
  tall: boolean;
}

/** The mini-games: each station plays one. */
export type Minigame = 'sonar' | 'pressure' | 'cables' | 'barnacles' | 'breakers' | 'keypad' | 'valve';

export interface Spot {
  id: string;
  x: number;
  y: number;
  /** The id of the room it's in. */
  room: string;
  /** What the job says, e.g. "Calibrate the sonar". */
  name: string;
  game: Minigame;
}

/** Where sabotage is fixed, on every map: the fuse box for the lights, two valves for a cracked hull. */
export type FixId = 'fuse' | 'valve-west' | 'valve-east';
export type Fix = Spot & { id: FixId };

export interface Pipe {
  id: string;
  x: number;
  y: number;
  room: string;
  /** The pipes this one leads to. */
  links: string[];
}

/** A map's colors, apart from its rooms' own tints. */
export interface Look {
  /** The sea around it, top and bottom. */
  sea: [string, string];
  /** The specks in the sea, as "r, g, b". */
  specks: string;
  /** The tops of its walls (light, dark) and their faces (light, dark). */
  wall: [string, string];
  face: [string, string];
  /** The corridors' floor. */
  hall: string;
}

/** Everything that makes one map. */
export interface MapDef<Id extends string = string> {
  id: Id;
  name: string;
  /** A line about it, for picking one. */
  about: string;
  w: number;
  h: number;
  look: Look;
  /** Outlines of what the rooms are inside (a ship's hull, in pieces), each as x, y pairs. Only for show. */
  shells?: [number, number][][];
  rooms: RoomDef[];
  /** The corridors and doorways, two tiles wide. */
  halls: Rect[];
  furniture: Furniture[];
  /** The jobs. Each diver gets a few of them. */
  stations: Spot[];
  fixes: Fix[];
  /** The pipes the Mimics slip through, in loops. */
  pipes: Pipe[];
  /** The emergency bell, on its stand. */
  bell: { x: number; y: number };
  /** Where everyone gathers, in a ring `rx` by `ry`, at the start and after a meeting. */
  gather: { x: number; y: number; rx: number; ry: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** How far the light reaches into a wall it hits, so the face of the wall shows. */
const WALL_LIT = 0.45;
/** And no further than this along a wall it only grazes. */
const WALL_ALONG = 1.0;

/** A map to play on: its parts, and moving, seeing and finding a way around it. */
export class GameMap<Id extends string = string> {
  readonly id: Id;
  readonly name: string;
  readonly about: string;
  readonly w: number;
  readonly h: number;
  readonly look: Look;
  readonly shells: [number, number][][];
  readonly rooms: RoomDef[];
  readonly halls: Rect[];
  readonly furniture: Furniture[];
  readonly stations: Spot[];
  readonly fixes: Fix[];
  readonly pipes: Pipe[];
  readonly bell: { x: number; y: number };
  readonly gather: MapDef['gather'];
  /** The tiles, row by row. */
  readonly grid: Uint8Array;

  constructor(def: MapDef<Id>) {
    this.id = def.id;
    this.name = def.name;
    this.about = def.about;
    this.w = def.w;
    this.h = def.h;
    this.look = def.look;
    this.shells = def.shells ?? [];
    this.rooms = def.rooms;
    this.halls = def.halls;
    this.furniture = def.furniture;
    this.stations = def.stations;
    this.fixes = def.fixes;
    this.pipes = def.pipes;
    this.bell = def.bell;
    this.gather = def.gather;
    this.grid = new Uint8Array(def.w * def.h);
    const fill = (r: Rect, v: number) => {
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) this.grid[y * def.w + x] = v;
    };
    for (const r of def.rooms) for (const part of roomParts(r)) fill(part, FLOOR);
    for (const r of def.halls) fill(r, FLOOR);
    for (const f of def.furniture) fill(f, f.tall ? TALL : LOW);
  }

  /** A job's or a fix's spot. */
  spot(id: string): Spot | undefined {
    return this.stations.find((s) => s.id === id) ?? this.fixes.find((f) => f.id === id);
  }

  pipe(id: string): Pipe | undefined {
    return this.pipes.find((p) => p.id === id);
  }

  /** The name of the room with this id. */
  roomName(id: string): string {
    return this.rooms.find((r) => r.id === id)?.name ?? '';
  }

  tile(tx: number, ty: number): number {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return SEA;
    return this.grid[ty * this.w + tx]!;
  }

  blocksMove(tx: number, ty: number): boolean {
    return this.tile(tx, ty) !== FLOOR;
  }

  blocksSight(tx: number, ty: number): boolean {
    const t = this.tile(tx, ty);
    return t === SEA || t === TALL;
  }

  /** A circle at (x, y) overlaps something you can't walk through. */
  hits(x: number, y: number, r = RADIUS): boolean {
    for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
      for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
        if (!this.blocksMove(tx, ty)) continue;
        const cx = Math.max(tx, Math.min(x, tx + 1));
        const cy = Math.max(ty, Math.min(y, ty + 1));
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r - 1e-9) return true;
      }
    }
    return false;
  }

  /**
   * Moves a diver by (dx, dy), sliding along walls rather than stopping dead. Ghosts pass
   * through everything but stay on the map.
   */
  slide(x: number, y: number, dx: number, dy: number, ghost = false): { x: number; y: number } {
    if (ghost) return { x: clamp(x + dx, 0.5, this.w - 0.5), y: clamp(y + dy, 0.5, this.h - 0.5) };
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
    for (let i = 0; i < steps; i++) {
      const nx = x + dx / steps;
      if (!this.hits(nx, y)) x = nx;
      const ny = y + dy / steps;
      if (!this.hits(x, ny)) y = ny;
    }
    return { x, y };
  }

  /** Nothing tall stands between a and b. */
  canSee(ax: number, ay: number, bx: number, by: number): boolean {
    const d = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(d / 0.15);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.blocksSight(Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t))) return false;
    }
    return true;
  }

  /** b is within `range` of a and in plain sight. */
  reaches(a: { x: number; y: number }, b: { x: number; y: number }, range: number): boolean {
    return Math.hypot(a.x - b.x, a.y - b.y) <= range && this.canSee(a.x, a.y, b.x, b.y);
  }

  /** The room at a point, or null in a corridor. */
  roomAt(x: number, y: number): RoomDef | null {
    return this.rooms.find((r) => roomParts(r).some((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)) ?? null;
  }

  /** Where `n` divers stand around the gathering place at the start and after a meeting. */
  spawnPoints(n: number): { x: number; y: number }[] {
    const g = this.gather;
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3;
      let x = g.x + Math.cos(a) * g.rx;
      let y = g.y + Math.sin(a) * g.ry;
      // Nudge toward the middle row until it's clear of the bell and the walls.
      for (let k = 0; k < 20 && this.hits(x, y); k++) {
        x += (g.x - x) * 0.08 + (x > g.x ? 0.1 : -0.1);
        y += (g.y - y) * 0.15;
      }
      out.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
    }
    return out;
  }

  /**
   * The shortest way between two points over floor tiles, as tile centres (for the
   * computer divers). Empty if there's no way.
   */
  findPath(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
    const start = this.nearestFloor(from.x, from.y);
    const goal = this.nearestFloor(to.x, to.y);
    if (!start || !goal) return [];
    const prev = new Int32Array(this.w * this.h).fill(-1);
    const s = start.y * this.w + start.x;
    const g = goal.y * this.w + goal.x;
    prev[s] = s;
    const queue = [s];
    for (let qi = 0; qi < queue.length && prev[g] === -1; qi++) {
      const c = queue[qi]!;
      const cx = c % this.w;
      const cy = (c - cx) / this.w;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (this.blocksMove(nx, ny)) continue;
        const n = ny * this.w + nx;
        if (prev[n] !== -1) continue;
        prev[n] = c;
        queue.push(n);
      }
    }
    if (prev[g] === -1) return [];
    const tiles: number[] = [];
    for (let c = g; c !== s; c = prev[c]!) tiles.push(c);
    tiles.reverse();
    const out = tiles.map((c) => ({ x: (c % this.w) + 0.5, y: Math.floor(c / this.w) + 0.5 }));
    out.push({ x: to.x, y: to.y });
    return out;
  }

  private nearestFloor(x: number, y: number): { x: number; y: number } | null {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    for (let r = 0; r < 4; r++) {
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) if (!this.blocksMove(fx + dx, fy + dy)) return { x: fx + dx, y: fy + dy };
    }
    return null;
  }

  /**
   * What a lamp at (x, y) lights up: a polygon around it, cut short by walls. Each ray is
   * traced tile by tile to the exact point it meets a wall, and rays go just past every
   * corner of a wall near the lamp, so the edges of shadows run straight from the corners
   * and hold still as you walk. Each ray then goes on into the wall it hits as far as
   * `WALL_LIT` from open floor, so the face of the wall shows.
   */
  lightPolygon(x: number, y: number, radius: number, rays = 120): number[] {
    const angles: number[] = [];
    for (let i = 0; i < rays; i++) angles.push((i / rays) * Math.PI * 2 - Math.PI);
    // Every corner where a wall meets open floor, within reach.
    const r = Math.ceil(radius) + 1;
    for (let cy = Math.floor(y) - r; cy <= Math.floor(y) + r + 1; cy++) {
      for (let cx = Math.floor(x) - r; cx <= Math.floor(x) + r + 1; cx++) {
        const n = +this.blocksSight(cx - 1, cy - 1) + +this.blocksSight(cx, cy - 1) + +this.blocksSight(cx - 1, cy) + +this.blocksSight(cx, cy);
        if (n === 0 || n === 4) continue;
        const dx = cx - x;
        const dy = cy - y;
        if (dx * dx + dy * dy > radius * radius) continue;
        const a = Math.atan2(dy, dx);
        angles.push(a - 1e-4, a + 1e-4);
      }
    }
    angles.sort((a, b) => a - b);
    const pts: number[] = [];
    let lastA = -Infinity;
    for (const a of angles) {
      if (a - lastA < 1e-6) continue;
      lastA = a;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const d = this.castRay(x, y, dx, dy, radius);
      pts.push(x + dx * d, y + dy * d);
    }
    return pts;
  }

  /** How far (x, y) is from the nearest tile you can see across (0 when it's on one). */
  private wallDepth(x: number, y: number): number {
    const fx = Math.floor(x);
    const fy = Math.floor(y);
    let best = Infinity;
    for (let ty = fy - 1; ty <= fy + 1; ty++)
      for (let tx = fx - 1; tx <= fx + 1; tx++) {
        if (this.blocksSight(tx, ty)) continue;
        const gx = Math.max(tx - x, 0, x - tx - 1);
        const gy = Math.max(ty - y, 0, y - ty - 1);
        best = Math.min(best, gx * gx + gy * gy);
      }
    return Math.sqrt(best);
  }

  /**
   * How far a ray from (x, y) along (dx, dy) gets: to the first wall and then on into it
   * while it's within `WALL_LIT` of open floor, or `radius`.
   */
  private castRay(x: number, y: number, dx: number, dy: number, radius: number): number {
    let tx = Math.floor(x);
    let ty = Math.floor(y);
    if (this.blocksSight(tx, ty)) return 0;
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const ddx = dx === 0 ? Infinity : Math.abs(1 / dx);
    const ddy = dy === 0 ? Infinity : Math.abs(1 / dy);
    let nextX = dx === 0 ? Infinity : (dx > 0 ? tx + 1 - x : x - tx) * ddx;
    let nextY = dy === 0 ? Infinity : (dy > 0 ? ty + 1 - y : y - ty) * ddy;
    let hit = radius;
    for (;;) {
      let t: number;
      if (nextX < nextY) {
        t = nextX;
        tx += stepX;
        nextX += ddx;
      } else {
        t = nextY;
        ty += stepY;
        nextY += ddy;
      }
      if (t >= radius) return radius;
      if (this.blocksSight(tx, ty)) {
        hit = t;
        break;
      }
    }
    // Into the wall: step until past the lit band (or out of the wall, or too far along
    // it), then narrow down on where that happens.
    const lit = (d: number) => {
      const px = x + dx * d;
      const py = y + dy * d;
      return d <= radius && d - hit <= WALL_ALONG && this.blocksSight(Math.floor(px), Math.floor(py)) && this.wallDepth(px, py) <= WALL_LIT;
    };
    let inside = hit;
    let outside = hit + 0.1;
    while (lit(outside)) {
      inside = outside;
      outside += 0.1;
    }
    for (let i = 0; i < 6; i++) {
      const mid = (inside + outside) / 2;
      if (lit(mid)) inside = mid;
      else outside = mid;
    }
    return inside;
  }
}
