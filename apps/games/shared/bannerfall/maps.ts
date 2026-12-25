/**
 * Bannerfall's battlefields. No React.
 *
 * The field is 100 wide and 160 long. Blue's keep is at the bottom and Red's at the top,
 * and across the middle runs a river, a gorge or a chasm that troops cross by narrow
 * bridges, always one in the middle (or a ford at the edges). A player drops troops
 * anywhere on their own side of it, behind their deploy line; each troop takes the crossing
 * nearest where it was dropped (`laneOf`), then goes for the nearest enemy tower still
 * standing, and only then the keep (`wayTo`). Each side has two towers, set well back from
 * the river in front of its keep.
 *
 * Every map is fair: what's written is turned end over end for Red, and the river,
 * bridges and zones are the same both ways round. Besides crossings, a map has ground that
 * matters: mud and ice slow everyone down, and spike traps hurt anyone who walks over them.
 */

export const W = 100;
export const H = 160;

export interface Pt {
  x: number;
  y: number;
}

export type Terrain = 'meadow' | 'autumn' | 'snow' | 'rock';

/** A block of ground nobody walks on: water, a cliff or a chasm. */
export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'water' | 'rock' | 'chasm';
}

/** A bridge over a block: troops walk on it. */
export interface Bridge {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Ground that matters, as an ellipse: mud and ice slow troops; spikes hurt them. */
export interface Zone {
  x: number;
  y: number;
  rx: number;
  ry: number;
  kind: 'mud' | 'ice' | 'spikes';
}

export interface Decor {
  x: number;
  y: number;
  kind: 'tree' | 'rock' | 'bush' | 'flag' | 'mill';
}

/** A map as written: the whole middle, and Blue's own things (Red's are turned from them). */
interface MapSource {
  id: string;
  name: string;
  blurb: string;
  terrain: Terrain;
  /** Blue's two towers, left then right. */
  towers: [Pt, Pt];
  /** Where troops can cross the middle (x), left to right: for computer players and keys. */
  lanes: number[];
  /** For the whole field, and the same turned end over end. */
  blocks: Block[];
  bridges: Bridge[];
  /** Mirrored four ways (left and right, both ends). */
  zones: Zone[];
  decor: Decor[];
}

export interface BattleMap {
  id: MapId;
  name: string;
  blurb: string;
  terrain: Terrain;
  /** Each side's keep. */
  keeps: [Pt, Pt];
  /** Each side's two towers, from that side's own left to its right. */
  towers: [Pt[], Pt[]];
  /** Where troops cross the middle (x, as seen from Blue's end), left to right. */
  lanes: number[];
  blocks: Block[];
  bridges: Bridge[];
  zones: Zone[];
  decor: Decor[];
}

export const KEEP_Y = 147;
/** Blue drops troops at this y or nearer home; Red at H minus it or nearer its own. */
export const DEPLOY_Y = 94;
/** Where the river runs: every map's middle sits between these. */
export const RIVER = { top: 71, bottom: 89 } as const;

/** Blue's point, seen from Red's end (turned end over end). */
export const turn = (p: Pt): Pt => ({ x: W - p.x, y: H - p.y });
const my = <T extends Pt>(p: T): T => ({ ...p, y: H - p.y });
const mirrorX = <T extends Pt>(p: T): T => ({ ...p, x: W - p.x });
/** A point and its copies in the other three quarters (fewer where it sits on a middle line). */
function four<T extends Pt>(list: T[]): T[] {
  const out: T[] = [];
  const key = (p: T) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  const seen = new Set<string>();
  for (const p of list) {
    for (const q of [p, mirrorX(p), my(p), mirrorX(my(p))]) {
      if (seen.has(key(q))) continue;
      seen.add(key(q));
      out.push(q);
    }
  }
  return out;
}

const band = (x: number, w: number, kind: Block['kind']): Block => ({ x, y: RIVER.top, w, h: RIVER.bottom - RIVER.top, kind });
/** A bridge across the river centered on x, a little longer than it is wide so it rests on both banks. */
const span = (cx: number, w: number): Bridge => ({ x: cx - w / 2, y: RIVER.top - 3, w, h: RIVER.bottom - RIVER.top + 6 });
/** How far behind the deploy line every map's towers stand: well back from the bridges. */
export const TOWER_Y = 120;
/** A side bridge's width and the middle one's. */
const SIDE_W = 8;
const MID_W = 9;

const SOURCES: MapSource[] = [
  {
    id: 'greenford',
    name: 'Greenford',
    blurb: 'A river and three narrow bridges. Hold the crossings.',
    terrain: 'meadow',
    towers: [
      { x: 24, y: TOWER_Y },
      { x: 76, y: TOWER_Y },
    ],
    lanes: [18, 50, 82],
    blocks: [band(0, 100, 'water')],
    bridges: [span(18, SIDE_W), span(50, MID_W), span(82, SIDE_W)],
    zones: [],
    decor: four<Decor>([
      { x: 5, y: 100, kind: 'tree' },
      { x: 9, y: 112, kind: 'tree' },
      { x: 37, y: 99, kind: 'tree' },
      { x: 40, y: 110, kind: 'bush' },
      { x: 4, y: 124, kind: 'bush' },
      { x: 38, y: 132, kind: 'rock' },
    ]),
  },
  {
    id: 'crossroads',
    name: 'Crossroads',
    blurb: 'A market bridge in the middle with mud on it, and footbridges at the edges.',
    terrain: 'meadow',
    towers: [
      { x: 30, y: TOWER_Y },
      { x: 70, y: TOWER_Y },
    ],
    lanes: [9, 50, 91],
    blocks: [band(0, 100, 'water')],
    bridges: [span(9, 7), span(50, 11), span(91, 7)],
    zones: [{ x: 50, y: 80, rx: 5, ry: 5, kind: 'mud' }],
    decor: [
      ...four<Decor>([
        { x: 8, y: 98, kind: 'tree' },
        { x: 14, y: 106, kind: 'tree' },
        { x: 6, y: 118, kind: 'tree' },
        { x: 22, y: 98, kind: 'bush' },
        { x: 44, y: 132, kind: 'rock' },
      ]),
      { x: 50, y: 80, kind: 'flag' },
    ],
  },
  {
    id: 'millrun',
    name: 'Millrun',
    blurb: 'Three bridges over the millstream. The middle one is short, and busy.',
    terrain: 'autumn',
    towers: [
      { x: 24, y: TOWER_Y },
      { x: 76, y: TOWER_Y },
    ],
    lanes: [13, 50, 87],
    blocks: [band(0, 100, 'water')],
    bridges: [span(13, SIDE_W), span(50, MID_W), span(87, SIDE_W)],
    zones: [{ x: 13, y: 80, rx: 4, ry: 5, kind: 'mud' }],
    decor: [
      ...four<Decor>([
        { x: 36, y: 98, kind: 'tree' },
        { x: 32, y: 110, kind: 'tree' },
        { x: 40, y: 130, kind: 'tree' },
        { x: 4, y: 104, kind: 'bush' },
      ]),
      { x: 62, y: 100, kind: 'mill' },
      { x: 38, y: 60, kind: 'mill' },
    ],
  },
  {
    id: 'frostmere',
    name: 'Frostmere',
    blurb: 'A half-frozen river: bridges at the edges, and an icy one in the middle that’s slow going.',
    terrain: 'snow',
    towers: [
      { x: 28, y: TOWER_Y },
      { x: 72, y: TOWER_Y },
    ],
    lanes: [15, 50, 85],
    blocks: [band(0, 100, 'water')],
    bridges: [span(15, SIDE_W), span(50, MID_W), span(85, SIDE_W)],
    zones: [{ x: 50, y: 80, rx: 6, ry: 12, kind: 'ice' }],
    decor: four<Decor>([
      { x: 18, y: 108, kind: 'tree' },
      { x: 40, y: 98, kind: 'tree' },
      { x: 4, y: 98, kind: 'tree' },
      { x: 24, y: 134, kind: 'rock' },
      { x: 44, y: 112, kind: 'tree' },
    ]),
  },
  {
    id: 'twingorge',
    name: 'Twin Gorge',
    blurb: 'A deep gorge: two spiked bridges, and a thin rope bridge between them.',
    terrain: 'rock',
    towers: [
      { x: 22, y: TOWER_Y },
      { x: 78, y: TOWER_Y },
    ],
    lanes: [28, 50, 72],
    blocks: [band(0, 100, 'chasm')],
    bridges: [span(28, SIDE_W), span(50, 6), span(72, SIDE_W)],
    zones: [{ x: 28, y: 80, rx: 3, ry: 3, kind: 'spikes' }],
    decor: four<Decor>([
      { x: 6, y: 100, kind: 'rock' },
      { x: 12, y: 108, kind: 'bush' },
      { x: 44, y: 128, kind: 'rock' },
      { x: 40, y: 98, kind: 'rock' },
      { x: 8, y: 124, kind: 'rock' },
    ]),
  },
  {
    id: 'emberpass',
    name: 'Ember Pass',
    blurb: 'A chasm with one bridge, spiked in the middle, and muddy fords at the edges.',
    terrain: 'autumn',
    towers: [
      { x: 30, y: TOWER_Y },
      { x: 70, y: TOWER_Y },
    ],
    lanes: [5, 50, 95],
    blocks: [band(11, 78, 'chasm')],
    bridges: [span(50, 10)],
    zones: [
      { x: 4, y: 80, rx: 6, ry: 11, kind: 'mud' },
      { x: 50, y: 80, rx: 3, ry: 3, kind: 'spikes' },
    ],
    decor: four<Decor>([
      { x: 20, y: 104, kind: 'tree' },
      { x: 18, y: 130, kind: 'tree' },
      { x: 14, y: 112, kind: 'bush' },
      { x: 42, y: 100, kind: 'rock' },
    ]),
  },
];

export const MAP_IDS = SOURCES.map((s) => s.id);
export type MapId = string;
export const isMapId = (v: unknown): v is MapId => typeof v === 'string' && MAP_IDS.includes(v);

function build(s: MapSource): BattleMap {
  const blueKeep: Pt = { x: 50, y: KEEP_Y };
  return {
    id: s.id,
    name: s.name,
    blurb: s.blurb,
    terrain: s.terrain,
    keeps: [blueKeep, turn(blueKeep)],
    towers: [s.towers, s.towers.map(turn)],
    lanes: s.lanes,
    blocks: s.blocks,
    bridges: s.bridges,
    zones: four(s.zones),
    decor: s.decor,
  };
}

export const MAPS: BattleMap[] = SOURCES.map(build);
const BY_ID = new Map(MAPS.map((m) => [m.id, m]));
export const mapById = (id: MapId): BattleMap => BY_ID.get(id) ?? MAPS[0]!;

/** How much a zone slows troops (1 is not at all). */
export const SLOW: Record<Zone['kind'], number> = { mud: 0.55, ice: 0.6, spikes: 1 };
/** Damage a second to anyone on spikes. */
export const SPIKE_DPS = 7;

export const inZone = (z: Zone, x: number, y: number) => ((x - z.x) / z.rx) ** 2 + ((y - z.y) / z.ry) ** 2 <= 1;

/** Can a troop stand here: on the field, and not in water, a cliff or a chasm unless on a bridge. */
export function walkable(m: BattleMap, x: number, y: number): boolean {
  if (!(x >= 0 && x <= W && y >= 0 && y <= H)) return false;
  for (const b of m.blocks) {
    if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return m.bridges.some((br) => x >= br.x && x <= br.x + br.w && y >= br.y && y <= br.y + br.h);
  }
  return true;
}

/** Is this point on a side's own ground, where its players may drop troops? */
export const onOwnSide = (side: 0 | 1, y: number) => (side === 0 ? y >= DEPLOY_Y : y <= H - DEPLOY_Y);

// ---------- finding the way ----------

/** The grid troops find their way on: one cell per field unit. */
export const GRID_W = W;
export const GRID_H = H;

/**
 * For one side's troops on one map: how far each cell is from the enemy keep, walking
 * (mud and ice count longer, spikes longer still), and the next cell on the best way
 * there (-1 where there's no way, or at the keep).
 */
export interface Flow {
  dist: Float64Array;
  next: Int32Array;
}

const flows = new Map<string, Flow>();
const cellOf = (x: number, y: number) => Math.min(GRID_H - 1, Math.max(0, Math.floor(y))) * GRID_W + Math.min(GRID_W - 1, Math.max(0, Math.floor(x)));

function cost(m: BattleMap, x: number, y: number): number {
  let c = 1;
  for (const z of m.zones) if (inZone(z, x, y)) c = Math.max(c, z.kind === 'spikes' ? 3 : 1 / SLOW[z.kind]);
  return c;
}

function makeFlow(m: BattleMap, goal: Pt, reach: number): Flow {
  const n = GRID_W * GRID_H;
  const open = new Uint8Array(n);
  const step = new Float32Array(n);
  for (let j = 0; j < GRID_H; j++) {
    for (let i = 0; i < GRID_W; i++) {
      const c = j * GRID_W + i;
      open[c] = walkable(m, i + 0.5, j + 0.5) ? 1 : 0;
      step[c] = cost(m, i + 0.5, j + 0.5);
    }
  }
  // Troops keep a little off the water's edge and a bridge's rails, so they cross in the middle.
  for (let j = 0; j < GRID_H; j++) {
    for (let i = 0; i < GRID_W; i++) {
      const c = j * GRID_W + i;
      if (!open[c]) continue;
      let near = false;
      for (let dj = -2; dj <= 2 && !near; dj++) for (let di = -2; di <= 2 && !near; di++) {
        const ii = i + di;
        const jj = j + dj;
        if (ii >= 0 && jj >= 0 && ii < GRID_W && jj < GRID_H && !open[jj * GRID_W + ii]) near = true;
      }
      if (near) step[c] = step[c]! + 0.6;
    }
  }
  const dist = new Float64Array(n).fill(Infinity);
  const next = new Int32Array(n).fill(-1);
  // A small binary heap of [distance, cell].
  const heap: [number, number][] = [];
  const push = (d: number, c: number) => {
    heap.push([d, c]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let s = i;
        if (l < heap.length && heap[l]![0] < heap[s]![0]) s = l;
        if (r < heap.length && heap[r]![0] < heap[s]![0]) s = r;
        if (s === i) break;
        [heap[s], heap[i]] = [heap[i]!, heap[s]!];
        i = s;
      }
    }
    return top;
  };
  for (let j = 0; j < GRID_H; j++) {
    for (let i = 0; i < GRID_W; i++) {
      if (Math.hypot(i + 0.5 - goal.x, j + 0.5 - goal.y) <= reach && open[j * GRID_W + i]) {
        const c = j * GRID_W + i;
        dist[c] = 0;
        push(0, c);
      }
    }
  }
  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ] as const;
  while (heap.length) {
    const [d, c] = pop();
    if (d > dist[c]!) continue;
    const ci = c % GRID_W;
    const cj = (c - ci) / GRID_W;
    for (const [di, dj, len] of dirs) {
      const i = ci + di;
      const j = cj + dj;
      if (i < 0 || j < 0 || i >= GRID_W || j >= GRID_H) continue;
      const o = j * GRID_W + i;
      if (!open[o]) continue;
      // No cutting a corner past water.
      if (di && dj && (!open[cj * GRID_W + i] || !open[j * GRID_W + ci])) continue;
      const nd = d + len * (step[o]! + step[c]!) * 0.5;
      if (nd < dist[o]!) {
        dist[o] = nd;
        next[o] = c;
        push(nd, o);
      }
    }
  }
  return { dist, next };
}

