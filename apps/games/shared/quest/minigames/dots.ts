/**
 * Dots and Boxes as a speed duel (docs/quest.md, "Minigames"): its own rules on a 3×3 board,
 * 3 seconds a line. Closing a box still means going again (its rules keep the move), and
 * 9 boxes can't split evenly, so there's always a winner.
 */
import { dots as rules } from '../../dots';
import { speedDuel } from '../kits/duel';

/** Boxes along each side: smaller than its own page's boards, for a quick game. */
export const DOTS_SIZE = 3;

export const dots = speedDuel({
  id: 'dots',
  name: 'Speed Dots',
  how: 'Close a box and go again. Most of the 9 boxes wins. 3 seconds a line!',
  controls: 'Tap between two dots to draw a line',
  tips: [
    'Run out of time and a careless line is drawn for you.',
    'Never draw the third side of a box. You hand it to them.',
    'Close a box and you go again. Chain them!',
    'In a round, everyone pairs up at once. All the winners share first place.',
  ],
  halves: {
    how: 'You play someone on the other side: close a box and go again, and most of the 9 boxes wins. The side that wins the most boards wins.',
    tips: [
      'Run out of time and a careless move is played for you.',
      'Never draw the third side of a box. You hand it to them.',
      'With uneven sides, the computer plays for anyone the smaller side is missing.',
      'Level on boards? The side that got there first wins.',
    ],
  },
  rules,
  options: { size: DOTS_SIZE, clock: 0 },
  // 24 lines at 3 seconds each, and a little over.
  maxMs: 80_000,
});
