/**
 * Star Slice as a score race (docs/quest.md, "Minigames"): everyone gets the same sky, one
 * level's, for 40 seconds. It doesn't stop at the level's target: every star sliced counts
 * (a comet 2, a moon 3), and running out of hearts ends your run.
 */
import { scoreRace } from '../kits/race';

export const STARSLICE_RUN_MS = 40_000;
/** Two in the air at once, quick, with a rock in every five or so: busy for 40 seconds, not mean. */
export const STARSLICE_LEVEL = 6;
export const STARSLICE_OPTIONS = { endless: true, steadySky: true } as const;

/**
 * A toss comes at most once a gap (just under a second at this level), so 40 seconds
 * tosses at most 42, and slicing all of them, comets and moons too, is 54.
 */
export const STARSLICE_MAX_SCORE = 60;

export const starslice = scoreRace({
  id: 'starslice',
  name: 'Star Slice Race',
  how: 'Slice the stars, not the rocks, and don’t let any fall. Out of hearts and you’re out. The last one slicing wins, or the most stars at 40 seconds.',
  controls: 'Swipe across a star, or tap it',
  runMs: STARSLICE_RUN_MS,
  maxScore: STARSLICE_MAX_SCORE,
});
