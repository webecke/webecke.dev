/**
 * How a piece moves on a Quest board, as plain math in map units (no React): where along
 * the drawn way between two spaces it is, the shape of one hop (a crouch, an arc through the
 * air, a squash on landing), a slide back down the trail or across the map, and where pieces
 * sharing a space stand. `usePlayback` says which leg a piece is on and how far; the TV's
 * board draws it with these.
 */
import { MAP_W, type MapId, type QuestMap } from '../../../../shared/quest/map';
import { HOP_MS, slideMs } from '../../../../shared/quest/rules';
import { legPoint, trailLegs, type TrailLeg, type XY } from './geometry';

/** Whether a map draws the way between spaces as curves (`trailLegs`) or straight (Star Station's corridors). */
const CURVED: Record<MapId, boolean> = { mountain: true, isles: true, station: false };

const legsByMap = new WeakMap<QuestMap, Map<string, TrailLeg>>();
function legsOf(map: QuestMap): Map<string, TrailLeg> {
  let m = legsByMap.get(map);
  if (!m) {
    m = new Map(trailLegs(map).map((l) => [`${l.from}>${l.to}`, l]));
    legsByMap.set(map, m);
  }
  return m;
}

/** Whether the board draws a way between two spaces, either way round. */
export function joined(map: QuestMap, a: number, b: number): boolean {
  return !!(map.spaces[a]?.next.includes(b) || map.spaces[b]?.next.includes(a));
}

/**
 * The point `t` (0 to 1) of the way from space `a` to space `b`, along the way as the board
 * draws it: the trail's curve, followed backwards when going back, or a straight corridor.
 * Two spaces with no way between them: the straight line.
 */
export function wayPoint(map: QuestMap, a: number, b: number, t: number): XY {
  const p = map.spaces[a];
  const q = map.spaces[b];
  if (!p || !q) return { x: 0, y: 0 };
  if (CURVED[map.id]) {
    const legs = legsOf(map);
    const on = legs.get(`${a}>${b}`);
    if (on) return legPoint(on, t);
    const back = legs.get(`${b}>${a}`);
    if (back) return legPoint(back, 1 - t);
  }
  return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
}

/** About how long the way from `a` to `b` is, in map units. */
export function wayLength(map: QuestMap, a: number, b: number): number {
  let len = 0;
  let last = wayPoint(map, a, b, 0);
  for (let i = 1; i <= 12; i++) {
    const p = wayPoint(map, a, b, i / 12);
    len += Math.hypot(p.x - last.x, p.y - last.y);
    last = p;
  }
  return len;
}

const smooth = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** A value through keyframes `[at, value]` (at from 0 to 1, in order), eased between each. */
export function keyed(keys: readonly (readonly [number, number])[], u: number): number {
  if (u <= keys[0]![0]) return keys[0]![1];
  for (let i = 1; i < keys.length; i++) {
    const [a, va] = keys[i - 1]!;
    const [b, vb] = keys[i]!;
    if (u <= b) return va + (vb - va) * smooth((u - a) / (b - a || 1));
  }
  return keys.at(-1)![1];
}

/** How a piece is drawn on top of where it stands: lifted, squashed or stretched, leaning. */
export interface Pose {
  /** How far it's lifted off the ground, in map units (its shadow stays down). */
  lift: number;
  /** Its width and height, 1 as it stands; scaled about its base. */
  sx: number;
  sy: number;
  /** How far it leans, in degrees (clockwise), about its base. */
  tilt: number;
}

export const STANDING: Pose = { lift: 0, sx: 1, sy: 1, tilt: 0 };

/**
 * One hop, `u` from 0 (standing on the space it's leaving) to 1 (standing on the next):
 * it crouches (to `AIR[0]`), leaps, flies along an arc (to `AIR[1]`), and lands with a
 * squash that springs back. Between two hops it's on the ground for a moment, so each one
 * reads from across the room.
 */
export const AIR: readonly [number, number] = [0.15, 0.85];

/** How far along the way a hop is at `u`: still at the start while crouched, there once landed. */
export function hopAlong(u: number): number {
  const s = clamp01((u - AIR[0]) / (AIR[1] - AIR[0]));
  // Nearly steady across, easing a little at each end.
  return s * 0.6 + smooth(s) * 0.4;
}

// Height (as a share of the hop's height is the arc; these are the squash and the lean).
const SY: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.13, 0.8], // crouch
  [0.22, 1.14], // spring up, stretched
  [0.5, 1], // the top of the arc
  [0.8, 1.07], // falling, stretched a little
  [0.85, 1.05], // touch down
  [0.9, 0.78], // squash
  [0.96, 1.04],
  [1, 1],
];
const TILT: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.13, -4], // leans back to push off
  [0.3, 10], // leans into the leap
  [0.75, 3],
  [0.88, -3], // rocks back as it lands
  [1, 0],
];

/**
 * A hop's pose at `u` (0 to 1) over a way `len` map units long, heading `dir` across the
 * map (−1 left, 1 right, between for a way that's mostly up or down).
 */
export function hopPose(u: number, len: number, dir: number, ceiling = Infinity): Pose {
  const s = clamp01((u - AIR[0]) / (AIR[1] - AIR[0]));
  const height = Math.min(84, 46 + len * 0.16, ceiling);
  const sy = keyed(SY, u);
  return { lift: 4 * height * s * (1 - s), sy, sx: 1 / Math.sqrt(sy), tilt: keyed(TILT, u) * dir };
}

