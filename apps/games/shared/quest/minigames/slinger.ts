/**
 * Spell Slinger as a score race (docs/quest.md, "Minigames"): everyone faces the same
 * creatures, wave by wave, for 45 seconds. There's no boon pick: clearing a wave gives you
 * a heart back (if you've lost one), and the next wave comes after the breather.
 */
import { choose, newRun, type SlingerState } from '../../slinger';
import { scoreRace } from '../kits/race';

export const SLINGER_RUN_MS = 45_000;

export const slingerRaceRun = (seed: number): SlingerState => newRun(seed);

/** At a pick: Second wind for everyone. Changes the state, as Spell Slinger's rules do. */
export function slingerSkipPick(s: SlingerState) {
  if (s.phase !== 'boon') return;
  s.offer = ['mend'];
  choose(s, 'mend');
}

/**
 * A bot that casts the moment anything shows, never misses and never tires scores about
 * 3,400 in 45 seconds (tests/quest-races.test.ts).
 */
export const SLINGER_MAX_SCORE = 4_500;

export const slinger = scoreRace({
  id: 'slinger',
  name: 'Slinger Race',
  how: 'Draw the runes the creatures carry to strip them off. Out of hearts and you’re out. The last one standing wins, or the top score at 45 seconds.',
  controls: 'Draw a line, a circle or a V on the field',
  tips: [
    'Creatures carry a stack of runes. Draw the one in front to strip it.',
    'Clear a wave to get a lost heart back.',
    'One rune strips every creature showing it, for more points. Big, clear shapes read best.',
    'If time runs out, the top score wins.',
  ],
  runMs: SLINGER_RUN_MS,
  maxScore: SLINGER_MAX_SCORE,
});
