/**
 * Bannerfall's battlefields. No React.
 *
 * The field is 100 wide and 160 long. Blue's keep is at the bottom and Red's at the top.
 * Each side has four gates in a row in front of its keep, and each gate has its own road
 * to the enemy keep: a troop sent from a gate walks that road. Every map is fair: it's
 * written for Blue's left half only, then mirrored left to right for Blue's right half
 * and turned end over end for Red. So Red's first gate is the one on Red's own left
 * (the right of the screen, seen from Blue).
 *
 * Besides roads, a map has wheat fields (where farmhands gather), water, cliffs and
 * chasms (drawn; the roads cross them by bridges and gaps), and ground that matters:
 * mud and ice slow everyone down, and spike traps hurt anyone who walks over them.
 */

export const W = 100;
export const H = 160;

export interface Pt {
  x: number;
  y: number;
}

export type Terrain = 'meadow' | 'autumn' | 'snow' | 'rock';

/** A block of ground nobody walks on (drawn only): water, a cliff or a chasm. */
export interface Block {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'water' | 'rock' | 'chasm';
}

/** A bridge over a block (drawn only). */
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

/** A map as written: Blue's left half (gates 0 and 1), everything else mirrored from it. */
interface MapSource {
  id: string;
  name: string;
  blurb: string;
  terrain: Terrain;
  /** Blue's two left gates. */
  gates: [Pt, Pt];
  /** Each of those gates' roads, from the gate to Red's keep. */
  roads: [Pt[], Pt[]];
  /** Blue's left wheat field. */
  field: Pt;
  /** For the whole field (not mirrored). */
  blocks: Block[];
  bridges: Bridge[];
  /** Mirrored four ways (left and right, both ends) unless `whole`. */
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
  /** Each side's four gates, from that side's own left to its right. */
  gates: [Pt[], Pt[]];
  /** Each side's gates' roads, gate to enemy keep. */
  roads: [Pt[][], Pt[][]];
  /** Each side's two wheat fields. */
  fields: [Pt[], Pt[]];
  blocks: Block[];
  bridges: Bridge[];
  zones: Zone[];
  decor: Decor[];
}

const KEEP_Y = 147;
const mx = (p: Pt): Pt => ({ x: W - p.x, y: p.y });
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

const RED_KEEP: Pt = { x: 50, y: H - KEEP_Y };

