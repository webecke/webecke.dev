/**
 * Buzzy Bee as a score race (docs/quest.md, "Minigames"): everyone flies the same meadow,
 * with one life. Bump into something and you're out; the race ends when one bee is left,
 * and places go by trunks (on the same meadow, whoever lasts longer passes more). No clock.
 * From trunk 25 the meadow speeds up and the trunks come closer (`BUZZYBEE_OPTIONS`), so a
 * race doesn't go on for ever; the game's own page never does.
 */
import { RAMP_SPACING, RAMP_SPEED, SCROLL_SPEED, TRUNK_GAP_X, type BeeOptions } from '../../buzzybee';
import { scoreRace } from '../kits/race';

/**
 * It's trunks, not time: it ends when one bee is left. This is only so a round can't go on
 * for ever, and no screen shows it.
 */
export const BUZZYBEE_RUN_MS = 300_000;

/** Every phone and the TV fly the race's meadow with these. */
export const BUZZYBEE_OPTIONS: BeeOptions = { ramp: true };

/**
 * The trunks come no faster than the meadow scrolls them past, one every TRUNK_GAP_X /
 * SCROLL_SPEED (1.6) seconds, and at most RAMP_SPEED / RAMP_SPACING times as often once
 * it's ramped up, so a flight can't pass more than this many by the cap.
 */
export const BUZZYBEE_MAX_SCORE = Math.ceil((BUZZYBEE_RUN_MS / 1000) * ((SCROLL_SPEED * RAMP_SPEED) / (TRUNK_GAP_X * RAMP_SPACING)));

export const buzzybee = scoreRace({
  id: 'buzzybee',
  name: 'Buzzy Bee Race',
  how: 'Flap through the gaps in the trunks. One bump and you’re out. After 25 trunks the meadow speeds up. Most trunks wins: the last bee flying.',
  controls: 'Tap anywhere to flap, or Space',
  tips: [
    'Everyone flies the same meadow, so whoever passes the most trunks lasts longest.',
    'Little taps beat big flaps: aim for the middle of each gap.',
    'Watch for trunk 25. Everything speeds up there, so get ready.',
  ],
  runMs: BUZZYBEE_RUN_MS,
  maxScore: BUZZYBEE_MAX_SCORE,
});
