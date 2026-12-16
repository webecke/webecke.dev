/**
 * Undertow's station: nine rooms on the sea floor joined by corridors, laid out on a grid
 * of tiles. Distances are in tiles. No React: the page draws it, the Durable Object
 * checks moves and sight against it, and the computer divers find their way around it.
 *
 * Every tile is one of:
 * - sea: outside the station. Blocks moving and seeing (the hull is drawn where it meets a floor).
 * - floor: walk here.
 * - low: furniture you can't walk through but can see over (the moon pool, benches, beds).
 * - tall: furniture that blocks both (the reactor core, tanks).
 */

export const W = 46;
export const H = 30;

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

export type RoomId = 'dome' | 'sonar' | 'lab' | 'reactor' | 'moon' | 'galley' | 'bunks' | 'pumps' | 'kelp';

export interface RoomDef extends Rect {
  id: RoomId;
  name: string;
  /** The floor's tint on the page. */
  tint: string;
}

export const ROOMS: RoomDef[] = [
  { id: 'dome', name: 'Observation dome', x: 2, y: 2, w: 9, h: 7, tint: '#1d3f5e' },
  { id: 'sonar', name: 'Sonar', x: 17, y: 1, w: 11, h: 6, tint: '#173f45' },
  { id: 'lab', name: 'Lab', x: 34, y: 2, w: 10, h: 7, tint: '#2a3550' },
  { id: 'reactor', name: 'Reactor', x: 1, y: 12, w: 10, h: 8, tint: '#3d2b3a' },
  { id: 'moon', name: 'Moon pool', x: 16, y: 11, w: 13, h: 9, tint: '#1f3a52' },
  { id: 'galley', name: 'Galley', x: 34, y: 12, w: 10, h: 7, tint: '#3d3428' },
  { id: 'bunks', name: 'Bunks', x: 2, y: 23, w: 9, h: 6, tint: '#2e2f4a' },
  { id: 'pumps', name: 'Pumps', x: 17, y: 23, w: 11, h: 6, tint: '#273a3a' },
  { id: 'kelp', name: 'Kelp farm', x: 34, y: 22, w: 10, h: 7, tint: '#1f3d2c' },
];

export const ROOM_NAMES = Object.fromEntries(ROOMS.map((r) => [r.id, r.name])) as Record<RoomId, string>;

/** The corridors, two tiles wide. */
export const HALLS: Rect[] = [
  { x: 11, y: 4, w: 6, h: 2 }, // dome – sonar
  { x: 28, y: 3, w: 6, h: 2 }, // sonar – lab
  { x: 5, y: 9, w: 2, h: 3 }, // dome – reactor
  { x: 21, y: 7, w: 2, h: 4 }, // sonar – moon pool
  { x: 38, y: 9, w: 2, h: 3 }, // lab – galley
  { x: 11, y: 15, w: 5, h: 2 }, // reactor – moon pool
  { x: 29, y: 15, w: 5, h: 2 }, // moon pool – galley
  { x: 5, y: 20, w: 2, h: 3 }, // reactor – bunks
  { x: 21, y: 20, w: 2, h: 3 }, // moon pool – pumps
  { x: 38, y: 19, w: 2, h: 3 }, // galley – kelp farm
  { x: 11, y: 25, w: 6, h: 2 }, // bunks – pumps
  { x: 28, y: 25, w: 6, h: 2 }, // pumps – kelp farm
];

export type FurnitureKind = 'pool' | 'core' | 'bench' | 'table' | 'bed' | 'tank' | 'planter' | 'scope' | 'dish' | 'bell';

export interface Furniture extends Rect {
  kind: FurnitureKind;
  tall: boolean;
}

