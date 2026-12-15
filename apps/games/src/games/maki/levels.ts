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
 * Levels grow as you go, with one spare box each, like Loop Master's: 3 kinds of sushi to
 * start, all 8 from level 28. The belt has 8 seats to start, then 7 from level 4, 6 from 9,
 * 5 from 15, and from level 25 sometimes only 4. Level 2 starts with two pieces already
 * riding, and from level 3 some levels start with one or two. Level 1's boxes all start
 * partly full (none empty); then they start full, with the spare one empty, until level 5,
 * and any way after that. The belt is an oval for the first three levels, then each new
 * shape gets a level of its own, and after that any shape at all.
 */
export function recipeFor(level: number): Recipe {
  const rand = seededRandom(seedFrom(`recipe:${level}`));
  const kinds = level <= 2 ? 3 : level <= 5 ? 4 : level <= 10 ? 5 : level <= 17 ? 6 : level <= 27 ? 7 : 8;
  const capacity = level <= 3 ? 8 : level <= 8 ? 7 : level <= 14 ? 6 : level <= 24 ? 5 : rand() < 0.4 ? 4 : 5;
  const riding = level === 1 ? 0 : level === 2 ? 2 : rand() < 0.4 ? 1 + Math.floor(rand() * 2) : 0;
  const r = rand();
  // Level 1 starts every box partly full, so there's room everywhere and no empty box to work around.
  const spread = level === 1 ? 'spread' : level < 5 ? 'full' : r < 0.6 ? 'full' : r < 0.85 ? 'mixed' : 'spread';
  const shape: Shape = level <= 3 ? 'oval' : level === 4 ? 'sides' : level === 5 ? 'shelves' : level === 6 ? 'island' : anyShape(rand());
  return { kinds, spare: 1, capacity, spread, shape, riding };
}

/** A shape for a number from 0 to 1: the oval most often. */
function anyShape(r: number): Shape {
  return r < 0.35 ? 'oval' : r < 0.6 ? 'sides' : r < 0.8 ? 'shelves' : 'island';
}

/** Today's: 7 kinds, one spare box, 5 seats, maybe a piece or two riding, laid out any way. */
export function dailyRecipe(day: string): Recipe {
  const rand = seededRandom(seedFrom(`recipe:${day}`));
  const r = rand();
  const spread = r < 0.5 ? 'full' : r < 0.8 ? 'mixed' : 'spread';
  return { kinds: 7, spare: 1, capacity: 5, spread, shape: anyShape(rand()), riding: Math.floor(rand() * 3) };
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
