// Ninefold's rules: making puzzles (one answer, the right difficulty, the same from the
// same seed), solving them by reasoning, hints, clashes, stars, and the account save.
import { describe, expect, it } from 'vitest';
import {
  DIFFICULTIES,
  SHAPES,
  clashes,
  countSolutions,
  dailyDifficulty,
  dailyPuzzle,
  doneUnits,
  freshKey,
  grade,
  hintCell,
  levelPuzzle,
  levelRecipe,
  makePuzzle,
  parseFreshKey,
  reason,
  solve,
  starsFor,
  type Size,
} from '../shared/ninefold';
import { cleanProgress, emptyProgress, mergeProgress, withFinish, withSolve } from '../shared/ninefold-save';

const grid = (s: string) => [...s].map((ch) => (ch === '.' ? 0 : Number(ch)));
const valid = (cells: number[], size: Size) => {
  const { n, br, bc } = SHAPES[size];
  const ok = (list: number[]) => new Set(list).size === n && list.every((d) => d >= 1 && d <= n);
  for (let k = 0; k < n; k++) {
    if (!ok(cells.slice(k * n, k * n + n))) return false;
    if (!ok(cells.filter((_, i) => i % n === k))) return false;
  }
  for (let b = 0; b < n; b++) {
    const r0 = Math.floor(b / (n / bc)) * br;
    const c0 = (b % (n / bc)) * bc;
    if (!ok(cells.filter((_, i) => Math.floor(i / n) >= r0 && Math.floor(i / n) < r0 + br && i % n >= c0 && i % n < c0 + bc))) return false;
  }
  return true;
};

describe('making puzzles', () => {
  for (const size of ['mini', 'classic'] as Size[])
    for (const difficulty of DIFFICULTIES[size])
      it(`makes ${size} ${difficulty} puzzles with exactly one answer`, () => {
        for (let k = 0; k < 4; k++) {
          const p = makePuzzle(`t:${k}`, size, difficulty);
          expect(p.givens).toHaveLength(SHAPES[size].n ** 2);
          expect(valid(p.solution, size)).toBe(true);
          expect(p.givens.every((d, i) => d === 0 || d === p.solution[i])).toBe(true);
          expect(countSolutions(p.givens, p.shape)).toBe(1);
          // Solvable by reasoning, never by guessing, and to the same answer.
          const r = reason(p.givens, p.shape);
          expect(r.level).toBeLessThanOrEqual(3);
          expect(r.values).toEqual(p.solution);
        }
      });

  it('makes harder ones show fewer numbers and need harder steps', () => {
    const shown = (size: Size, d: Parameters<typeof makePuzzle>[2]) => makePuzzle('t:steps', size, d).givens.filter(Boolean).length;
    expect(shown('classic', 'easy')).toBeGreaterThan(shown('classic', 'medium'));
    expect(shown('classic', 'medium')).toBeGreaterThan(shown('classic', 'hard'));
    expect(shown('classic', 'hard')).toBeGreaterThanOrEqual(shown('classic', 'expert'));
    expect(shown('mini', 'easy')).toBeGreaterThan(shown('mini', 'hard'));
    expect(grade(makePuzzle('t:steps', 'classic', 'easy').givens, SHAPES.classic)).toBe(1);
    for (let k = 0; k < 3; k++) expect(grade(makePuzzle(`t:hard:${k}`, 'classic', 'hard').givens, SHAPES.classic)).toBe(2);
  });

  it('makes the same puzzle from the same seed, and another from another', () => {
    expect(levelPuzzle(12)).toEqual(levelPuzzle(12));
    expect(dailyPuzzle('2026-12-24').givens).toEqual(dailyPuzzle('2026-12-24').givens);
    expect(dailyPuzzle('2026-12-24').givens).not.toEqual(dailyPuzzle('2026-12-25').givens);
  });

  it('steps the levels up from minis to expert 9×9s', () => {
    expect(levelRecipe(1)).toEqual({ size: 'mini', difficulty: 'easy' });
    expect(levelRecipe(5)).toEqual({ size: 'mini', difficulty: 'hard' });
    expect(levelRecipe(6)).toEqual({ size: 'classic', difficulty: 'easy' });
    expect(levelRecipe(30)).toEqual({ size: 'classic', difficulty: 'hard' });
    expect(levelRecipe(5000)).toEqual({ size: 'classic', difficulty: 'expert' });
  });

  it('makes the week harder each day: Monday easy, Sunday expert', () => {
    expect(dailyDifficulty('2026-12-21')).toBe('easy'); // a Monday
    expect(dailyDifficulty('2026-12-25')).toBe('hard'); // a Friday
    expect(dailyDifficulty('2026-12-27')).toBe('expert'); // a Sunday
  });

  it('names quick and classic puzzles by size and difficulty', () => {
    const key = freshKey('mini', 'hard', () => 0.5);
    expect(key).toMatch(/^quick:hard:[0-9a-z]{6}$/);
    expect(parseFreshKey(key)).toEqual({ size: 'mini', difficulty: 'hard' });
    expect(parseFreshKey('classic:expert:abc123')).toEqual({ size: 'classic', difficulty: 'expert' });
    expect(parseFreshKey('quick:expert:abc123')).toBeNull();
    expect(parseFreshKey('level:3')).toBeNull();
  });
});

