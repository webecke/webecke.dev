import { describe, expect, it } from 'vitest';
import { today } from '../shared/boards';
import { dailyRound, levelRound, puzzleFor, sizeForLevel } from '../src/games/waddle/levels';

describe('levels', () => {
  it('grow from 5×5 to 8×8, then mix 8×8 to 11×11 from level 50 (see waddle-levels.test.ts)', () => {
    expect(sizeForLevel(1)).toBe(5);
    expect(sizeForLevel(6)).toBe(6);
    expect(sizeForLevel(16)).toBe(7);
    expect(sizeForLevel(36)).toBe(8);
    expect(sizeForLevel(49)).toBe(8);
    for (const level of [50, 66, 5000]) expect([8, 9, 10, 11]).toContain(sizeForLevel(level));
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
