import { describe, expect, it } from 'vitest';
import { EMPTY, MARK, PENGUIN, emptyBoard, feelFor } from '../shared/waddle';

describe('what a change feels like', () => {
  const before = emptyBoard(5);
  const withSquare = (cell: number, s: typeof EMPTY) => before.map((x, i) => (i === cell ? s : x));

  it('ticks for a new × or penguin', () => {
    expect(feelFor(before, withSquare(3, MARK), { wrong: 0, solved: false })).toBe('tick');
    expect(feelFor(withSquare(3, MARK), withSquare(3, PENGUIN), { wrong: 0, solved: false })).toBe('tick');
  });

  it('stays quiet when a tap only clears a square, or changes nothing', () => {
    expect(feelFor(withSquare(3, MARK), before, { wrong: 0, solved: false })).toBeNull();
    expect(feelFor(withSquare(3, PENGUIN), before, { wrong: 0, solved: false })).toBeNull();
    expect(feelFor(before, before, { wrong: 0, solved: false })).toBeNull();
  });

  it('buzzes harder for a wrong penguin, even though it left a ×', () => {
    expect(feelFor(before, withSquare(3, MARK), { wrong: 1, solved: false })).toBe('buzz');
  });

  it('celebrates the solving penguin', () => {
    expect(feelFor(before, withSquare(3, PENGUIN), { wrong: 0, solved: true })).toBe('celebrate');
  });
});
