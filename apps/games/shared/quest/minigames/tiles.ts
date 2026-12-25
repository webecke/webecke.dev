/** Tiles as a score race (docs/quest.md, "Minigames"): everyone plays the same keys for 40 seconds. */
import { scoreRace } from '../kits/race';

export const TILES_RUN_MS = 40_000;

export const tiles = scoreRace({
  id: 'tiles',
  name: 'Tiles Race',
  how: 'Tap the dark keys as they come. Miss one and you’re out. The last one playing wins, or the top score at 40 seconds.',
  controls: 'Tap the dark key in each row',
  runMs: TILES_RUN_MS,
  // Far past anything a run this long could score (shared/tiles.ts: a key is worth its level).
  maxScore: 20_000,
});
