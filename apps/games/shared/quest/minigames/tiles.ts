/** Tiles as a score race (docs/quest.md, "Minigames"): everyone plays the same keys for 40 seconds, with Tiles' own 3 hearts. */
import { scoreRace } from '../kits/race';

export const TILES_RUN_MS = 40_000;

export const tiles = scoreRace({
  id: 'tiles',
  name: 'Tiles Race',
  how: 'Tap the dark keys as they come, lowest first: tap the Start key to set them going. A wrong tap or a key that gets away costs a heart; out of hearts and you’re out. The last one playing wins, or the top score at 40 seconds.',
  controls: 'Tap the dark key in each row',
  tips: [
    'Tap the lowest dark key first, then work up.',
    'A wrong tap costs a heart, and so does a key that gets away.',
    'The keys speed up. Keep a steady rhythm.',
    'Everyone gets the same keys, so lasting longest is what wins.',
  ],
  runMs: TILES_RUN_MS,
  // Far past anything a run this long could score (shared/tiles.ts: a key is worth its level).
  maxScore: 20_000,
});
