/**
 * Buzzy Bee as a score race (docs/quest.md, "Minigames"): everyone flies the same meadow,
 * with one life. Bump into something and you're out; the race ends when one bee is left,
 * and places go by trunks (on the same meadow, whoever lasts longer passes more). No clock.
 */
import { SCROLL_SPEED, TRUNK_GAP_X } from '../../buzzybee';
import { scoreRace } from '../kits/race';

/**
 * It's trunks, not time: it ends when one bee is left. This is only so a round can't go on
 * for ever, and no screen shows it.
 */
export const BUZZYBEE_RUN_MS = 300_000;

/**
 * The trunks come no faster than the meadow scrolls them past, one every TRUNK_GAP_X /
 * SCROLL_SPEED (1.6) seconds, so a flight can't pass more than this many by the cap.
 */
export const BUZZYBEE_MAX_SCORE = Math.ceil((BUZZYBEE_RUN_MS / 1000) * (SCROLL_SPEED / TRUNK_GAP_X));

export const buzzybee = scoreRace({
  id: 'buzzybee',
  name: 'Buzzy Bee Race',
  how: 'Flap through the gaps in the trunks. One bump and you’re out. Most trunks wins: the last bee flying.',
  controls: 'Tap anywhere to flap, or Space',
  runMs: BUZZYBEE_RUN_MS,
  maxScore: BUZZYBEE_MAX_SCORE,
});