export const FURNITURE: Furniture[] = [
  { kind: 'pool', x: 20, y: 14, w: 5, h: 3, tall: false },
  { kind: 'bell', x: 26, y: 13, w: 1, h: 1, tall: false },
  { kind: 'core', x: 4, y: 14, w: 3, h: 3, tall: true },
  { kind: 'scope', x: 5, y: 4, w: 3, h: 2, tall: false },
  { kind: 'dish', x: 21, y: 3, w: 3, h: 1, tall: false },
  { kind: 'bench', x: 36, y: 5, w: 6, h: 1, tall: false },
  { kind: 'table', x: 37, y: 14, w: 4, h: 2, tall: false },
  { kind: 'bed', x: 7, y: 24, w: 3, h: 1, tall: false },
  { kind: 'bed', x: 7, y: 27, w: 3, h: 1, tall: false },
  { kind: 'tank', x: 19, y: 24, w: 2, h: 2, tall: true },
  { kind: 'tank', x: 24, y: 24, w: 2, h: 2, tall: true },
  { kind: 'planter', x: 36, y: 24, w: 2, h: 3, tall: false },
  { kind: 'planter', x: 40, y: 24, w: 2, h: 3, tall: false },
];

/** The mini-games: each station plays one. */
export type Minigame = 'sonar' | 'pressure' | 'cables' | 'barnacles' | 'breakers' | 'keypad' | 'valve';

export interface Spot {
  id: string;
  x: number;
  y: number;
  room: RoomId;
  /** What the job says, e.g. "Calibrate the sonar". */
  name: string;
  game: Minigame;
}

/** The jobs around the station. Each diver gets a few of them. */
export const STATIONS: Spot[] = [
  { id: 'glass', x: 6.5, y: 2.5, room: 'dome', name: 'Scrape the dome glass', game: 'barnacles' },
  { id: 'sonar', x: 22.5, y: 1.5, room: 'sonar', name: 'Calibrate the sonar', game: 'sonar' },
  { id: 'depth', x: 26.5, y: 1.5, room: 'sonar', name: 'Send the depth report', game: 'keypad' },
  { id: 'samples', x: 42.5, y: 2.5, room: 'lab', name: 'Log the samples', game: 'keypad' },
  { id: 'scope', x: 35.5, y: 7.5, room: 'lab', name: 'Rewire the microscope', game: 'cables' },
  { id: 'vent', x: 1.5, y: 13.5, room: 'reactor', name: 'Vent the reactor', game: 'pressure' },
  { id: 'core', x: 9.5, y: 18.5, room: 'reactor', name: 'Rewire the core', game: 'cables' },
  { id: 'log', x: 17.5, y: 11.5, room: 'moon', name: 'Sign the dive log', game: 'keypad' },
  { id: 'freezer', x: 42.5, y: 17.5, room: 'galley', name: 'Reset the freezer', game: 'breakers' },
  { id: 'lights', x: 2.5, y: 27.5, room: 'bunks', name: 'Fix the bunk lights', game: 'breakers' },
  { id: 'balance', x: 17.5, y: 27.5, room: 'pumps', name: 'Balance the pumps', game: 'pressure' },
  { id: 'filters', x: 42.5, y: 27.5, room: 'kelp', name: 'Clear the kelp filters', game: 'barnacles' },
  { id: 'ping', x: 34.5, y: 17.5, room: 'galley', name: 'Ping the fish finder', game: 'sonar' },
];

export type FixId = 'fuse' | 'valve-west' | 'valve-east';

/** Where sabotage is fixed: the fuse box for the lights, two valves for a cracked hull. */
export const FIXES: (Spot & { id: FixId })[] = [
  { id: 'fuse', x: 26.5, y: 23.5, room: 'pumps', name: 'Reset the fuse box', game: 'breakers' },
  { id: 'valve-west', x: 2.5, y: 7.5, room: 'dome', name: 'Close the west valve', game: 'valve' },
  { id: 'valve-east', x: 35.5, y: 27.5, room: 'kelp', name: 'Close the east valve', game: 'valve' },
];

export interface Pipe {
  id: string;
  x: number;
  y: number;
  room: RoomId;
  /** The pipes this one leads to. */
  links: string[];
}

