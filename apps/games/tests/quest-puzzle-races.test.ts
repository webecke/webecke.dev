/**
 * The puzzle races made from games (shared/quest/minigames/): Sudoku Race, Wordwood Race and
 * Maki Race. Each takes the right answer and turns down wrong ones and junk, and makes the
 * same puzzle from the same seed, quickly, since the server makes it too.
 * (tests/quest-minigames.test.ts plays every listed minigame to the end.)
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat } from '../shared/party/activity';
import { botPlay, type Tap } from '../shared/maki';
import { RACE_COUNT_MS, type RaceData } from '../shared/quest/kits/race';
import type { Minigame } from '../shared/quest/minigame';
import { maki, makiRaceLevel } from '../shared/quest/minigames/maki';
import { sudoku, sudokuPuzzle } from '../shared/quest/minigames/sudoku';
import { WORDWOOD_RACE, lineOf, wordwood, wordwoodPuzzle, type Line } from '../shared/quest/minigames/wordwood';
import { seededRandom } from '../shared/waddle';

let t = Date.parse('2026-12-25T19:00:00Z');
let seed = 7;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646 });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);

/** A race at GO, with Ann and Ben in it. */
function atGo(game: Minigame): RaceData {
  const d = game.start(seats('Ann', 'Ben'), ctx()) as RaceData;
  t += RACE_COUNT_MS;
  return game.timeout(d, ctx()) as RaceData;
}

/** What the race says to a solve: an error, or who has finished. */
function solve(game: Minigame, d: RaceData, seat: string, answer: unknown): string | string[] {
  const m = game.parse({ t: 'solve', answer });
  if (!m) return 'junk';
  const c = game.apply(d, seat, m, ctx());
  return 'error' in c ? c.error : (c.data as RaceData).finished.map((f) => f.seat);
}

/** The answer a race reads from a solve, or null for junk. */
const answerOf = (game: Minigame, answer: unknown) => {
  const m = game.parse({ t: 'solve', answer }) as { answer: unknown } | null;
  return m ? m.answer : null;
};

const SEEDS = Array.from({ length: 40 }, (_, i) => (i * 7_919_993 + 12_345) % 2 ** 31);

/** Makes each seed's puzzle twice: the same both times, and quick. */
function sameAndQuick<P>(make: (seed: number) => P, ms: number) {
  const start = performance.now();
  for (const s of SEEDS) expect(JSON.stringify(make(s))).toBe(JSON.stringify(make(s)));
  const each = (performance.now() - start) / (SEEDS.length * 2);
  expect(each).toBeLessThan(ms);
}

describe('Sudoku Race', () => {
  it('makes a 6×6, Easy or Medium, the same for the same seed, quickly', () => {
    sameAndQuick(sudokuPuzzle, 20);
    const kinds = new Set(SEEDS.map((s) => sudokuPuzzle(s).difficulty));
    expect([...kinds].sort()).toEqual(['easy', 'medium']);
    for (const s of SEEDS) expect(sudokuPuzzle(s).size).toBe('mini');
    expect(sudokuPuzzle(1).givens).not.toEqual(sudokuPuzzle(2).givens);
  });

  it('takes the filled grid, and turns down a wrong one', () => {
    const d = atGo(sudoku);
    const p = sudokuPuzzle(d.seed);
    const blank = p.givens.indexOf(0);
    const wrong = p.solution.slice();
    wrong[blank] = (wrong[blank]! % 6) + 1;
    expect(solve(sudoku, d, 'ann', wrong)).toBe('Not quite: keep going.');
    // Changing a given is wrong too, even if the rest is right.
    const given = p.givens.findIndex((v) => v > 0);
    const moved = p.solution.slice();
    moved[given] = (moved[given]! % 6) + 1;
    expect(solve(sudoku, d, 'ann', moved)).toBe('Not quite: keep going.');
    expect(solve(sudoku, d, 'ben', p.solution)).toEqual(['ben']);
  });

  it('turns down junk', () => {
    const p = sudokuPuzzle(3);
    for (const raw of [null, 'grid', [], p.solution.slice(1), [...p.solution, 1], p.solution.map((v, i) => (i ? v : 0)), p.solution.map((v, i) => (i ? v : 7)), p.solution.map((v, i) => (i ? v : 1.5)), p.solution.map(String)])
      expect(answerOf(sudoku, raw)).toBeNull();
    expect(answerOf(sudoku, p.solution)).toEqual(p.solution);
  });
});

