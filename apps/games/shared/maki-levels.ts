/**
 * Which level each Maki Loop round gets, for the page and the Worker (which replays a
 * clear to check it before it goes on a leaderboard). A level comes from its name
 * ("level:12", "daily:2026-12-15"), so it's the same for everyone. Changing a recipe here
 * (or how shared/maki.ts deals) changes levels people have already played, and the
 * leaderboards' times with them: don't, unless the owner asks.
 */
import { isDay } from './boards';
import { makeLevel, type Level, type Recipe, type Shape } from './maki';
import { seedFrom, seededRandom } from './waddle';

/**
 * Levels grow as you go, with one spare box each, like Loop Master's: 3 kinds of sushi to
 * start, all 8 from level 28. Seats on the belt are the room to work with, so they're few:
 * 4 for the first four levels, then 3, and from level 20 sometimes only 2. The island's
 * long loop gets one more, so a seat still comes by often. Level 1's boxes all start
 * partly full (none empty); then they start full, with the spare one empty, until level 5,
 * and any way after that. The belt is an oval for the first three levels, then each new
 * shape gets a level of its own, and after that any shape at all.
 */
export function recipeFor(level: number): Recipe {
  const rand = seededRandom(seedFrom(`recipe:${level}`));
  const kinds = level <= 2 ? 3 : level <= 5 ? 4 : level <= 10 ? 5 : level <= 17 ? 6 : level <= 27 ? 7 : 8;
  const seats = level <= 4 ? 4 : level < 20 ? 3 : rand() < 0.35 ? 2 : 3;
  const r = rand();
  // Level 1 starts every box partly full, so there's room everywhere and no empty box to work around.
  const spread = level === 1 ? 'spread' : level < 5 ? 'full' : r < 0.6 ? 'full' : r < 0.85 ? 'mixed' : 'spread';
  const shape: Shape = level <= 3 ? 'oval' : level === 4 ? 'sides' : level === 5 ? 'shelves' : level === 6 ? 'island' : anyShape(rand());
  return { kinds, spare: 1, capacity: seats + (shape === 'island' ? 1 : 0), spread, shape };
}

/** A shape for a number from 0 to 1: the oval most often. */
function anyShape(r: number): Shape {
  return r < 0.35 ? 'oval' : r < 0.6 ? 'sides' : r < 0.8 ? 'shelves' : 'island';
}

/** Today's: 7 kinds, one spare box, 3 seats (4 round the island), laid out any way. */
export function dailyRecipe(day: string): Recipe {
  const rand = seededRandom(seedFrom(`recipe:${day}`));
  const r = rand();
  const spread = r < 0.5 ? 'full' : r < 0.8 ? 'mixed' : 'spread';
  const shape = anyShape(rand());
  return { kinds: 7, spare: 1, capacity: shape === 'island' ? 4 : 3, spread, shape };
}

/** A round's name, "level:12" (1 to 99999, the levels a link opens) or "daily:2026-12-15", read back; null if it's neither. */
export function parseMakiRound(key: unknown): { level: number } | { day: string } | null {
  if (typeof key !== 'string') return null;
  const level = key.match(/^level:([1-9]\d{0,4})$/);
  if (level) return { level: Number(level[1]) };
  const day = key.startsWith('daily:') ? key.slice('daily:'.length) : null;
  return day !== null && isDay(day) ? { day } : null;
}

/** The level a round's name stands for. Every round of that name gets the same one. */
export function makiLevel(key: string): Level {
  const round = parseMakiRound(key);
  if (!round) throw new Error(`Not a Maki Loop round: ${key}`);
  return makeLevel('level' in round ? recipeFor(round.level) : dailyRecipe(round.day), key);
}