/** The way to a goal on a map (worked out once for each goal, then kept). */
export function flowTo(m: BattleMap, goal: Pt, reach = 4): Flow {
  const key = `${m.id}:${goal.x.toFixed(1)},${goal.y.toFixed(1)}:${reach}`;
  let f = flows.get(key);
  if (!f) flows.set(key, (f = makeFlow(m, goal, reach)));
  return f;
}

/** The way to the enemy keep for a side's troops on a map. */
export const flowOf = (m: BattleMap, side: 0 | 1): Flow => flowTo(m, m.keeps[side === 0 ? 1 : 0]);

/** Where a troop at (x, y) heads next on a way: a point a few cells on, or null at the end. */
function along(f: Flow, x: number, y: number, ahead: number): Pt | null {
  let c = cellOf(x, y);
  if (f.dist[c] === Infinity) return null;
  let last = c;
  for (let k = 0; k < ahead; k++) {
    const n = f.next[c]!;
    if (n < 0) break;
    last = c = n;
  }
  if (last === cellOf(x, y)) return null;
  const i = last % GRID_W;
  return { x: i + 0.5, y: (last - i) / GRID_W + 0.5 };
}

/** Where a troop at (x, y) heads next on its way to the enemy keep, or null at the end. */
export const wayOn = (m: BattleMap, side: 0 | 1, x: number, y: number, ahead = 4): Pt | null => along(flowOf(m, side), x, y, ahead);

/** Where a troop at (x, y) heads next on its way to a goal, or null at the end. */
export const wayTo = (m: BattleMap, goal: Pt, reach: number, x: number, y: number, ahead = 4): Pt | null => along(flowTo(m, goal, reach), x, y, ahead);

/** How far (walking) a point is from the enemy keep for a side's troops. */
export const wayLeft = (m: BattleMap, side: 0 | 1, x: number, y: number) => flowOf(m, side).dist[cellOf(x, y)]!;

/** The crossing nearest a spot (by x): the one a troop dropped there takes. */
export function laneOf(m: BattleMap, x: number): number {
  let best = 0;
  for (let i = 1; i < m.lanes.length; i++) if (Math.abs(m.lanes[i]! - x) < Math.abs(m.lanes[best]! - x)) best = i;
  return best;
}

/** Where a side's troops come off a crossing, on the enemy's bank. */
export const laneExit = (m: BattleMap, side: 0 | 1, lane: number): Pt => ({ x: m.lanes[lane] ?? 50, y: side === 0 ? RIVER.top - 5 : RIVER.bottom + 5 });
