/**
 * Tiles as a score race (docs/quest.md, "Minigames"): everyone gets the same tiles, for up to
 * 40 seconds, with Tiles' own 3 hearts. A run starts when its player taps Start, so people
 * start at different times: the score is the tiles they've hit, and the most wins, however
 * long anyone lasted (`byScore`). The last one in plays on until they've passed the rest.
 */
import { scoreRace } from '../kits/race';

export const TILES_RUN_MS = 40_000;

/**
 * The board shows only the next few rows and speeds up with each tile, so even tapping every
 * tile the moment it's dealt hits about 215 in 40 seconds (tests/quest-races.test.ts).
 */
export const TILES_MAX_SCORE = 240;

export const tiles = scoreRace({
  id: 'tiles',
  name: 'Tiles Race',
  how: 'Tap the dark tiles as they come, lowest first: tap Start to set them going. A wrong tap or a tile that gets away costs a heart; out of hearts and you’re out. The most tiles wins: if you’re the last one in, keep going until you’ve hit more than anyone else.',
  controls: 'Tap the dark tile in each row',
  tips: [
    'Tap the lowest dark tile first, then work up.',
    'A wrong tap costs a heart, and so does a tile that gets away.',
    'The tiles speed up as you hit them. Keep a steady rhythm.',
    'It’s tiles that count, not time. But don’t wait too long: it all stops at 40 seconds.',
  ],
  runMs: TILES_RUN_MS,
  maxScore: TILES_MAX_SCORE,
  byScore: true,
});