/**
 * A slide's pose, `prog` (0 to 1) through the whole slide, heading `dir` across the map.
 * Back along the trail it crouches a little, leans back and wobbles, more in the middle
 * where it's fastest; blown across the map by a gust (`blown`, `dist` units) it floats up
 * in a high arc, tumbling.
 */
export function slidePose(prog: number, dir: number, blown: boolean, dist: number, ceiling = Infinity): Pose {
  const t = clamp01(prog);
  if (blown) {
    const height = Math.min(260, 90 + dist * 0.2, ceiling);
    return { lift: 4 * height * t * (1 - t), sx: 1, sy: 1, tilt: 22 * Math.sin(2 * Math.PI * t) * (dir < 0 ? -1 : 1) };
  }
  const fast = Math.sin(Math.PI * t);
  return { lift: 0, sx: 1 + 0.06 * fast, sy: 1 - 0.06 * fast, tilt: (-9 * dir + 2.5 * Math.sin(t * Math.PI * 10)) * fast };
}

/** How a slide's progress (0 to 1 of its time) goes along its way: eased in and out. */
export const slideAlong = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * Where each of `n` pieces sharing a space stands, as offsets from its middle: one in the
 * middle, up to 4 side by side (staggered a little), more in two rows. A space near the
 * map's side keeps them on the map (`x` is the space's own).
 */
export function slotOffsets(n: number, x = MAP_W / 2): XY[] {
  if (n < 2) return [{ x: 0, y: 0 }];
  const cols = n > 4 ? Math.ceil(n / 2) : n;
  return Array.from({ length: n }, (_, k) => {
    const row = Math.floor(k / cols);
    const col = k % cols;
    const gx = x + (col - (cols - 1) / 2) * 44 + row * 22;
    return { x: Math.min(MAP_W - 70, Math.max(60, gx)) - x, y: row * 34 - (n > 4 ? 20 : (k % 2) * -16 + 6) };
  });
}

/**
 * Where the Box's foot is when it waits at a space, on every map: on the tile, a touch high,
 * so a goat standing on the middle covers its near corner rather than floating up its side.
 */
export function boxFoot(map: QuestMap, space: number): XY {
  const s = map.spaces[space]!;
  return { x: s.x, y: s.y - 4 };
}

/**
 * Who stands where on each space, in the order they got there: `here` says which space each
 * piece stands on now (or null, in the air), and `before` is the last order. A piece keeps
 * its place among those already there; a newcomer stands last.
 */
export function arrange(before: Map<number, number[]>, here: (number | null)[]): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const [space, list] of before) {
    const kept = list.filter((i) => here[i] === space);
    if (kept.length) out.set(space, kept);
  }
  here.forEach((space, i) => {
    if (space === null) return;
    const list = out.get(space) ?? [];
    if (!list.includes(i)) list.push(i);
    out.set(space, list);
  });
  return out;
}

/**
 * How high a piece may fly between spaces as high up the map as `y` and `y2` (map units),
 * so its head stays on the board: the camera never shows past the map's top. A piece is
 * about `HEAD` tall; near the top it still makes a little hop.
 */
export const HEAD = 96;
export function ceilingAt(y: number, y2: number): number {
  return Math.max(18, Math.min(y, y2) - HEAD);
}

/** Where `usePlayback` says a piece is (its `GoatAt`): a space, or partway between two. */
export interface PieceAt {
  from: number;
  to: number;
  t: number;
  stop?: boolean;
  slide?: number;
  blown?: boolean;
}

/** Which space a piece counts as standing on, for making room: where it stands, or where it's about to. */
export function standsOn(at: PieceAt): number | null {
  if (at.t >= 1) return at.to;
  return at.stop ? at.to : null;
}

/** A piece in the TV's drawing order: the ground under it, and where `usePlayback` says it is. */
export interface Drawn {
  y: number;
  at: PieceAt;
}

/**
 * Where the Box on `space` goes in the pieces' drawing order (`pieces`, back to front by the
 * ground under them): the index of the first one drawn over it. Whoever stands on its space
 * covers it, and so does a piece hopping onto, over or off it; a piece on another space is
 * in front only if it's lower on the map.
 */
export function boxLayer(map: QuestMap, space: number, pieces: readonly Drawn[]): number {
  const y = map.spaces[space]!.y;
  const i = pieces.findIndex((p) => p.y > y || p.at.to === space || (p.at.t < 1 && p.at.from === space));
  return i < 0 ? pieces.length : i;
}

/**
 * How a move plays on the TV: a walk (a hop a space) or a slide, and how long it takes at
 * normal speed. The rules give it this long and a moment more (`showMs`); a test checks
 * the two agree. A game from before slides were marked counts any leg that isn't a step on.
 */
export function movePlan(map: QuestMap, e: { path: number[]; slide?: true; blown?: true }): { slide: boolean; ms: number } {
  const legs = Math.max(0, e.path.length - 1);
  const slide = !!e.slide || e.path.some((s, i) => i > 0 && !map.spaces[e.path[i - 1]!]?.next.includes(s));
  return { slide, ms: slide ? slideMs(legs) : legs * HOP_MS };
}
