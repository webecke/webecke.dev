/**
 * Which level each round gets. A level comes from its name ("level:12", "daily:2026-12-15"),
 * so it's the same for everyone. Changing a recipe here (or how shared/maki.ts deals)
 * changes levels people have already played: don't, unless the owner asks.
 */
import { today } from '../../../shared/boards';
import { makeLevel, type Level, type Recipe, type Shape } from '../../../shared/maki';
import { seedFrom, seededRandom } from '../../../shared/waddle';

export interface Round {
  /** Where its progress is kept: "level:12" or "daily:2026-12-15". */
  key: string;
  title: string;
  level?: number;
}

/**
 * Levels grow as you go: 3 kinds of sushi to start, all 8 from level 28; two spare boxes,
 * then sometimes one from level 16; the belt holds 6, then 5 from level 6, 4 from 15, and
 * sometimes only 3 from level 30. Level 1's boxes all start partly full (none empty); then
 * they start full, with the spare ones empty, until level 5, and any way after that. The belt
 * is an oval for the first three levels, then each new shape gets a level of its own, and
 * after that any shape at all.
 */
export function recipeFor(level: number): Recipe {
  const rand = seededRandom(seedFrom(`recipe:${level}`));
  const kinds = level <= 2 ? 3 : level <= 5 ? 4 : level <= 10 ? 5 : level <= 17 ? 6 : level <= 27 ? 7 : 8;
  const spare = level >= 16 && rand() < Math.min(0.5, (level - 10) / 40) ? 1 : 2;
  const capacity = level < 6 ? 6 : level < 15 ? 5 : level >= 30 && rand() < 0.3 ? 3 : 4;
  const r = rand();
  // Level 1 starts every box partly full, so there's room everywhere and no empty box to work around.
  const spread = level === 1 ? 'spread' : level < 5 ? 'full' : r < 0.6 ? 'full' : r < 0.85 ? 'mixed' : 'spread';
  const shape: Shape = level <= 3 ? 'oval' : level === 4 ? 'sides' : level === 5 ? 'shelves' : level === 6 ? 'island' : anyShape(rand());
  return { kinds, spare, capacity, spread, shape };
}

/** A shape for a number from 0 to 1: the oval most often. */
function anyShape(r: number): Shape {
  return r < 0.35 ? 'oval' : r < 0.6 ? 'sides' : r < 0.8 ? 'shelves' : 'island';
}

/** Today's: 7 kinds, two spare boxes, a belt of 4, the boxes and the belt laid out any way. */
export function dailyRecipe(day: string): Recipe {
  const rand = seededRandom(seedFrom(`recipe:${day}`));
  const r = rand();
  return { kinds: 7, spare: 2, capacity: 4, spread: r < 0.5 ? 'full' : r < 0.8 ? 'mixed' : 'spread', shape: anyShape(rand()) };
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
    const recipe = round.level !== undefined ? recipeFor(round.level) : dailyRecipe(round.key.slice('daily:'.length));
    level = makeLevel(recipe, round.key);
    made.set(round.key, level);
  }
  return level;
}
