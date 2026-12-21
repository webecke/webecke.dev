/**
 * The rounds on the page: a level or today's rush, and its title. Which level each one
 * gets (the recipes) is shared/maki-levels.ts, which the Worker uses too.
 */
import { today } from '../../../shared/boards';
import type { Level } from '../../../shared/maki';
import { makiLevel } from '../../../shared/maki-levels';

export { dailyRecipe, recipeFor } from '../../../shared/maki-levels';

export interface Round {
  /** Where its progress is kept: "level:12" or "daily:2026-12-15". */
  key: string;
  title: string;
  level?: number;
}

export function levelRound(level: number): Round {
  return { key: `level:${level}`, title: `Level ${level}`, level };
}

export function dailyRound(day = today()): Round {
  return { key: `daily:${day}`, title: 'Today’s rush' };
}

const made = new Map<string, Level>();

/** The round's level (made once per page). */
export function levelFor(round: Round): Level {
  let level = made.get(round.key);
  if (!level) {
    level = makiLevel(round.key);
    made.set(round.key, level);
  }
  return level;
}
