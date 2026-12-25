/**
 * Puppy Patch levels: backyard path layouts, garden spots snug beside the dirt,
 * wave counts, and names. Spots are placed from each path so they stay a tidy
 * grass margin from the path and from each other. No React.
 */

export const WORLD_W = 390;
export const WORLD_H = 760;
export const SPOT_R = 16;
export const PATH_HALF = 16;
/** Grass showing between a spot's rim and the path's rim. */
export const SPOT_GAP = 7;
export const MIN_SPOT_GAP = 4;
export const MAX_SPOT_GAP = 10;

export type Pocket = 'upper' | 'middle' | 'lower';

export interface Spot {
  id: number;
  x: number;
  y: number;
  pocket: Pocket;
}

export interface PathSeg {
  x: number;
  y: number;
  len: number;
  dx: number;
  dy: number;
}

export interface Layout {
  id: string;
  path: { x: number; y: number }[];
  spots: Spot[];
  segs: PathSeg[];
  pathLen: number;
}

export interface LevelInfo {
  level: number;
  name: string;
  waves: number;
  boss: boolean;
  layout: Layout;
}

const SPOT_OFFSET = PATH_HALF + SPOT_GAP + SPOT_R;
const SPOT_STEP = 50;
const SPOT_SEP = 36;
const EDGE = SPOT_R + 4;

type Point = { x: number; y: number };

const PATHS: { id: string; path: Point[] }[] = [
  {
    id: 's-bend',
    path: [
      { x: 334, y: 44 },
      { x: 334, y: 156 },
      { x: 62, y: 156 },
      { x: 62, y: 318 },
      { x: 328, y: 318 },
      { x: 328, y: 480 },
      { x: 62, y: 480 },
      { x: 62, y: 708 },
      { x: 210, y: 708 },
    ],
  },
  {
    id: 'u-loop',
    path: [
      { x: 64, y: 52 },
      { x: 64, y: 708 },
      { x: 326, y: 708 },
      { x: 326, y: 64 },
    ],
  },
  {
    id: 'switchback',
    path: [
      { x: 328, y: 48 },
      { x: 62, y: 48 },
      { x: 62, y: 176 },
      { x: 328, y: 176 },
      { x: 328, y: 304 },
      { x: 62, y: 304 },
      { x: 62, y: 432 },
      { x: 328, y: 432 },
      { x: 328, y: 560 },
      { x: 62, y: 560 },
      { x: 62, y: 708 },
    ],
  },
  {
    id: 'courtyard',
    path: [
      { x: 195, y: 44 },
      { x: 328, y: 44 },
      { x: 328, y: 370 },
      { x: 328, y: 708 },
      { x: 62, y: 708 },
      { x: 62, y: 210 },
      { x: 195, y: 210 },
    ],
  },
  {
    id: 'twin-bend',
    path: [
      { x: 328, y: 44 },
      { x: 328, y: 148 },
      { x: 62, y: 148 },
      { x: 62, y: 292 },
      { x: 328, y: 292 },
      { x: 328, y: 436 },
      { x: 62, y: 436 },
      { x: 62, y: 580 },
      { x: 328, y: 580 },
      { x: 328, y: 708 },
    ],
  },
  {
    id: 'creek',
    path: [
      { x: 292, y: 44 },
      { x: 328, y: 128 },
      { x: 236, y: 214 },
      { x: 92, y: 268 },
      { x: 64, y: 360 },
      { x: 150, y: 444 },
      { x: 300, y: 500 },
      { x: 328, y: 588 },
      { x: 210, y: 656 },
      { x: 78, y: 708 },
    ],
  },
];

const LEVEL_NAMES = [
  'Sunny Yard',
  'Clover Bend',
  'Berry Lane',
  'Garden Gate',
  'Twin Oaks',
  'Creek Walk',
  'Honey Hedge',
  'Pebble Path',
  'Fern Hollow',
  'Acorn Alley',
  'Daisy Court',
  'Willow Run',
] as const;

export const FIRST_LEVELS = LEVEL_NAMES.length;
export const MAX_LEVEL = 100_000;
export const LEVELS_SHOWN = 24;
export const LEVELS_AHEAD = 8;

export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

function segsOf(path: Point[]): { segs: PathSeg[]; pathLen: number } {
  const segs: PathSeg[] = [];
  let pathLen = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i]!;
    const b = path[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    segs.push({ x: a.x, y: a.y, len, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len });
    pathLen += len;
  }
  return { segs, pathLen };
}

export function pathPointOn(layout: Layout, dist: number): { x: number; y: number } {
  let d = Math.max(0, Math.min(layout.pathLen, dist));
  for (const s of layout.segs) {
    if (d <= s.len) return { x: s.x + s.dx * d, y: s.y + s.dy * d };
    d -= s.len;
  }
  const last = layout.path[layout.path.length - 1]!;
  return { x: last.x, y: last.y };
}

