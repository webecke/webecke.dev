/**
 * Where things are on a Quest board, in map units: a space's middle, and the trail's
 * curves between spaces. No React.
 */
import type { QuestMap } from '../../../../shared/quest/map';

export interface XY {
  x: number;
  y: number;
}

/** The middle of a space, in map units (where its tile and pieces are drawn). */
export function spaceXY(map: QuestMap, id: number): XY {
  const s = map.spaces[id];
  return s ? { x: s.x, y: s.y } : { x: 0, y: 0 };
}

export interface TrailLeg {
  from: number;
  to: number;
  /** An SVG path from one space's middle to the next's, as a smooth curve. */
  d: string;
  /** On a fork's short, steep way (drawn rockier). */
  steep: boolean;
  /** The curve's four points: from, two controls, to. */
  curve: [XY, XY, XY, XY];
}

const r = (n: number) => Math.round(n * 10) / 10;

/** The spaces that lead to each space. */
function befores(map: QuestMap): number[][] {
  const out: number[][] = map.spaces.map(() => []);
  for (const s of map.spaces) for (const n of s.next) out[n]?.push(s.id);
  return out;
}

function mean(map: QuestMap, ids: number[]): XY | null {
  if (ids.length === 0) return null;
  let x = 0;
  let y = 0;
  for (const id of ids) ((x += map.spaces[id].x), (y += map.spaces[id].y));
  return { x: x / ids.length, y: y / ids.length };
}

/**
 * The legs on each fork's steep way (`next[0]`): from the fork to where it meets the
 * trail again, the first space with more than one way in.
 */
export function steepLegs(map: QuestMap): Set<string> {
  const ins = befores(map);
  const legs = new Set<string>();
  for (const s of map.spaces) {
    if (s.kind !== 'fork' || s.next.length < 2) continue;
    let from = s.id;
    let at = s.next[0];
    for (let guard = 0; guard < map.spaces.length; guard++) {
      legs.add(`${from}>${at}`);
      if (ins[at].length > 1 || map.spaces[at].next.length !== 1) break;
      from = at;
      at = map.spaces[at].next[0];
    }
  }
  return legs;
}

/**
 * Every leg of the trail, as a Catmull-Rom curve through the spaces: each leg leaves a
 * space heading on from where the trail came, so forks split and ways join smoothly.
 */
export function trailLegs(map: QuestMap): TrailLeg[] {
  const ins = befores(map);
  const steep = steepLegs(map);
  const legs: TrailLeg[] = [];
  for (const a of map.spaces) {
    for (const to of a.next) {
      const b = map.spaces[to];
      const before = mean(map, ins[a.id]) ?? a;
      const after = mean(map, b.next) ?? b;
      // Tangents, a third of the way: (b − before) / 2 at a, (after − a) / 2 at b.
      const c1 = { x: a.x + (b.x - before.x) / 6, y: a.y + (b.y - before.y) / 6 };
      const c2 = { x: b.x - (after.x - a.x) / 6, y: b.y - (after.y - a.y) / 6 };
      legs.push({
        from: a.id,
        to,
        d: `M${r(a.x)} ${r(a.y)}C${r(c1.x)} ${r(c1.y)} ${r(c2.x)} ${r(c2.y)} ${r(b.x)} ${r(b.y)}`,
        steep: steep.has(`${a.id}>${to}`),
        curve: [{ x: a.x, y: a.y }, c1, c2, { x: b.x, y: b.y }],
      });
    }
  }
  return legs;
}

/** A point `t` (0 to 1) along a leg's curve. */
export function legPoint(leg: TrailLeg, t: number): XY {
  const [p0, p1, p2, p3] = leg.curve;
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

/** Points along the whole trail, about `every` units apart (for keeping scenery off it). */
export function trailPoints(map: QuestMap, every = 12): XY[] {
  const out: XY[] = [];
  for (const leg of trailLegs(map)) {
    const [p0, , , p3] = leg.curve;
    const n = Math.max(2, Math.ceil(Math.hypot(p3.x - p0.x, p3.y - p0.y) / every));
    for (let i = 0; i <= n; i++) out.push(legPoint(leg, i / n));
  }
  return out;
}
