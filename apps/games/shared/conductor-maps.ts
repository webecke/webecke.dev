/**
 * Conductor's maps: where the tracks run, what they pass over and under, and their shapes
 * worked out as points. No React. The rules are in shared/conductor.ts.
 *
 * A track is a smooth curve through a few points, from one edge of the map to another. Two
 * tracks that cross are a crossing, where trains can meet, unless there's a **bridge**: then
 * one goes over the other and both are safe. A **hill** has the tracks run through it in a
 * tunnel (only a picture: trains inside are drawn faintly, and no crossing is ever inside one).
 *
 * tests/conductor.test.ts checks every map: no crossing too near where trains come in, none at a
 * sharp angle, no two tracks brushing past each other, no bend too tight, and a bot that plays it.
 */
import { CONDUCTOR_MAPS, type ConductorMap } from './arcade';

export const WORLD_W = 360;
export const WORLD_H = 480;

export interface Point {
  x: number;
  y: number;
}

type XY = readonly [number, number];

interface Line {
  through: readonly XY[];
  /** How many trains must be across before it opens. */
  opensAt: number;
}

interface Bridge {
  /** Which track goes over, and which under. They're the same for a track that loops over itself. */
  over: number;
  under: number;
  near: XY;
}

export interface MapInfo {
  id: ConductorMap;
  name: string;
  /** One line for its card. */
  blurb: string;
  /** How hard its tracks are, 1 to 3. */
  level: 1 | 2 | 3;
  lines: readonly Line[];
  bridges: readonly Bridge[];
  /** Hills with tunnels: middle, half width and half height. */
  hills: readonly (readonly [number, number, number, number])[];
  /** Ponds, bays and streams, only to look at: circles along each, [x, y, radius]. */
  water: readonly (readonly [number, number, number])[];
}

export const MAPS: Record<ConductorMap, MapInfo> = {
  meadow: {
    id: 'meadow',
    name: 'Clover Meadow',
    blurb: 'Gentle bends and room to think.',
    level: 1,
    lines: [
      { through: [[0, 140], [100, 134], [230, 150], [360, 146]], opensAt: 0 },
      { through: [[110, 0], [125, 130], [100, 290], [120, 480]], opensAt: 0 },
      { through: [[0, 330], [110, 342], [240, 318], [360, 335]], opensAt: 0 },
      { through: [[250, 0], [238, 160], [260, 320], [242, 480]], opensAt: 0 },
      { through: [[0, 425], [90, 335], [180, 248], [270, 158], [360, 66]], opensAt: 6 },
      { through: [[0, 245], [120, 238], [240, 236], [360, 245]], opensAt: 14 },
      { through: [[312, 0], [306, 200], [318, 340], [308, 480]], opensAt: 26 },
    ],
    bridges: [],
    hills: [],
    water: [[176, 396, 22], [194, 406, 18], [164, 410, 15]],
  },
  mesa: {
    id: 'mesa',
    name: 'Red Mesa',
    blurb: 'Tunnels through the rock. Mind what’s inside.',
    level: 2,
    lines: [
      { through: [[0, 112], [110, 106], [215, 158], [360, 142]], opensAt: 0 },
      { through: [[70, 0], [70, 130], [165, 265], [185, 480]], opensAt: 0 },
      { through: [[0, 378], [110, 364], [240, 380], [360, 356]], opensAt: 0 },
      { through: [[280, 0], [285, 150], [258, 300], [282, 480]], opensAt: 0 },
      { through: [[0, 250], [130, 222], [260, 242], [360, 232]], opensAt: 6 },
      { through: [[180, 0], [175, 120], [70, 300], [75, 480]], opensAt: 14 },
      { through: [[0, 430], [180, 434], [360, 420]], opensAt: 24 },
      { through: [[0, 50], [180, 54], [360, 60]], opensAt: 36 },
    ],
    bridges: [],
    hills: [[174, 308, 44, 28], [264, 308, 34, 28]],
    water: [],
  },
  harbor: {
    id: 'harbor',
    name: 'Horseshoe Harbor',
    blurb: 'Two lines turn back the way they came, with a bridge between.',
    level: 2,
    lines: [
      { through: [[70, 0], [70, 170], [110, 265], [180, 295], [250, 265], [290, 170], [290, 0]], opensAt: 0 },
      { through: [[0, 100], [180, 110], [360, 95]], opensAt: 0 },
      { through: [[180, 0], [182, 140], [178, 300], [180, 480]], opensAt: 0 },
      { through: [[0, 200], [130, 190], [230, 205], [360, 190]], opensAt: 0 },
      { through: [[70, 480], [80, 404], [130, 366], [180, 357], [230, 366], [280, 404], [290, 480]], opensAt: 6 },
      { through: [[0, 425], [180, 430], [360, 420]], opensAt: 14 },
      { through: [[125, 0], [127, 180], [122, 330], [125, 480]], opensAt: 24 },
      { through: [[235, 0], [233, 180], [238, 330], [235, 480]], opensAt: 36 },
    ],
    bridges: [{ over: 2, under: 0, near: [179, 295] }],
    hills: [],
    water: [[10, 300, 44], [44, 318, 34], [350, 300, 44], [316, 318, 34]],
  },
  spiral: {
    id: 'spiral',
    name: 'Spiral Peak',
    blurb: 'A line that climbs in a loop, right over itself.',
    level: 2,
    lines: [
      { through: [[0, 350], [100, 348], [200, 325], [246, 250], [208, 170], [130, 165], [85, 235], [100, 330], [110, 480]], opensAt: 0 },
      { through: [[0, 85], [180, 95], [360, 75]], opensAt: 0 },
      { through: [[290, 0], [296, 180], [288, 330], [292, 480]], opensAt: 0 },
      { through: [[170, 0], [165, 160], [180, 330], [205, 480]], opensAt: 0 },
      { through: [[0, 425], [150, 415], [360, 420]], opensAt: 6 },
      { through: [[0, 190], [90, 215], [250, 230], [360, 160]], opensAt: 14 },
      { through: [[48, 0], [46, 200], [48, 330], [50, 480]], opensAt: 24 },
      { through: [[0, 272], [90, 280], [180, 286], [360, 270]], opensAt: 36 },
    ],
    bridges: [{ over: 0, under: 0, near: [102, 347] }],
    hills: [],
    water: [],
  },
  central: {
    id: 'central',
    name: 'Grand Central',
    blurb: 'Every line in the city, all at once.',
    level: 3,
    lines: [
      { through: [[0, 130], [360, 130]], opensAt: 0 },
      { through: [[90, 0], [90, 480]], opensAt: 0 },
      { through: [[0, 350], [360, 350]], opensAt: 0 },
      { through: [[270, 0], [270, 480]], opensAt: 0 },
      { through: [[0, 55], [90, 80], [180, 240], [270, 400], [360, 425]], opensAt: 0 },
      { through: [[360, 55], [270, 80], [180, 240], [90, 400], [0, 425]], opensAt: 8 },
      { through: [[0, 235], [90, 258], [180, 304], [270, 258], [360, 235]], opensAt: 16 },
      { through: [[42, 0], [42, 480]], opensAt: 26 },
      { through: [[318, 0], [318, 480]], opensAt: 38 },
    ],
    bridges: [{ over: 5, under: 4, near: [180, 240] }],
    hills: [],
    water: [],
  },
};

