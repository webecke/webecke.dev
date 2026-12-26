/**
 * Parry as a score race (docs/quest.md, "Minigames"): everyone faces the same attackers,
 * on the same beat, for 40 seconds. There's no boon pick: every 20 parries you get a
 * heart back (if you've lost one), then the breather, as in Parry.
 */
import { choose, newRun, type ParryState } from '../../parry';
import { scoreRace } from '../kits/race';

export const PARRY_RUN_MS = 40_000;

export const parryRaceRun = (seed: number): ParryState => newRun(seed);

/** At a pick: Second wind for everyone. Changes the state, as Parry's rules do. */
export function parrySkipPick(s: ParryState) {
  if (s.phase !== 'boon') return;
  s.offer = ['mend'];
  choose(s, 'mend');
}

/**
 * Every attacker parried perfectly, the combo never broken, scores at most 4,600 in 40
 * seconds (tests/quest-races.test.ts plays that run on many seeds).
 */
export const PARRY_MAX_SCORE = 5_000;

export const parry = scoreRace({
  id: 'parry',
  name: 'Parry Race',
  how: 'Block each attacker just as it reaches you. Out of hearts and you’re out. The last one standing wins, or the top score at 40 seconds.',
  controls: 'Tap the side it comes from, or the arrow keys',
  tips: [
    'Tap when the attacker is right on you, not before.',
    'Every 20 parries gives a lost heart back.',
    'Everyone faces the same attackers. The last one standing wins.',
    'If time runs out, the top score wins.',
  ],
  runMs: PARRY_RUN_MS,
  maxScore: PARRY_MAX_SCORE,
});
