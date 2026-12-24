/**
 * Star Slice's levels. The first 12 stay as they shipped. Later ones are made from the
 * level number so every phone gets the same sky: more stars, a bit faster, more rocks,
 * with speed, batch and rocks capped so a high level stays playable. There is no last
 * level.
 */

export interface LevelConfig {
  /** 1-based level number. */
  level: number;
  /** How many stars to slice to finish. A moon or comet counts as more than one. */
  target: number;
  /** How many objects can be in the air at once. */
  batch: number;
  /** Launch speed, in field units per second. */
  speed: number;
  /** Chance that a toss is a rock, from 0 to 1. */
  rockChance: number;
}

export const LEVELS: readonly LevelConfig[] = [
  { level: 1, target: 5, batch: 1, speed: 100, rockChance: 0 },
  { level: 2, target: 6, batch: 1, speed: 108, rockChance: 0.08 },
  { level: 3, target: 7, batch: 2, speed: 116, rockChance: 0.12 },
  { level: 4, target: 8, batch: 2, speed: 124, rockChance: 0.16 },
  { level: 5, target: 9, batch: 2, speed: 132, rockChance: 0.2 },
  { level: 6, target: 10, batch: 2, speed: 140, rockChance: 0.22 },
  { level: 7, target: 11, batch: 3, speed: 148, rockChance: 0.26 },
  { level: 8, target: 12, batch: 3, speed: 156, rockChance: 0.28 },
  { level: 9, target: 13, batch: 3, speed: 164, rockChance: 0.32 },
  { level: 10, target: 14, batch: 3, speed: 172, rockChance: 0.34 },
  { level: 11, target: 16, batch: 4, speed: 182, rockChance: 0.38 },
  { level: 12, target: 18, batch: 4, speed: 192, rockChance: 0.4 },
];

/** The first stretch of levels, kept exactly as they shipped. */
export const LEVEL_COUNT = LEVELS.length;
export const FIRST_LEVELS = LEVEL_COUNT;

/** The highest level a link or a save will accept. Levels keep coming up to it. */
export const MAX_LEVEL = 100_000;

/** How many levels the home list shows at least, locked ones included. */
export const LEVELS_SHOWN = 24;
/** How many locked levels ahead the list always shows. */
export const LEVELS_AHEAD = 8;

/** Hearts at the start of every level. */
export const HEARTS = 3;

/** A level number the generator and the pages will accept. */
export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

const later = new Map<number, LevelConfig>();

/** A later level, from its number: a little harder than level 12, then capped. */
function laterLevel(n: number): LevelConfig {
  const hit = later.get(n);
  if (hit) return hit;
  const extra = n - LEVEL_COUNT;
  const cfg: LevelConfig = {
    level: n,
    target: Math.min(28, 18 + Math.floor(extra / 3)),
    batch: extra >= 24 ? 5 : 4,
    speed: Math.min(220, 192 + extra),
    rockChance: Math.min(0.48, 0.4 + extra * 0.0015),
  };
  later.set(n, cfg);
  return cfg;
}

export function levelConfig(level: number): LevelConfig | undefined {
  if (!isLevelNumber(level)) return undefined;
  const found = LEVELS[level - 1];
  if (found?.level === level) return found;
  return laterLevel(level);
}

/**
 * The last level number the home list shows: every level up through the next one you
 * can play, then locked ones ahead, and at least LEVELS_SHOWN. The list grows as you win.
 */
export function levelsListed(next: number): number {
  const n = isLevelNumber(next) ? next : 1;
  return Math.min(MAX_LEVEL, Math.max(LEVELS_SHOWN, n + LEVELS_AHEAD));
}
