import { describe, expect, it } from 'vitest';
import { today } from '../shared/boards';
import { dailyRound, levelRound, puzzleFor, sizeForLevel } from '../src/games/waddle/levels';

describe('levels', () => {
  it('grow from 5×5 to 9×9', () => {
    expect(sizeForLevel(1)).toBe(5);
    expect(sizeForLevel(6)).toBe(6);
    expect(sizeForLevel(16)).toBe(7);
    expect(sizeForLevel(36)).toBe(8);
    expect(sizeForLevel(66)).toBe(9);
    expect(sizeForLevel(5000)).toBe(9);
  });

  it('give everyone the same board for a level or a day', () => {
    expect(puzzleFor(levelRound(12))).toEqual(puzzleFor(levelRound(12)));
    expect(puzzleFor(dailyRound('2026-12-13'))).toEqual(puzzleFor(dailyRound('2026-12-13')));
    expect(puzzleFor(dailyRound('2026-12-13')).regions).not.toEqual(puzzleFor(dailyRound('2026-12-14')).regions);
  });

  it('name the day by the phone’s own date', () => {
    expect(today(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