const SOURCES: MapSource[] = [
  {
    id: 'greenford',
    name: 'Greenford',
    blurb: 'A river with two bridges. Hold the crossings.',
    terrain: 'meadow',
    gates: [
      { x: 14, y: 134 },
      { x: 36, y: 136 },
    ],
    roads: [
      [{ x: 14, y: 134 }, { x: 17, y: 112 }, { x: 25, y: 96 }, { x: 25, y: 64 }, { x: 17, y: 46 }, { x: 14, y: 30 }, { x: 30, y: 16 }, RED_KEEP],
      [{ x: 36, y: 136 }, { x: 33, y: 112 }, { x: 25, y: 96 }, { x: 25, y: 64 }, { x: 33, y: 46 }, { x: 36, y: 28 }, RED_KEEP],
    ],
    field: { x: 10, y: 151 },
    blocks: [{ x: 0, y: 72, w: 100, h: 16, kind: 'water' }],
    bridges: [
      { x: 19, y: 69, w: 12, h: 22 },
      { x: 69, y: 69, w: 12, h: 22 },
    ],
    zones: [],
    decor: [
      ...four<Decor>([
        { x: 5, y: 100, kind: 'tree' },
        { x: 9, y: 93, kind: 'tree' },
        { x: 44, y: 100, kind: 'tree' },
        { x: 48, y: 108, kind: 'bush' },
        { x: 4, y: 122, kind: 'bush' },
        { x: 50, y: 92, kind: 'rock' },
      ]),
    ],
  },
  {
    id: 'crossroads',
    name: 'Crossroads',
    blurb: 'Every road meets in a muddy square. Roads cross to the far gates.',
    terrain: 'meadow',
    gates: [
      { x: 14, y: 134 },
      { x: 36, y: 136 },
    ],
    roads: [
      [{ x: 14, y: 134 }, { x: 18, y: 112 }, { x: 38, y: 92 }, { x: 50, y: 80 }, { x: 62, y: 68 }, { x: 82, y: 48 }, { x: 86, y: 30 }, { x: 70, y: 16 }, RED_KEEP],
      [{ x: 36, y: 136 }, { x: 40, y: 112 }, { x: 50, y: 80 }, { x: 60, y: 48 }, { x: 64, y: 28 }, RED_KEEP],
    ],
    field: { x: 10, y: 151 },
    blocks: [],
    bridges: [],
    zones: [{ x: 50, y: 80, rx: 8, ry: 6, kind: 'mud' }],
    decor: [
      ...four<Decor>([
        { x: 8, y: 92, kind: 'tree' },
        { x: 14, y: 86, kind: 'tree' },
        { x: 6, y: 74, kind: 'tree' },
        { x: 28, y: 76, kind: 'bush' },
        { x: 46, y: 118, kind: 'rock' },
      ]),
      { x: 50, y: 80, kind: 'flag' },
    ],
  },
  {
    id: 'millrun',
    name: 'Millrun',
    blurb: 'A ridge splits the field. The long road is muddy but quiet.',
    terrain: 'autumn',
    gates: [
      { x: 12, y: 134 },
      { x: 34, y: 136 },
    ],
    roads: [
      [{ x: 12, y: 134 }, { x: 6, y: 112 }, { x: 6, y: 48 }, { x: 12, y: 30 }, { x: 30, y: 15 }, RED_KEEP],
      [{ x: 34, y: 136 }, { x: 30, y: 116 }, { x: 34, y: 98 }, { x: 27, y: 80 }, { x: 34, y: 62 }, { x: 30, y: 44 }, { x: 34, y: 26 }, RED_KEEP],
    ],
    field: { x: 10, y: 151 },
    blocks: [{ x: 41, y: 52, w: 18, h: 56, kind: 'rock' }],
    bridges: [],
    zones: [{ x: 6, y: 66, rx: 4, ry: 8, kind: 'mud' }],
    decor: [
      ...four<Decor>([
        { x: 18, y: 104, kind: 'tree' },
        { x: 17, y: 88, kind: 'tree' },
        { x: 18, y: 72, kind: 'tree' },
        { x: 46, y: 120, kind: 'bush' },
      ]),
      { x: 50, y: 80, kind: 'mill' },
    ],
  },
  {
    id: 'frostmere',
    name: 'Frostmere',
    blurb: 'A frozen lake in the middle. Cross the ice slowly, or go round.',
    terrain: 'snow',
    gates: [
      { x: 14, y: 134 },
      { x: 36, y: 136 },
    ],
    roads: [
      [{ x: 14, y: 134 }, { x: 8, y: 112 }, { x: 7, y: 80 }, { x: 8, y: 48 }, { x: 14, y: 30 }, { x: 30, y: 16 }, RED_KEEP],
      [{ x: 36, y: 136 }, { x: 40, y: 112 }, { x: 42, y: 96 }, { x: 42, y: 64 }, { x: 38, y: 44 }, { x: 36, y: 28 }, RED_KEEP],
    ],
    field: { x: 10, y: 151 },
    blocks: [],
    bridges: [],
    zones: [{ x: 50, y: 80, rx: 30, ry: 17, kind: 'ice' }],
    decor: [
      ...four<Decor>([
        { x: 18, y: 104, kind: 'tree' },
        { x: 22, y: 96, kind: 'tree' },
        { x: 4, y: 96, kind: 'tree' },
        { x: 24, y: 118, kind: 'rock' },
        { x: 48, y: 118, kind: 'tree' },
      ]),
    ],
  },
  {
    id: 'twingorge',
    name: 'Twin Gorge',
    blurb: 'Cliffs with two narrow gaps, both trapped with spikes. Roads cross.',
    terrain: 'rock',
    gates: [
      { x: 14, y: 134 },
      { x: 36, y: 136 },
    ],
    roads: [
      [{ x: 14, y: 134 }, { x: 22, y: 112 }, { x: 46, y: 100 }, { x: 68, y: 92 }, { x: 68, y: 68 }, { x: 80, y: 50 }, { x: 86, y: 30 }, { x: 70, y: 16 }, RED_KEEP],
      [{ x: 36, y: 136 }, { x: 34, y: 112 }, { x: 32, y: 92 }, { x: 32, y: 68 }, { x: 36, y: 46 }, { x: 36, y: 28 }, RED_KEEP],
    ],
    field: { x: 10, y: 151 },
    blocks: [
      { x: 0, y: 72, w: 27, h: 16, kind: 'rock' },
      { x: 37, y: 72, w: 26, h: 16, kind: 'rock' },
      { x: 73, y: 72, w: 27, h: 16, kind: 'rock' },
    ],
    bridges: [],
    zones: [{ x: 32, y: 80, rx: 3.5, ry: 3.5, kind: 'spikes' }],
    decor: [
      ...four<Decor>([
        { x: 6, y: 100, kind: 'rock' },
        { x: 12, y: 94, kind: 'bush' },
        { x: 48, y: 112, kind: 'rock' },
        { x: 56, y: 96, kind: 'bush' },
      ]),
    ],
  },
  {
    id: 'emberpass',
    name: 'Ember Pass',
    blurb: 'A chasm with one bridge, spiked in the middle, and slow fords at the edges.',
    terrain: 'autumn',
    gates: [
      { x: 12, y: 134 },
      { x: 36, y: 136 },
    ],
    roads: [
      [{ x: 12, y: 134 }, { x: 5, y: 112 }, { x: 4, y: 80 }, { x: 5, y: 48 }, { x: 12, y: 30 }, { x: 30, y: 15 }, RED_KEEP],
      [{ x: 36, y: 136 }, { x: 44, y: 110 }, { x: 50, y: 94 }, { x: 50, y: 66 }, { x: 56, y: 50 }, { x: 64, y: 28 }, RED_KEEP],
    ],
    field: { x: 10, y: 151 },
    blocks: [{ x: 9, y: 71, w: 82, h: 18, kind: 'chasm' }],
    bridges: [{ x: 44, y: 68, w: 12, h: 24 }],
    zones: [
      { x: 4, y: 80, rx: 5, ry: 9, kind: 'mud' },
      { x: 50, y: 80, rx: 3.5, ry: 3.5, kind: 'spikes' },
    ],
    decor: [
      ...four<Decor>([
        { x: 20, y: 104, kind: 'tree' },
        { x: 28, y: 96, kind: 'tree' },
        { x: 16, y: 120, kind: 'bush' },
        { x: 30, y: 62, kind: 'rock' },
      ]),
    ],
  },
];

export const MAP_IDS = SOURCES.map((s) => s.id);
export type MapId = string;
export const isMapId = (v: unknown): v is MapId => typeof v === 'string' && MAP_IDS.includes(v);

function build(s: MapSource): BattleMap {
  const blueKeep: Pt = { x: 50, y: KEEP_Y };
  const blueGates = [s.gates[0], s.gates[1], mx(s.gates[1]), mx(s.gates[0])];
  const blueRoads = [s.roads[0], s.roads[1], s.roads[1].map(mx), s.roads[0].map(mx)];
  const blueFields = [s.field, mx(s.field)];
  // Zones on a middle line would double up; four() drops copies that land on each other.
  const zones = four(s.zones);
  return {
    id: s.id,
    name: s.name,
    blurb: s.blurb,
    terrain: s.terrain,
    keeps: [blueKeep, turn(blueKeep)],
    gates: [blueGates, blueGates.map(turn)],
    roads: [blueRoads, blueRoads.map((r) => r.map(turn))],
    fields: [blueFields, blueFields.map(turn)],
    blocks: s.blocks,
    bridges: s.bridges,
    zones,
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
