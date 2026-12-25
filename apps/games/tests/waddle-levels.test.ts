import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { smallestFloe, solve } from '../shared/waddle';
import { COUNTING, GUESSING, grade } from '../shared/waddle-grade';
import { HARD_SIZES, MIXED_FROM, MIXED_SIZES, dailyRound, isHardLevel, levelRound, makeAhead, puzzleFor, sizeForLevel } from '../src/games/waddle/levels';

describe('the levels', () => {
  it('keeps every board before level 50, and every day’s puzzle, exactly as people played them', () => {
    // A fingerprint of levels 1 to 49 and a few days' puzzles, taken from the boards that
    // were live before mixed sizes and hard levels came in. If this changes, people's
    // boards (and their times on them) changed.
    const boards: string[] = [];
    for (let level = 1; level < MIXED_FROM; level++) boards.push(JSON.stringify(puzzleFor(levelRound(level))));
    for (const day of ['2026-01-01', '2026-06-15', '2026-12-13', '2026-12-25', '2027-03-01']) boards.push(JSON.stringify(puzzleFor(dailyRound(day))));
    expect(createHash('sha256').update(boards.join('\n')).digest('hex')).toBe('e1c3394035b452054cb705094f142a2f40ac60e293e75dae8e1a5ae5feb8b274');
  });

  it('grows from 5×5 to 8×8 before level 50, as before', () => {
    expect([1, 5, 6, 15, 16, 35, 36, 49].map(sizeForLevel)).toEqual([5, 5, 6, 6, 7, 7, 8, 8]);
  });

  it('makes every fifth level from 50 hard', () => {
    expect([45, 49, 50, 51, 54, 55, 60, 1000].map(isHardLevel)).toEqual([false, false, true, false, false, true, true, true]);
    expect(levelRound(55).hard).toBe(true);
    expect(levelRound(56).hard).toBeUndefined();
  });

  it('deals hard levels one each of 9×9, 10×10 and 11×11 in every three', () => {
    const hard = Array.from({ length: 60 }, (_, i) => sizeForLevel(MIXED_FROM + i * 5));
    for (let run = 0; run < hard.length; run += 3) expect([...hard.slice(run, run + 3)].sort((a, b) => a - b)).toEqual([...HARD_SIZES]);
    // Not always in the same order.
    expect(new Set(Array.from({ length: 20 }, (_, r) => hard.slice(r * 3, r * 3 + 3).join())).size).toBeGreaterThan(1);
  });

  it('deals ordinary levels one each of 8×8, 9×9 and 10×10 in every three', () => {
    const ordinary: number[] = [];
    for (let level = MIXED_FROM; ordinary.length < 120; level++) if (!isHardLevel(level)) ordinary.push(sizeForLevel(level));
    for (let run = 0; run < ordinary.length; run += 3) expect([...ordinary.slice(run, run + 3)].sort((a, b) => a - b)).toEqual([...MIXED_SIZES]);
    expect(new Set(Array.from({ length: 40 }, (_, r) => ordinary.slice(r * 3, r * 3 + 3).join())).size).toBeGreaterThan(1);
  });

  it('gives everyone the same size and board for a level', () => {
    for (const level of [50, 51, 77, 250]) {
      expect(sizeForLevel(level)).toBe(sizeForLevel(level));
      expect(puzzleFor(levelRound(level))).toEqual(puzzleFor(levelRound(level)));
    }
  });

  it('makes boards from 50 with one answer that need no guessing, and hard ones that are hard', () => {
    for (let level = MIXED_FROM; level < MIXED_FROM + 45; level++) {
      const round = levelRound(level);
      const p = puzzleFor(round);
      expect(p.size).toBe(round.size);
      expect(solve(p.size, p.regions, 2)).toEqual([p.solution]);
      const g = grade(p);
      expect(g).not.toBe(GUESSING);
      if (round.hard) {
        expect(smallestFloe(p)).toBeGreaterThanOrEqual(3);
        expect(g).toBeGreaterThanOrEqual(COUNTING);
      }
    }
  });
});

describe('boards made ahead', () => {
  it('are the same boards, made once', async () => {
    const round = levelRound(77);
    const cancel = makeAhead(round);
    await new Promise((r) => setTimeout(r, 300));
    cancel();
    expect(puzzleFor(round)).toBe(puzzleFor(round));
    const p = puzzleFor(round);
    expect(solve(p.size, p.regions, 2)).toEqual([p.solution]);
  });
});