export const MAP_LIST = CONDUCTOR_MAPS.map((id) => MAPS[id]);

/** Points along a track are this far apart. */
const SPACING = 3;

/** A track worked out: evenly spaced points from where trains come in, and which way it's going at each. */
export interface Path {
  length: number;
  points: Point[];
  dirs: Point[];
}

/** A smooth curve through the points (Catmull–Rom), cut into evenly spaced ones. */
function curve(through: readonly XY[]): Path {
  const fine: Point[] = [];
  const at = (i: number): XY => {
    // Past an end, carry straight on.
    if (i < 0) return [2 * through[0]![0] - through[1]![0], 2 * through[0]![1] - through[1]![1]];
    const n = through.length;
    if (i >= n) return [2 * through[n - 1]![0] - through[n - 2]![0], 2 * through[n - 1]![1] - through[n - 2]![1]];
    return through[i]!;
  };
  for (let i = 0; i < through.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // By the square root of the distances, so uneven points don't make kinks.
    const gap = (p: XY, q: XY) => Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1]));
    const [ab, bc, cd] = [gap(a, b), gap(b, c), gap(c, d)];
    const axis = (k: 0 | 1, t: number) => {
      const m1 = bc * ((b[k] - a[k]) / ab - (c[k] - a[k]) / (ab + bc)) + c[k] - b[k];
      const m2 = bc * ((d[k] - c[k]) / cd - (d[k] - b[k]) / (bc + cd)) + c[k] - b[k];
      return (2 * t ** 3 - 3 * t ** 2 + 1) * b[k] + (t ** 3 - 2 * t ** 2 + t) * m1 + (-2 * t ** 3 + 3 * t ** 2) * c[k] + (t ** 3 - t ** 2) * m2;
    };
    for (let k = 0; k < 100; k++) fine.push({ x: axis(0, k / 100), y: axis(1, k / 100) });
  }
  const last = through[through.length - 1]!;
  fine.push({ x: last[0], y: last[1] });

  let length = 0;
  for (let i = 1; i < fine.length; i++) length += Math.hypot(fine[i]!.x - fine[i - 1]!.x, fine[i]!.y - fine[i - 1]!.y);
  const n = Math.round(length / SPACING);
  const points: Point[] = [fine[0]!];
  let [i, gone] = [1, 0];
  for (let k = 1; k < n; k++) {
    const want = (length * k) / n;
    for (;;) {
      const [p, q] = [fine[i - 1]!, fine[i]!];
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (gone + d >= want) {
        const f = (want - gone) / d;
        points.push({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f });
        break;
      }
      gone += d;
      i += 1;
    }
  }
  points.push(fine[fine.length - 1]!);
  const dirs = points.map((_, j) => {
    const [p, q] = [points[Math.max(0, j - 1)]!, points[Math.min(points.length - 1, j + 1)]!];
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    return { x: (q.x - p.x) / d, y: (q.y - p.y) / d };
  });
  return { length, points, dirs };
}

