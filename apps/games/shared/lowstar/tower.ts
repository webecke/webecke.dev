/**
 * Lowstar's tower: the first 100 floors, what fights wait on each, how strong the
 * monsters are, and what clearing a floor pays. Later floors are made from the floor
 * number the same way, so every phone gets the same fight, and there is no last floor.
 * After floor 100, strength rises slowly so a grown squad can still win. No React.
 */
import { BOSSES, MONSTERS, REGIONS, type BossDef, type MonsterDef } from './data';

/** The first stretch of floors, kept exactly as they shipped. */
export const FLOOR_COUNT = 100;
export const FIRST_FLOORS = FLOOR_COUNT;
/** The highest floor a link or a save will accept. */
export const MAX_FLOOR = 100_000;
/** How many floors the tower list shows at least, locked ones included. */
export const FLOORS_SHOWN = 24;
/** How many locked floors ahead the list always shows. */
export const FLOORS_AHEAD = 8;

/** A floor number the generator and the pages will accept. */
export const isFloorNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_FLOOR;

/**
 * The last floor number the tower list shows: every floor up through the next one you
 * can play, then locked ones ahead, and at least FLOORS_SHOWN.
 */
export function floorsListed(next: number): number {
  const n = isFloorNumber(next) ? next : 1;
  return Math.min(MAX_FLOOR, Math.max(FLOORS_SHOWN, n + FLOORS_AHEAD));
}

/** A small, fast seeded random number generator (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type FoeSpec = { kind: 'monster'; id: string } | { kind: 'boss'; id: string };

export interface FloorPlan {
  floor: number;
  region: string;
  boss: BossDef | null;
  waves: FoeSpec[][];
}

export const isBossFloor = (floor: number) => floor % 10 === 0;
export const regionOf = (floor: number) => REGIONS[Math.floor((Math.max(1, floor) - 1) / 10) % REGIONS.length]!;
export const bossOf = (floor: number): BossDef | null => (isBossFloor(floor) ? BOSSES[(floor / 10 - 1) % BOSSES.length]! : null);

/** The monsters that live in a region: five of them, from the region's number. */
export function regionMonsters(region: number): MonsterDef[] {
  const rng = makeRng(9001 + region * 7919);
  const pool = [...MONSTERS];
  const out: MonsterDef[] = [];
  // The first region keeps to the gentlest monsters.
  if (region === 0) return [MONSTERS[0], MONSTERS[1], MONSTERS[2], MONSTERS[10]];
  while (out.length < 5) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

/** What waits on a floor. */
export function floorPlan(floor: number): FloorPlan {
  const raw = Math.floor(floor);
  const f = isFloorNumber(raw) ? raw : Math.max(1, Math.min(MAX_FLOOR, Number.isFinite(raw) ? raw : 1));
  const rng = makeRng(1234 + f * 2654435761);
  const region = Math.floor((f - 1) / 10);
  const pool = regionMonsters(region);
  const pick = () => pool[Math.floor(rng() * pool.length)].id;
  const boss = bossOf(f);
  const waveCount = f <= 3 ? 1 : f <= 20 ? 2 : f % 3 === 0 ? 3 : 2;
  const size = () => (f <= 2 ? 2 : f <= 12 ? 2 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 2));
  const waves: FoeSpec[][] = [];
  const normal = boss ? 1 : waveCount;
  for (let w = 0; w < normal; w++) waves.push(Array.from({ length: size() }, () => ({ kind: 'monster', id: pick() })));
  if (boss) waves.push([{ kind: 'monster', id: boss.minions[0] }, { kind: 'boss', id: boss.id }]);
  return { floor: f, region: regionOf(f), boss, waves };
}

/** How much stronger a floor's monsters are than floor 1's. Floors 1 to 100 keep the shipped curve. */
export function foeScale(floor: number): number {
  const n = Math.max(1, Math.floor(floor));
  if (n <= FLOOR_COUNT) {
    const f = n - 1;
    return 1 + 0.115 * f + 0.0011 * f * f;
  }
  const atCap = 1 + 0.115 * (FLOOR_COUNT - 1) + 0.0011 * (FLOOR_COUNT - 1) * (FLOOR_COUNT - 1);
  return atCap + 0.025 * (n - FLOOR_COUNT);
}

/* ---------- What a floor pays ---------- */

export interface Reward {
  gold: number;
  crystals: number;
  shards: number;
}

/** What winning a floor pays. The first win pays much more. */
export function floorReward(floor: number, first: boolean): Reward {
  const gold = Math.round(50 + 20 * floor + 0.6 * floor * floor);
  if (first) {
    return {
      gold: gold * 2,
      crystals: isBossFloor(floor) ? 500 : 80,
      shards: isBossFloor(floor) ? 40 : 5,
    };
  }
  return { gold, crystals: 5, shards: isBossFloor(floor) ? 8 : 1 };
}

/** A lost fight still pays a little gold. */
export const lossReward = (floor: number): Reward => ({ gold: Math.round(floorReward(floor, false).gold * 0.2), crystals: 0, shards: 0 });