/** The pipes the Mimics slip through, in three loops. */
export const PIPES: Pipe[] = [
  { id: 'p-dome', x: 9.5, y: 7.5, room: 'dome', links: ['p-reactor', 'p-bunks'] },
  { id: 'p-reactor', x: 1.5, y: 18.5, room: 'reactor', links: ['p-dome', 'p-bunks'] },
  { id: 'p-bunks', x: 9.5, y: 23.5, room: 'bunks', links: ['p-dome', 'p-reactor'] },
  { id: 'p-sonar', x: 18.5, y: 5.5, room: 'sonar', links: ['p-moon', 'p-pumps'] },
  { id: 'p-moon', x: 27.5, y: 18.5, room: 'moon', links: ['p-sonar', 'p-pumps'] },
  { id: 'p-pumps', x: 26.5, y: 27.5, room: 'pumps', links: ['p-sonar', 'p-moon'] },
  { id: 'p-lab', x: 43.5, y: 7.5, room: 'lab', links: ['p-galley', 'p-kelp'] },
  { id: 'p-galley', x: 34.5, y: 12.5, room: 'galley', links: ['p-lab', 'p-kelp'] },
  { id: 'p-kelp', x: 43.5, y: 22.5, room: 'kelp', links: ['p-lab', 'p-galley'] },
];

/** The emergency bell, on its stand in the moon pool. */
export const BELL = { x: 26.5, y: 13.5 };
/** The middle of the moon pool, where everyone gathers. */
export const POOL = { x: 22.5, y: 15.5 };

export const spotById = (id: string): Spot | undefined => STATIONS.find((s) => s.id === id) ?? FIXES.find((f) => f.id === id);
export const pipeById = (id: string): Pipe | undefined => PIPES.find((p) => p.id === id);

/** The tiles, row by row. */
export const GRID: Uint8Array = (() => {
  const g = new Uint8Array(W * H);
  const fill = (r: Rect, v: number) => {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) g[y * W + x] = v;
  };
  for (const r of ROOMS) fill(r, FLOOR);
  for (const r of HALLS) fill(r, FLOOR);
  for (const f of FURNITURE) fill(f, f.tall ? TALL : LOW);
  return g;
})();

export function tile(tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= W || ty >= H) return SEA;
  return GRID[ty * W + tx]!;
}
export const blocksMove = (tx: number, ty: number) => tile(tx, ty) !== FLOOR;
export const blocksSight = (tx: number, ty: number) => {
  const t = tile(tx, ty);
  return t === SEA || t === TALL;
};

/** A circle at (x, y) overlaps something you can't walk through. */
export function hits(x: number, y: number, r = RADIUS): boolean {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (!blocksMove(tx, ty)) continue;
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
export function slide(x: number, y: number, dx: number, dy: number, ghost = false): { x: number; y: number } {
  if (ghost) return { x: clamp(x + dx, 0.5, W - 0.5), y: clamp(y + dy, 0.5, H - 0.5) };
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.2));
  for (let i = 0; i < steps; i++) {
    const nx = x + dx / steps;
    if (!hits(nx, y)) x = nx;
    const ny = y + dy / steps;
    if (!hits(x, ny)) y = ny;
  }
  return { x, y };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Nothing tall stands between a and b. */
export function canSee(ax: number, ay: number, bx: number, by: number): boolean {
  const d = Math.hypot(bx - ax, by - ay);
  const steps = Math.ceil(d / 0.15);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (blocksSight(Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t))) return false;
  }
  return true;
}

/** b is within `range` of a and in plain sight. */
export function reaches(a: { x: number; y: number }, b: { x: number; y: number }, range: number): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= range && canSee(a.x, a.y, b.x, b.y);
}

/** The room at a point, or null in a corridor. */
export function roomAt(x: number, y: number): RoomDef | null {
  return ROOMS.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
}

/** Where `n` divers stand around the moon pool at the start and after a meeting. */
export function spawnPoints(n: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    let x = POOL.x + Math.cos(a) * 4.1;
    let y = POOL.y + Math.sin(a) * 2.7;
    // Nudge toward the pool's middle row until it's clear of the bell and the walls.
    for (let k = 0; k < 20 && hits(x, y); k++) {
      x += (POOL.x - x) * 0.08 + (x > POOL.x ? 0.1 : -0.1);
      y += (POOL.y - y) * 0.15;
    }
    out.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
  }
  return out;
}

