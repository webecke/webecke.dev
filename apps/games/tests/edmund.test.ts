// The Edmund rule (src/games/waddle/edmund.ts): who gets the asterisk button.
import { describe, expect, it } from 'vitest';
import { goesByEdmund } from '../src/games/waddle/edmund';
import { EMPTY, PENGUIN, answerCells, isSolved } from '../shared/waddle';
import { puzzleFor, levelRound } from '../src/games/waddle/levels';

describe('the Edmund rule', () => {
  it('goes by first name, in any case', () => {
    expect(goesByEdmund('Edmund Example')).toBe(true);
    expect(goesByEdmund('  edmund')).toBe(true);
    expect(goesByEdmund('EDMUND')).toBe(true);
  });

  it('isn’t for anyone else, or nobody signed in', () => {
    for (const name of ['Sam Edmund', 'Edmunds', 'Ed', '', null, undefined]) expect(goesByEdmund(name), String(name)).toBe(false);
  });

  it('marks exactly the squares of the answer', () => {
    const puzzle = puzzleFor(levelRound(12));
    const stars = answerCells(puzzle);
    expect(stars.size).toBe(puzzle.size);
    const board = Array.from({ length: puzzle.size * puzzle.size }, (_, i) => (stars.has(i) ? PENGUIN : EMPTY));
    expect(isSolved(puzzle, board)).toBe(true);
  });
});
