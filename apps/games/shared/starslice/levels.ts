/**
 * The fixed list of levels. Later ones ask for more stars, toss more at once,
 * throw them faster, and mix in more rocks. Level numbers are 1 through LEVEL_COUNT.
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

export const LEVEL_COUNT = LEVELS.length;

/** Hearts at the start of every level. */
export const HEARTS = 3;

export function levelConfig(level: number): LevelConfig | undefined {
  const found = LEVELS[level - 1];
  return found?.level === level ? found : undefined;
}