/**
 * The shortest way between two points over floor tiles, as tile centres (for the
 * computer divers). Empty if there's no way.
 */
export function findPath(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] {
  const start = nearestFloor(from.x, from.y);
  const goal = nearestFloor(to.x, to.y);
  if (!start || !goal) return [];
  const prev = new Int32Array(W * H).fill(-1);
  const s = start.y * W + start.x;
  const g = goal.y * W + goal.x;
  prev[s] = s;
  const queue = [s];
  for (let qi = 0; qi < queue.length && prev[g] === -1; qi++) {
    const c = queue[qi]!;
    const cx = c % W;
    const cy = (c - cx) / W;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (blocksMove(nx, ny)) continue;
      const n = ny * W + nx;
      if (prev[n] !== -1) continue;
      prev[n] = c;
      queue.push(n);
    }
  }
  if (prev[g] === -1) return [];
  const tiles: number[] = [];
  for (let c = g; c !== s; c = prev[c]!) tiles.push(c);
  tiles.reverse();
  const out = tiles.map((c) => ({ x: (c % W) + 0.5, y: Math.floor(c / W) + 0.5 }));
  out.push({ x: to.x, y: to.y });
  return out;
}

function nearestFloor(x: number, y: number): { x: number; y: number } | null {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  for (let r = 0; r < 4; r++) {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (!blocksMove(fx + dx, fy + dy)) return { x: fx + dx, y: fy + dy };
  }
  return null;
}

/** How far the light reaches into a wall it hits, so the face of the wall shows. */
const WALL_LIT = 0.45;
/** And no further than this along a wall it only grazes. */
const WALL_ALONG = 1.0;

/**
 * What a lamp at (x, y) lights up: a polygon around it, cut short by walls. Each ray is
 * traced tile by tile to the exact point it meets a wall, and rays go just past every
 * corner of a wall near the lamp, so the edges of shadows run straight from the corners
 * and hold still as you walk. Each ray then goes on into the wall it hits as far as
 * `WALL_LIT` from open floor, so the face of the wall shows.
 */
export function lightPolygon(x: number, y: number, radius: number, rays = 120): number[] {
  const angles: number[] = [];
  for (let i = 0; i < rays; i++) angles.push((i / rays) * Math.PI * 2 - Math.PI);
  // Every corner where a wall meets open floor, within reach.
  const r = Math.ceil(radius) + 1;
  for (let cy = Math.floor(y) - r; cy <= Math.floor(y) + r + 1; cy++) {
    for (let cx = Math.floor(x) - r; cx <= Math.floor(x) + r + 1; cx++) {
      const n = +blocksSight(cx - 1, cy - 1) + +blocksSight(cx, cy - 1) + +blocksSight(cx - 1, cy) + +blocksSight(cx, cy);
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
    const d = castRay(x, y, dx, dy, radius);
    pts.push(x + dx * d, y + dy * d);
  }
  return pts;
}

/** How far (x, y) is from the nearest tile you can see across (0 when it's on one). */
function wallDepth(x: number, y: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  let best = Infinity;
  for (let ty = fy - 1; ty <= fy + 1; ty++)
    for (let tx = fx - 1; tx <= fx + 1; tx++) {
      if (blocksSight(tx, ty)) continue;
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
function castRay(x: number, y: number, dx: number, dy: number, radius: number): number {
  let tx = Math.floor(x);
  let ty = Math.floor(y);
  if (blocksSight(tx, ty)) return 0;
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
    if (blocksSight(tx, ty)) {
      hit = t;
      break;
    }
  }
  // Into the wall: step until past the lit band (or out of the wall, or too far along
  // it), then narrow down on where that happens.
  const lit = (d: number) => {
    const px = x + dx * d;
    const py = y + dy * d;
    return d <= radius && d - hit <= WALL_ALONG && blocksSight(Math.floor(px), Math.floor(py)) && wallDepth(px, py) <= WALL_LIT;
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
