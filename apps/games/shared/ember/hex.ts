/**
 * Emberwild's hex grid (no React): pointy-topped hexes in rows, odd rows shifted half a
 * hex to the right ("odd-r"). A tile is a number, `row * w + col`.
 */

export interface Grid {
  w: number;
  h: number;
}

export const SQ3 = Math.sqrt(3);

export const tileAt = (g: Grid, col: number, row: number) => row * g.w + col;
export const colOf = (g: Grid, t: number) => t % g.w;
export const rowOf = (g: Grid, t: number) => Math.floor(t / g.w);
export const inside = (g: Grid, col: number, row: number) => col >= 0 && col < g.w && row >= 0 && row < g.h;

/** Cube coordinates, for distances. */
function cube(g: Grid, t: number): [number, number, number] {
  const col = colOf(g, t);
  const row = rowOf(g, t);
  const x = col - (row - (row & 1)) / 2;
  const z = row;
  return [x, -x - z, z];
}

/** Steps between two tiles, walking hex to hex. */
export function distance(g: Grid, a: number, b: number): number {
  const [ax, ay, az] = cube(g, a);
  const [bx, by, bz] = cube(g, b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by), Math.abs(az - bz));
}

const EVEN: [number, number][] = [
  [1, 0],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];
const ODD: [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 1],
];

/** The tiles next door, inside the map. */
export function neighbors(g: Grid, t: number): number[] {
  const col = colOf(g, t);
  const row = rowOf(g, t);
  const out: number[] = [];
  for (const [dc, dr] of row & 1 ? ODD : EVEN) {
    if (inside(g, col + dc, row + dr)) out.push(tileAt(g, col + dc, row + dr));
  }
  return out;
}

/** Every tile within `r` steps of `t`, `t` included. */
export function within(g: Grid, t: number, r: number): number[] {
  const out: number[] = [];
  const row = rowOf(g, t);
  const col = colOf(g, t);
  for (let y = Math.max(0, row - r); y <= Math.min(g.h - 1, row + r); y++) {
    for (let x = Math.max(0, col - r - 1); x <= Math.min(g.w - 1, col + r + 1); x++) {
      const u = tileAt(g, x, y);
      if (distance(g, t, u) <= r) out.push(u);
    }
  }
  return out;
}

/** A tile's middle, in hex units (a hex is √3 wide and 2 tall). */
export function center(g: Grid, t: number): { x: number; y: number } {
  const row = rowOf(g, t);
  return { x: SQ3 * (colOf(g, t) + 0.5 * (row & 1)) + SQ3 / 2, y: 1.5 * row + 1 };
}

/** The whole map's size in hex units. */
export function extent(g: Grid): { w: number; h: number } {
  return { w: SQ3 * (g.w + 0.5), h: 1.5 * (g.h - 1) + 2 };
}

/** The tile under a point (hex units), or null off the map. */
export function tileFromPoint(g: Grid, px: number, py: number): number | null {
  const x = px - SQ3 / 2;
  const y = py - 1;
  const q = (SQ3 / 3) * x - y / 3;
  const r = (2 / 3) * y;
  // Round in cube space.
  let rx = Math.round(q);
  let rz = Math.round(r);
  const ry = Math.round(-q - r);
  const dx = Math.abs(rx - q);
  const dy = Math.abs(ry - (-q - r));
  const dz = Math.abs(rz - r);
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (!(dy > dz)) rz = -rx - ry;
  const row = rz;
  const col = rx + (row - (row & 1)) / 2;
  return inside(g, col, row) ? tileAt(g, col, row) : null;
}

/** The six corners of a hex at (0, 0), radius 1, for drawing. */
export const CORNERS: [number, number][] = Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 180) * (60 * i - 30);
  return [Math.cos(a), Math.sin(a)];
});

/** Which corner pair is the edge toward each neighbor direction, in `neighbors`' order. */
export function edgeToward(g: Grid, from: number, to: number): [number, number] | null {
  const a = center(g, from);
  const b = center(g, to);
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  // Edge i joins corners i and i+1, whose middle is at angle 60i.
  const i = (((Math.round(ang / (Math.PI / 3)) % 6) + 6) % 6);
  return [i, (i + 1) % 6];
}

/** A seeded random number generator (mulberry32): the same seed, the same map. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
