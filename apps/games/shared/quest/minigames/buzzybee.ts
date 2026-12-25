/**
 * Buzzy Bee as a score race (docs/quest.md, "Minigames"): everyone flies the same meadow
 * for 40 seconds. Bump into something and you start again at the beginning; every pair of
 * trunks you fly through, on any try, counts.
 */
import { SCROLL_SPEED, TRUNK_GAP_X } from '../../buzzybee';
import { scoreRace } from '../kits/race';

export const BUZZYBEE_RUN_MS = 40_000;

/**
 * The trunks come no faster than the meadow scrolls them past, one every TRUNK_GAP_X /
 * SCROLL_SPEED (1.6) seconds: 25 in 40 seconds. A flawless flight passes 23, as the
 * first is 3 seconds off.
 */
export const BUZZYBEE_MAX_SCORE = Math.ceil((BUZZYBEE_RUN_MS / 1000) * (SCROLL_SPEED / TRUNK_GAP_X));

export const buzzybee = scoreRace({
  id: 'buzzybee',
  name: 'Buzzy Bee Race',
  how: 'Flap through the gaps in the trunks. Bump and you start again. Most trunks in 40 seconds wins.',
  controls: 'Tap anywhere to flap, or Space',
  runMs: BUZZYBEE_RUN_MS,
  maxScore: BUZZYBEE_MAX_SCORE,
});
