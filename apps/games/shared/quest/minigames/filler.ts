/**
 * Filler as a speed duel (docs/quest.md, "Minigames"): its own rules on a small 7×7 board,
 * 3 seconds a color. 49 tiles can't split evenly, so a full board never ties (6×6 tied
 * about one game in ten). Its own page deals only its two big boards, so this deals the
 * small one itself, with Filler's own deal; everything after that is Filler's.
 */
import { deal, filler as fillerRules, newGame, opening, type Options } from '../../filler';
import { speedDuel } from '../kits/duel';

export const FILLER_SIZE = { cols: 7, rows: 7 };

const OPTIONS: Options = { clock: 0, size: 'regular' };

/** Filler's rules, dealing the small board. */
export const fillerSmall: typeof fillerRules = {
  ...fillerRules,
  start(_seats, options, ctx) {
    const game = newGame(options, ctx.rand, ctx.now);
    const dealt = deal(FILLER_SIZE, ctx.rand);
    return { ...game, ...opening(FILLER_SIZE, dealt), dealt };
  },
};

export const filler = speedDuel({
  id: 'filler',
  name: 'Speed Filler',
  how: 'Take the tiles touching yours by picking their color. Own more than half to win. 3 seconds a pick!',
  controls: 'Tap a color',
  tips: [
    'You start in a corner, and so do they. Grow toward the middle.',
    'Pick the color that takes the most tiles, or the one they need next.',
    'Run out of time and a careless pick is made for you.',
    'In a round, everyone pairs up at once. All the winners share first place.',
  ],
  halves: {
    how: 'You play someone on the other side: take tiles by picking their color, and own more than half to win. The side that wins the most boards wins.',
    tips: [
      'Run out of time and a careless move is played for you.',
      'Pick the color that takes the most tiles, or the one they need next.',
      'With uneven sides, the computer plays for anyone the smaller side is missing.',
      'Level on boards? The side that got there first wins. A drawn board counts for neither.',
    ],
  },
  rules: fillerSmall,
  options: OPTIONS,
  // A game here takes about 25 picks; 40 at 3 seconds each is past nearly all of them.
  maxMs: 120_000,
});