const paths = new Map<string, Path>();

/** A map's track, run from its first point or (flipped) from its last. Worked out once. */
export function pathOf(map: ConductorMap, track: number, flipped: boolean): Path {
  const key = `${map}:${track}:${flipped}`;
  let p = paths.get(key);
  if (!p) {
    const through = MAPS[map].lines[track]!.through;
    paths.set(key, (p = curve(flipped ? [...through].reverse() : through)));
  }
  return p;
}

/** The place `d` along a track. Before the start and past the end it carries straight on. */
export function pointAt(p: Path, d: number): Point {
  const n = p.points.length - 1;
  const f = (d / p.length) * n;
  if (f <= 0 || f >= n) {
    const [end, dir, by] = f <= 0 ? [p.points[0]!, p.dirs[0]!, d] : [p.points[n]!, p.dirs[n]!, d - p.length];
    return { x: end.x + dir.x * by, y: end.y + dir.y * by };
  }
  const i = Math.floor(f);
  const [a, b] = [p.points[i]!, p.points[i + 1]!];
  return { x: a.x + (b.x - a.x) * (f - i), y: a.y + (b.y - a.y) * (f - i) };
}

/** Which way a track is going `d` along it. */
export function dirAt(p: Path, d: number): Point {
  const n = p.points.length - 1;
  return p.dirs[Math.max(0, Math.min(n, Math.round((d / p.length) * n)))]!;
}

/** Where two tracks cross: how far along each, where, and the angle between them in degrees (up to 90). */
export interface Cross {
  a: number;
  b: number;
  at: Point;
  angle: number;
}

/** Every place two tracks cross, or one crosses itself (pass the same path twice). */
export function crossings(p: Path, q: Path): Cross[] {
  const out: Cross[] = [];
  const [np, nq] = [p.points.length - 1, q.points.length - 1];
  for (let i = 0; i < np; i++) {
    for (let j = p === q ? i + 2 : 0; j < nq; j++) {
      const [a, b, c, d] = [p.points[i]!, p.points[i + 1]!, q.points[j]!, q.points[j + 1]!];
      if (Math.abs(a.x - c.x) > 8 || Math.abs(a.y - c.y) > 8) continue;
      const det = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
      if (Math.abs(det) < 1e-9) continue;
      const f = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / det;
      const g = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / det;
      if (f < 0 || f >= 1 || g < 0 || g >= 1) continue;
      const [u, v] = [p.dirs[i]!, q.dirs[j]!];
      out.push({ a: ((i + f) / np) * p.length, b: ((j + g) / nq) * q.length, at: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, angle: (Math.asin(Math.min(1, Math.abs(u.x * v.y - u.y * v.x))) * 180) / Math.PI });
    }
  }
  return out;
}

/** Half the length of a bridge, along the track that goes over. */
export const DECK = 42;

/** A bridge on a run's tracks: how far along the track that goes over its middle is. */
export interface Deck {
  over: number;
  under: number;
  d: number;
}

const decks = new Map<string, Deck[]>();

/** A map's bridges, for the way each track runs. */
export function decksOf(map: ConductorMap, flips: readonly boolean[]): Deck[] {
  const key = `${map}:${flips.map(Number).join('')}`;
  let out = decks.get(key);
  if (!out) {
    out = MAPS[map].bridges.map(({ over, under, near }) => {
      const p = pathOf(map, over, flips[over]!);
      const found = crossings(p, pathOf(map, under, flips[under]!)).sort((x, y) => Math.hypot(x.at.x - near[0], x.at.y - near[1]) - Math.hypot(y.at.x - near[0], y.at.y - near[1]))[0]!;
      // A loop goes over on the end drawn second, whichever way the trains run.
      return { over, under, d: over === under && !flips[over] ? found.b : found.a };
    });
    decks.set(key, out);
  }
  return out;
}
