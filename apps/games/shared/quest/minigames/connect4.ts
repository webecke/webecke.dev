/** Connect 4 as a speed duel (docs/quest.md, "Minigames"): its own rules, 3 seconds a move. */
import { connect4 as rules } from '../../connect4';
import { speedDuel } from '../kits/duel';

export const connect4 = speedDuel({
  id: 'connect4',
  name: 'Speed Connect 4',
  how: 'Line up four before they do. You get 3 seconds a move!',
  controls: 'Tap a column to drop your disc',
  tips: [
    'Run out of time and a careless move is played for you, so keep tapping.',
    'In a round, everyone pairs up at once. All the winners share first place, then draws, then the rest.',
    'Middle columns make the most lines. Start there.',
    'Before you drop, check if they have three in a row.',
  ],
  halves: {
    how: 'You play someone on the other side: line up four before they do, 3 seconds a move. The side that wins the most boards wins.',
    tips: [
      'Run out of time and a careless move is played for you.',
      'Before you drop, check if they have three in a row.',
      'With uneven sides, the computer plays for anyone the smaller side is missing.',
      'Level on boards? The side that got there first wins. A drawn board counts for neither.',
    ],
  },
  rules,
  options: { clock: 0 },
  // 42 drops at 3 seconds each, and a little over.
  maxMs: 150_000,
});
