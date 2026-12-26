/**
 * Star Slice as a score race (docs/quest.md, "Minigames"): everyone gets the same sky, and
 * it's sudden death. One heart: a rock sliced or a star dropped and you're out. The sky
 * starts like level 4 and climbs a level every few seconds (`ramp`), throwing faster, more
 * at once, more rocks, and closer together, so even a sharp slicer goes down in a minute or
 * so. The last one slicing wins; it's stars, not time, so the TV shows no clock.
 */
import { scoreRace } from '../kits/race';

/** Only a cap: the sky gets too busy long before. */
export const STARSLICE_RUN_MS = 120_000;
/** Two in the air, gentle, with a rock now and then: the first seconds are a warm-up. */
export const STARSLICE_LEVEL = 4;
/** Seconds for the sky to climb a level. */
export const STARSLICE_RAMP_S = 4;
export const STARSLICE_OPTIONS = { endless: true, steadySky: true, hearts: 1, ramp: STARSLICE_RAMP_S } as const;

/**
 * A toss comes at most once a gap, and a ramping sky's gaps never drop under 0.16 seconds
 * (0.32 at the busiest level, halved), so the cap's 120 seconds toss at most 750, and
 * slicing all of them, comets and moons too, is under 1100.
 */
export const STARSLICE_MAX_SCORE = 1100;

export const starslice = scoreRace({
  id: 'starslice',
  name: 'Star Slice Race',
  how: 'Slice the stars, not the rocks, and don’t let any fall: one slip and you’re out. The sky gets faster and busier. The last one slicing wins.',
  controls: 'Swipe across a star, or tap it',
  tips: [
    'One rock sliced, or one star dropped, and you’re out.',
    'The sky gets faster every few seconds. Stay calm.',
    'Short swipes are safer. Long ones can catch a rock.',
    'Everyone gets the same sky. The last one slicing wins.',
  ],
  runMs: STARSLICE_RUN_MS,
  maxScore: STARSLICE_MAX_SCORE,
});
