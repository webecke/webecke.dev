/**
 * Emberwild's maps (no React): land and sea, terrain, resources, where each tribe starts
 * and the villages to claim, all from a seed. The same seed and tribes make the same map.
 */
import type { Resource, Terrain } from './data';
import { distance, neighbors, rng, within, type Grid } from './hex';

export interface MapTile {
  t: Terrain;
  res: Resource | null;
  village: boolean;
}

export interface MapPlan extends Grid {
  tiles: MapTile[];
  /** Each tribe's first city, in tribe order. */
  starts: number[];
}

/** The map's width and height for a number of tribes (2 to 4). */
export function sizeFor(tribes: number): number {
  return tribes <= 2 ? 11 : tribes === 3 ? 13 : 15;
}

export function makeMap(seed: number, tribes: number): MapPlan {
  // A few tries, in case one comes out lopsided; the first good one is the map.
  for (let attempt = 0; attempt < 20; attempt++) {
    const plan = tryMap(seed + attempt * 7919, tribes);
    if (plan) return plan;
  }
  return tryMap(seed, tribes, true)!;
}

function tryMap(seed: number, tribes: number, force = false): MapPlan | null {
  const n = sizeFor(tribes);
  const g: Grid = { w: n, h: n };
  const rand = rng(seed);
  const count = n * n;
  const mid = { c: (n - 1) / 2, r: (n - 1) / 2 };

  // Where the tribes start: spread round a ring, each turned a little.
  const turn = rand() * Math.PI * 2;
  const starts: number[] = [];
  for (let i = 0; i < tribes; i++) {
    const a = turn + (i * Math.PI * 2) / tribes + (rand() - 0.5) * 0.4;
    const rad = (n - 1) * 0.34;
    const c = Math.round(mid.c + Math.cos(a) * rad);
    const r = Math.round(mid.r + Math.sin(a) * rad);
    starts.push(Math.min(n - 2, Math.max(1, r)) * n + Math.min(n - 2, Math.max(1, c)));
  }

  // Height: noise, smoothed, raised near the starts so every tribe has land around it.
  let height = Array.from({ length: count }, () => rand());
  for (let pass = 0; pass < 3; pass++) {
    height = height.map((v, t) => {
      const near = neighbors(g, t);
      return (v + near.reduce((s, u) => s + height[u]!, 0)) / (near.length + 1);
    });
  }
  height = height.map((v, t) => {
    const nearStart = Math.min(...starts.map((s) => distance(g, s, t)));
    const edge = Math.min(t % n, Math.floor(t / n), n - 1 - (t % n), n - 1 - Math.floor(t / n));
    return v + (nearStart <= 2 ? 0.35 : nearStart <= 3 ? 0.12 : 0) - (edge === 0 ? 0.12 : 0);
  });
  const sorted = [...height].sort((a, b) => a - b);
  const seaLevel = sorted[Math.floor(count * 0.4)]!;

  const tiles: MapTile[] = height.map((v) => ({ t: v > seaLevel ? 'field' : 'deep', res: null, village: false }));
  // Water next to land is shallow.
  for (let t = 0; t < count; t++) {
    if (tiles[t]!.t === 'deep' && neighbors(g, t).some((u) => tiles[u]!.t !== 'deep' && tiles[u]!.t !== 'shallow')) tiles[t]!.t = 'shallow';
  }
  // Land: forests, hills and mountains, never on a start or right next to one (mountains).
  for (let t = 0; t < count; t++) {
    const tile = tiles[t]!;
    if (tile.t !== 'field') continue;
    const d = Math.min(...starts.map((s) => distance(g, s, t)));
    if (d === 0) continue;
    const roll = rand();
    if (roll < 0.25) tile.t = 'forest';
    else if (roll < 0.4) tile.t = 'hill';
    else if (roll < 0.48 && d >= 2) tile.t = 'mountain';
  }

  // Villages: on land (not mountains), at least 2 from a start and from each other.
  const land = (t: number) => tiles[t]!.t !== 'shallow' && tiles[t]!.t !== 'deep' && tiles[t]!.t !== 'mountain';
  const villages: number[] = [];
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const wanted = Math.round(count / 11);
  for (const t of order) {
    if (villages.length >= wanted) break;
    if (!land(t)) continue;
    if (starts.some((s) => distance(g, s, t) < 3)) continue;
    if (villages.some((v) => distance(g, v, t) < 3)) continue;
    villages.push(t);
  }
  // Each tribe wants a village of its own within reach.
  for (const s of starts) {
    if (villages.some((v) => distance(g, s, v) <= 4)) continue;
    const spot = within(g, s, 4).find((t) => land(t) && distance(g, s, t) >= 3 && !villages.some((v) => distance(g, v, t) < 2) && !starts.some((o) => distance(g, o, t) < 3));
    if (spot === undefined) {
      if (!force) return null;
    } else villages.push(spot);
  }
  for (const v of villages) tiles[v]!.village = true;
  for (const s of starts) tiles[s]!.t = 'field';

  // Resources: berries and grain on fields, deer in forests, ore in hills, fish in shallows.
  const busy = new Set([...starts, ...villages]);
  for (let t = 0; t < count; t++) {
    if (busy.has(t)) continue;
    const tile = tiles[t]!;
    const roll = rand();
    if (tile.t === 'field') tile.res = roll < 0.2 ? 'fruit' : roll < 0.32 ? 'crop' : null;
    else if (tile.t === 'forest') tile.res = roll < 0.32 ? 'game' : null;
    else if (tile.t === 'hill') tile.res = roll < 0.4 ? 'ore' : null;
    else if (tile.t === 'shallow') tile.res = roll < 0.3 ? 'fish' : null;
  }
  // Every start gets two berry bushes and a deer next door, so the first turns have something to do.
  for (const s of starts) {
    const ring = neighbors(g, s).filter((t) => !busy.has(t));
    const fruits = ring.filter((t) => tiles[t]!.res === 'fruit').length;
    for (const t of ring.filter((u) => tiles[u]!.t !== 'shallow' && tiles[u]!.t !== 'deep' && tiles[u]!.res !== 'fruit').slice(0, Math.max(0, 2 - fruits))) {
      tiles[t] = { t: 'field', res: 'fruit', village: false };
    }
    if (!ring.some((t) => tiles[t]!.res === 'game')) {
      const spot = ring.find((t) => tiles[t]!.t !== 'shallow' && tiles[t]!.t !== 'deep' && !tiles[t]!.res);
      if (spot !== undefined) tiles[spot] = { t: 'forest', res: 'game', village: false };
    }
    // No mountain right next to a city: it would block the way out.
    for (const t of ring) if (tiles[t]!.t === 'mountain') tiles[t]!.t = 'hill';
  }

  // Every start must reach every other on foot or across shallows, so nobody is cut off by sea.
  if (!force && !connected(g, tiles, starts)) return null;
  return { ...g, tiles, starts };
}

/** Can each start reach the first by land, mountains or shallows (not open sea)? */
function connected(g: Grid, tiles: MapTile[], starts: number[]): boolean {
  const seen = new Set([starts[0]!]);
  const queue = [starts[0]!];
  while (queue.length) {
    const t = queue.shift()!;
    for (const u of neighbors(g, t)) {
      if (seen.has(u) || tiles[u]!.t === 'deep') continue;
      seen.add(u);
      queue.push(u);
    }
  }
  return starts.every((s) => seen.has(s));
}
