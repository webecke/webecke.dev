/**
 * Waddles as a puzzle race (docs/quest.md, "Minigames"): everyone gets the same small
 * board. The answer is the penguins' squares, checked against the board the server makes
 * from the same seed.
 */
import { PENGUIN, emptyBoard, isSolved, makePuzzle, type Puzzle, type Square } from '../../waddle';
import { puzzleRace } from '../kits/race';

export const WADDLES_SIZE = 6;

/** The race's board from its seed: the same on every phone and the server. */
export const waddlesPuzzle = (seed: number): Puzzle => makePuzzle(WADDLES_SIZE, seed);

export const waddles = puzzleRace<Puzzle, number[]>({
  id: 'waddles',
  name: 'Waddles Race',
  how: 'One penguin in every row, column and color, none touching. A wrong penguin costs one of 3 lives; lose them all and your board starts over. Super penguin is on. First to solve it wins.',
  controls: 'Tap for ×, double-tap for a penguin, hold for ?',
  tips: [
    'Start with the smallest color. It has the fewest places for its penguin.',
    'Super penguin crosses out every square a new penguin rules out.',
    'Penguins can’t touch, not even corners.',
    'Lose all 3 lives and your board starts over, so be sure before you place.',
  ],
  runMs: 120_000,
  make: waddlesPuzzle,
  parseAnswer(raw) {
    if (!Array.isArray(raw) || raw.length !== WADDLES_SIZE) return null;
    const cells = raw.filter((c): c is number => Number.isInteger(c) && c >= 0 && c < WADDLES_SIZE * WADDLES_SIZE);
    return new Set(cells).size === WADDLES_SIZE ? cells : null;
  },
  check(puzzle, cells) {
    const board: Square[] = emptyBoard(puzzle.size);
    for (const c of cells) board[c] = PENGUIN;
    return isSolved(puzzle, board);
  },
});
