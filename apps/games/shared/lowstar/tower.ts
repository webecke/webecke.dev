/**
 * Lowstar's tower: 100 floors, what fights wait on each, how strong the monsters are, and
 * what clearing a floor pays. Every floor is made from its number, so it's the same for
 * everyone, every time. No React.
 */
import { BOSSES, MONSTERS, REGIONS, type BossDef, type MonsterDef } from './data';

export const FLOOR_COUNT = 100;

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
export const regionOf = (floor: number) => REGIONS[Math.min(REGIONS.length - 1, Math.floor((floor - 1) / 10))];
export const bossOf = (floor: number): BossDef | null => (isBossFloor(floor) ? BOSSES[floor / 10 - 1] : null);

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
  const f = Math.max(1, Math.min(FLOOR_COUNT, Math.floor(floor)));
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
  return { floor: f, region: REGIONS[Math.min(REGIONS.length - 1, region)], boss, waves };
}

/** How much stronger a floor's monsters are than floor 1's. */
export function foeScale(floor: number): number {
  const f = floor - 1;
  return 1 + 0.115 * f + 0.0011 * f * f;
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
