/**
 * Turkey Trot as a score race (docs/quest.md, "Minigames"): everyone runs the same farm
 * from one seed, Fred setting off by himself at GO. One hit and you're out, with no second
 * try. Since the course and Fred's speed are the same for everyone, the furthest run is
 * the one that lasted longest: the last one running wins.
 */
import { MAX_SPEED, UNITS_PER_METRE } from '../../turkeytrot';
import { scoreRace } from '../kits/race';

/** Only a cap: most races end long before, when one player is left. */
export const TURKEYTROT_RUN_MS = 120_000;

/** Fred can't run faster than his top speed, so no run this long can go further (3240 metres). */
export const TURKEYTROT_MAX_SCORE = Math.ceil(((TURKEYTROT_RUN_MS / 1000) * MAX_SPEED) / UNITS_PER_METRE);

export const turkeytrot = scoreRace({
  id: 'turkeytrot',
  name: 'Turkey Trot Race',
  how: 'Fred runs by himself, faster and faster: jump the hay bales and pumpkins, and jump, duck or run under the hawks. One hit and you’re out. The last one running wins.',
  controls: 'Tap to jump (hold for higher), swipe down to duck',
  tips: [
    'Hold to jump higher, tap for a little hop.',
    'Hawks fly at three heights: jump the low ones, duck or jump the middle ones, run under the high ones.',
    'Fred gets faster and faster. Look ahead.',
    'Everyone runs the same farm, so the last one running wins.',
  ],
  runMs: TURKEYTROT_RUN_MS,
  maxScore: TURKEYTROT_MAX_SCORE,
});
