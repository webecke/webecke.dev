/**
 * Sudoku as a puzzle race (docs/quest.md, "Minigames"): everyone gets the same 6×6, Easy
 * or Medium, made from the race's seed by Sudoku's own maker (shared/ninefold.ts). The
 * answer is the filled grid, checked against the puzzle's one answer.
 */
import { SHAPES, makePuzzle, type Puzzle } from '../../ninefold';
import { puzzleRace } from '../kits/race';

const CELLS = SHAPES.mini.n * SHAPES.mini.n;

/** The race's puzzle from its seed: the same on every phone and the server. */
export const sudokuPuzzle = (seed: number): Puzzle => makePuzzle(`quest:${seed}`, 'mini', seed % 2 ? 'medium' : 'easy');

export const sudoku = puzzleRace<Puzzle, number[]>({
  id: 'sudoku',
  name: 'Sudoku Race',
  how: 'Fill the 6×6 so every row, column and box has 1 to 6 once. First to solve it wins.',
  controls: 'Tap a cell, then a number',
  tips: [
    'Start with rows, columns or boxes that are nearly full.',
    'A number that clashes with another in its row, column or box shows red.',
    'Everyone gets the same puzzle. First to solve it wins.',
    'The others place in the order they finish.',
  ],
  runMs: 150_000,
  make: sudokuPuzzle,
  parseAnswer(raw) {
    if (!Array.isArray(raw) || raw.length !== CELLS) return null;
    return raw.every((v) => Number.isInteger(v) && v >= 1 && v <= SHAPES.mini.n) ? (raw as number[]) : null;
  },
  // Its givens are part of its one answer, so a grid that matches the answer keeps them too.
  check: (puzzle, values) => values.every((v, i) => v === puzzle.solution[i]),
});