describe('Wordwood Race', () => {
  it('makes a 7×7 with 6 words across, down or diagonally down, the same for the same seed, quickly', () => {
    sameAndQuick(wordwoodPuzzle, 20);
    for (const s of SEEDS) {
      const p = wordwoodPuzzle(s);
      expect(p.size).toBe(7);
      expect(p.words).toHaveLength(WORDWOOD_RACE.words);
      for (const w of p.words) expect(['right', 'down', 'downRight']).toContain(w.dir);
    }
    expect(new Set(SEEDS.map((s) => wordwoodPuzzle(s).name)).size).toBeGreaterThan(10);
  });

  it('takes every word’s line, either way round, and turns down a missing or wrong one', () => {
    const d = atGo(wordwood);
    const p = wordwoodPuzzle(d.seed);
    const right = p.words.map(lineOf);
    const backwards = right.map(([a, b, c, e], i): Line => (i % 2 ? [c, e, a, b] : [a, b, c, e]));
    // One word's line twice, and another's missing.
    const twice = [...right.slice(0, -1), right[0]!];
    // One line a letter short.
    const [r1, c1, r2, c2] = right[0]!;
    const short: Line = [r1, c1, r2 - Math.sign(r2 - r1), c2 - Math.sign(c2 - c1)];
    expect(solve(wordwood, d, 'ann', twice)).toBe('Not quite: keep going.');
    expect(solve(wordwood, d, 'ann', [short, ...right.slice(1)])).toBe('Not quite: keep going.');
    expect(solve(wordwood, d, 'ben', backwards)).toEqual(['ben']);
  });

  it('turns down junk', () => {
    const right = wordwoodPuzzle(5).words.map(lineOf);
    for (const raw of [null, 'words', [], right.slice(1), [...right, right[0]], [[0, 0, 0], ...right.slice(1)], [[0, 0, 0, 7], ...right.slice(1)], [[0, 0, 0, -1], ...right.slice(1)], [[0, 0, 0, 0.5], ...right.slice(1)], [{}, ...right.slice(1)]])
      expect(answerOf(wordwood, raw)).toBeNull();
    expect(answerOf(wordwood, right)).toEqual(right);
  });
});

describe('Maki Race', () => {
  /** Taps that clear the race's level, from the computer player. */
  function clearing(s: number): Tap[] {
    const level = makiRaceLevel(s);
    const rand = seededRandom(s);
    for (;;) {
      const { state, taps } = botPlay(level, rand);
      if (state.status === 'won') return taps;
    }
  }

  it('makes a small oval level, the same for the same seed, quickly', () => {
    sameAndQuick(makiRaceLevel, 50);
    for (const s of SEEDS) {
      const level = makiRaceLevel(s);
      expect(level.shape).toBe('oval');
      expect(new Set(level.boxes.flat()).size).toBe(4);
      expect(level.capacity).toBe(4);
    }
  });

  it('takes taps that clear it, and turns down taps that don’t', () => {
    const d = atGo(maki);
    const taps = clearing(d.seed);
    expect(solve(maki, d, 'ann', taps.slice(0, -1))).toBe('Not quite: keep going.');
    expect(solve(maki, d, 'ann', [[0, 0]])).toBe('Not quite: keep going.');
    expect(solve(maki, d, 'ben', taps)).toEqual(['ben']);
  });

  it('turns down junk', () => {
    const taps = clearing(9);
    for (const raw of [null, 'taps', [], [[0]], [[0, 0, 0]], [[-1, 0]], [[0, -1]], [[0, 99]], [[0.5, 0]], [[5, 0], [4, 0]], [[20_001, 0]], Array.from({ length: 1001 }, (_, i) => [i, 0]), [{}]])
      expect(answerOf(maki, raw)).toBeNull();
    expect(answerOf(maki, taps)).toEqual(taps);
  });
});