function pointAlong(layout: Layout, dist: number): { x: number; y: number; dx: number; dy: number } {
  let d = Math.max(0, Math.min(layout.pathLen, dist));
  for (const s of layout.segs) {
    if (d <= s.len) return { x: s.x + s.dx * d, y: s.y + s.dy * d, dx: s.dx, dy: s.dy };
    d -= s.len;
  }
  const last = layout.segs[layout.segs.length - 1]!;
  return { x: last.x + last.dx * last.len, y: last.y + last.dy * last.len, dx: last.dx, dy: last.dy };
}

/** Distance from a point to the nearest place on the path. */
export function nearestPathDist(layout: Layout, x: number, y: number): number {
  let best = Infinity;
  for (const s of layout.segs) {
    const vx = x - s.x;
    const vy = y - s.y;
    const t = Math.max(0, Math.min(s.len, vx * s.dx + vy * s.dy));
    best = Math.min(best, Math.hypot(x - (s.x + s.dx * t), y - (s.y + s.dy * t)));
  }
  return best;
}

/** Grass between a spot's rim and the path's rim. Negative means they overlap. */
export function spotPathGap(layout: Layout, spot: { x: number; y: number }): number {
  return nearestPathDist(layout, spot.x, spot.y) - PATH_HALF - SPOT_R;
}

function pocketOf(y: number): Pocket {
  if (y < WORLD_H / 3) return 'upper';
  if (y < (WORLD_H * 2) / 3) return 'middle';
  return 'lower';
}

function spotsAlong(layout: Layout): Spot[] {
  const spots: Spot[] = [];
  const start = 40;
  const end = layout.pathLen - 40;
  for (let d = start; d <= end; d += SPOT_STEP) {
    const p = pointAlong(layout, d);
    const nx = -p.dy;
    const ny = p.dx;
    for (const side of [1, -1]) {
      const x = p.x + nx * SPOT_OFFSET * side;
      const y = p.y + ny * SPOT_OFFSET * side;
      if (x < EDGE || x > WORLD_W - EDGE || y < EDGE || y > WORLD_H - EDGE) continue;
      const gap = spotPathGap(layout, { x, y });
      if (gap < MIN_SPOT_GAP || gap > MAX_SPOT_GAP) continue;
      if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < SPOT_SEP)) continue;
      spots.push({ id: spots.length, x, y, pocket: pocketOf(y) });
    }
  }
  return spots;
}

function mirrorPath(path: Point[]): Point[] {
  return path.map((p) => ({ x: WORLD_W - p.x, y: p.y }));
}

function makeLayout(id: string, path: Point[]): Layout {
  const { segs, pathLen } = segsOf(path);
  const layout: Layout = { id, path, spots: [], segs, pathLen };
  layout.spots = spotsAlong(layout);
  return layout;
}

const BASE_LAYOUTS: Layout[] = PATHS.map((p) => makeLayout(p.id, p.path));
const MIRROR_LAYOUTS: Layout[] = PATHS.map((p) => makeLayout(`${p.id}-mirror`, mirrorPath(p.path)));

function wavesFor(level: number): number {
  if (level <= 1) return 4;
  if (level === 2) return 5;
  if (level <= 4) return 6;
  if (level <= 6) return 7;
  if (level <= 8) return 8;
  if (level <= 10) return 9;
  return 10;
}

function nameFor(level: number): string {
  if (level <= FIRST_LEVELS) return LEVEL_NAMES[level - 1]!;
  const base = LEVEL_NAMES[(level - 1) % FIRST_LEVELS]!;
  return `${base} ${Math.floor((level - 1) / FIRST_LEVELS) + 1}`;
}

const cache = new Map<number, LevelInfo>();

export function levelInfo(level: number): LevelInfo | undefined {
  if (!isLevelNumber(level)) return undefined;
  const hit = cache.get(level);
  if (hit) return hit;
  const slot = (level - 1) % PATHS.length;
  const cycle = Math.floor((level - 1) / PATHS.length);
  const layout = cycle % 2 === 1 ? MIRROR_LAYOUTS[slot]! : BASE_LAYOUTS[slot]!;
  const waves = wavesFor(level);
  const info: LevelInfo = {
    level,
    name: nameFor(level),
    waves,
    boss: level >= 3 && level % 3 === 0,
    layout,
  };
  cache.set(level, info);
  return info;
}

export function layoutOf(level: number): Layout {
  return levelInfo(level)?.layout ?? BASE_LAYOUTS[0]!;
}

export function levelsListed(level: number): number {
  return Math.max(LEVELS_SHOWN, Math.max(1, Math.floor(level)) + LEVELS_AHEAD);
}

/** Stars from leftover doghouse HP after a clear. */
export function starsFor(hp: number): 1 | 2 | 3 {
  if (hp >= 80) return 3;
  if (hp >= 40) return 2;
  return 1;
}
