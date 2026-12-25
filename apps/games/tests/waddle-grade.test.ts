import { describe, expect, it } from 'vitest';
import { makePuzzle, seedFrom, solve, type Puzzle } from '../shared/waddle';
import { BASICS, COUNTING, GUESSING, SHAPES, WHAT_IF, attempt, grade, type Grade } from '../shared/waddle-grade';

const answer = (p: Puzzle) => p.solution.map((col, row) => row * p.size + col);

/** Boards of a few sizes, to grade. */
function boards(count: number): Puzzle[] {
  const out: Puzzle[] = [];
  for (const size of [6, 8, 9, 10]) for (let i = 0; i < count; i++) out.push(makePuzzle(size, seedFrom(`grade:${size}:${i}`)));
  return out;
}

describe('the grader', () => {
  const sample = boards(25);

  it('never rules out a square of the answer, whichever tiers it may use', () => {
    for (const p of sample) {
      for (const upTo of [BASICS, SHAPES, COUNTING, WHAT_IF] as Grade[]) {
        const a = attempt(p, upTo);
        const right = new Set(answer(p));
        // Every penguin it put down is the answer's, and every answer square not yet
        // filled is still open.
        for (const c of a.penguins) expect(right.has(c)).toBe(true);
        for (const c of right) expect(a.penguins.includes(c) || a.open.includes(c)).toBe(true);
      }
    }
  });

  it('gives each board the tier it needs: one tier less gets stuck', () => {
    const seen = new Set<Grade>();
    for (const p of sample) {
      const g = grade(p);
      seen.add(g);
      expect(g).not.toBe(GUESSING);
      expect(attempt(p, g).solved).toBe(true);
      if (g > BASICS) expect(attempt(p, (g - 1) as Grade).solved).toBe(false);
    }
    // The sample covers every tier, so each one is checked above.
    expect([...seen].sort()).toEqual([BASICS, SHAPES, COUNTING, WHAT_IF]);
  });

  it('says a board with more than one answer needs guessing', () => {
    // A board where every floe is a whole column has many answers: no reasoning picks one.
    const size = 6;
    const regions = Array.from({ length: size * size }, (_, i) => i % size);
    expect(solve(size, regions, 2)).toHaveLength(2);
    const p: Puzzle = { size, regions, solution: solve(size, regions, 1)[0]! };
    expect(grade(p)).toBe(GUESSING);
  });

  it('grades the same board the same way every time', () => {
    const p = makePuzzle(10, seedFrom('grade:again'));
    expect(grade(p)).toBe(grade(p));
  });
});