describe('solving', () => {
  const EASY = grid('53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79');

  it('solves a known puzzle and counts its answers', () => {
    const answer = solve(EASY, SHAPES.classic)!;
    expect(valid(answer, 'classic')).toBe(true);
    expect(countSolutions(EASY, SHAPES.classic)).toBe(1);
    expect(countSolutions(new Array(81).fill(0), SHAPES.classic, 5)).toBe(5);
    expect(solve(new Array(81).fill(0), SHAPES.classic)).toBeNull();
  });

  it('grades by the hardest step needed', () => {
    expect(grade(EASY, SHAPES.classic)).toBe(1);
    // A puzzle known to need an X-wing.
    expect(grade(grid('1.....569492.561.8.561.924...964.8.1.64.1....218.356.4.4.5...169.5.614.2621.....5'), SHAPES.classic)).toBe(3);
    // One far past these steps.
    expect(grade(grid('1....7.9..3..2...8..96..5....53..9...1..8...26....4...3......1..4......7..7...3..'), SHAPES.classic)).toBe(4);
  });

  it('finds clashes in rows, columns and boxes', () => {
    const v = new Array(36).fill(0);
    v[0] = 3;
    v[4] = 3; // same row
    v[7] = 5;
    v[13] = 5; // same box (and column)
    expect([...clashes(v, SHAPES.mini)].sort((a, b) => a - b)).toEqual([0, 4, 7, 13]);
  });

  it('says which units are finished', () => {
    const p = makePuzzle('t:units', 'mini', 'easy');
    const v = p.solution.slice();
    expect(doneUnits(v, p.solution, p.shape)).toHaveLength(18);
    v[0] = 0;
    expect(doneUnits(v, p.solution, p.shape)).toHaveLength(15);
  });

  it('points a hint at the picked cell if it needs one, or else at the likeliest empty or wrong one', () => {
    const p = makePuzzle('t:hint', 'classic', 'medium');
    const empty = p.givens.findIndex((d) => !d);
    expect(hintCell(p.givens, p, empty)).toBe(empty);
    const given = p.givens.findIndex((d) => d > 0);
    const at = hintCell(p.givens, p, given)!;
    expect(p.givens[at]).toBe(0);
    const wrong = p.givens.slice();
    wrong[empty] = (p.solution[empty]! % 9) + 1;
    expect(hintCell(wrong, p, empty)).toBe(empty);
    expect(hintCell(p.solution, p, null)).toBeNull();
  });

  it('gives stars for hints and mistakes together', () => {
    expect(starsFor(0, 0)).toBe(3);
    expect(starsFor(1, 0)).toBe(2);
    expect(starsFor(0, 1)).toBe(2);
    expect(starsFor(1, 1)).toBe(1);
  });
});

describe('the save', () => {
  it('keeps levels, days and quick and classic play, and never goes backwards', () => {
    let a = withFinish(emptyProgress(), 'level:1', 50_000, 2);
    a = withFinish(a, 'daily:2026-12-24', 400_000, 3);
    a = withSolve(a, 'classic:hard', 600_000);
    let b = withFinish(emptyProgress(), 'level:1', 70_000, 3);
    b = withFinish(b, 'level:2', 90_000, 3);
    b = withSolve(withSolve(b, 'classic:hard', 500_000), 'classic:hard', 700_000);
    const m = mergeProgress(a, b);
    expect(m.done).toBe(2);
    expect(m.best['level:1']).toEqual({ ms: 50_000, stars: 3 });
    expect(m.play['classic:hard']).toEqual({ solved: 2, ms: 500_000 });
    expect(mergeProgress(b, a)).toEqual(m);
  });

  it('reads back only what makes sense', () => {
    expect(cleanProgress({ done: 3, best: { 'level:2': { ms: 9000, stars: 3 }, junk: { ms: 1, stars: 1 } }, play: { 'quick:easy': { solved: 4, ms: 60_000 }, 'quick:expert': { solved: 1, ms: 5 } } })).toEqual({
      done: 3,
      best: { 'level:2': { ms: 9000, stars: 3 } },
      play: { 'quick:easy': { solved: 4, ms: 60_000 } },
    });
    expect(cleanProgress('nope')).toEqual(emptyProgress());
    expect(cleanProgress({ done: 1, best: {} })).toEqual({ done: 1, best: {}, play: {} });
  });
});
