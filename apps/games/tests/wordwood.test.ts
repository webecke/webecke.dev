// Wordwood's rules and levels (shared/wordwood.ts), its words and its save.
import { describe, expect, it } from 'vitest';
import {
  DIRS,
  DIR_STEPS,
  MAX_SIZE,
  MAX_WORDS,
  cellsOf,
  dailyPuzzle,
  dirsFor,
  levelPuzzle,
  occurrences,
  recipeFor,
  snapLine,
  spell,
  starsFor,
  themeFor,
  wordAt,
  type DirName,
} from '../shared/wordwood';
import { THEMES } from '../shared/wordwood-words';
import { DAYS_KEPT, WORDWOOD_SAVE, emptyProgress, withFinish } from '../shared/wordwood-save';

describe('the words', () => {
  it('are capitals only, 3 to 10 letters, with enough of each kind in every theme', () => {
    const names = new Set<string>();
    for (const t of THEMES) {
      expect(names.has(t.name)).toBe(false);
      names.add(t.name);
      for (const tier of ['easy', 'mid', 'hard'] as const) {
        expect(t[tier].length, `${t.name} ${tier}`).toBeGreaterThanOrEqual(8);
        expect(new Set(t[tier]).size, `${t.name} ${tier} repeats`).toBe(t[tier].length);
        for (const w of t[tier]) expect(w, `${t.name}: ${w}`).toMatch(/^[A-Z]{3,10}$/);
      }
    }
  });
});

describe('the levels get harder', () => {
  it('starts small and easy: 6×6, 4 short words, across and down only', () => {
    const r = recipeFor(1);
    expect(r.size).toBe(6);
    expect(r.words).toBe(4);
    expect(r.dirs).toEqual(['right', 'down']);
    expect(r.mix.easy).toBe(1);
  });

  it('never shrinks: size, words, ways, hard words and tricky letters only go up', () => {
    let prev = recipeFor(1);
    for (let n = 2; n <= 120; n++) {
      const r = recipeFor(n);
      expect(r.size).toBeGreaterThanOrEqual(prev.size);
      expect(r.words).toBeGreaterThanOrEqual(prev.words);
      expect(r.dirs.length).toBeGreaterThanOrEqual(prev.dirs.length);
      expect(r.mix.hard).toBeGreaterThanOrEqual(prev.mix.hard);
      expect(r.decoy).toBeGreaterThanOrEqual(prev.decoy);
      expect(r.nearMisses).toBeGreaterThanOrEqual(prev.nearMisses);
      prev = r;
    }
    expect(prev.size).toBe(MAX_SIZE);
    expect(prev.words).toBe(MAX_WORDS);
    expect(prev.dirs).toHaveLength(8);
  });

  it('brings in each new way at its level, and puts a word that way', () => {
    for (const step of DIR_STEPS.slice(1)) {
      expect(recipeFor(step.from).newDirs).toEqual(step.dirs);
      expect(dirsFor(step.from - 1)).not.toContain(step.dirs[0]);
      const p = levelPuzzle(step.from);
      expect(p.words.some((w) => step.dirs.includes(w.dir)), `level ${step.from}`).toBe(true);
    }
  });

  it('uses every theme once before any comes back', () => {
    const first = Array.from({ length: THEMES.length }, (_, i) => themeFor(i + 1).name);
    expect(new Set(first).size).toBe(THEMES.length);
  });
});

/** Checks a puzzle is fair: every word placed where it says, once, only the allowed ways. */
function checkPuzzle(key: string, make: () => ReturnType<typeof levelPuzzle>) {
  const p = make();
  expect(p.key).toBe(key);
  expect(p.letters).toHaveLength(p.size * p.size);
  expect(p.letters.every((ch) => /^[A-Z]$/.test(ch))).toBe(true);
  expect(p.words).toHaveLength(p.recipe.words);
  const words = p.words.map((w) => w.word);
  expect(new Set(words).size).toBe(words.length);
  for (const w of p.words) {
    expect(p.recipe.dirs).toContain(w.dir);
    const cells = cellsOf(w);
    expect(cells.every(({ r, c }) => r >= 0 && c >= 0 && r < p.size && c < p.size)).toBe(true);
    expect(spell(p, cells)).toBe(w.word);
    expect(occurrences(p.letters, p.size, w.word), `${key}: ${w.word}`).toBe(1);
    // No word hides inside another.
    for (const other of words) if (other !== w.word) expect(other.includes(w.word)).toBe(false);
  }
  // Same key, same grid.
  expect(make()).toEqual(p);
  return p;
}

describe('every level is fair', () => {
  it('levels 1 to 150: words where they say, each exactly once, the right ways', () => {
    for (let n = 1; n <= 150; n++) checkPuzzle(`level:${n}`, () => levelPuzzle(n));
  });

  it('a month of daily searches', () => {
    for (let d = 1; d <= 31; d++) {
      const day = `2027-01-${String(d).padStart(2, '0')}`;
      const p = checkPuzzle(`daily:${day}`, () => dailyPuzzle(day));
      expect(p.size).toBe(11);
    }
  });

  it('far-off levels still come', () => {
    for (const n of [999, 5000, 99_999]) checkPuzzle(`level:${n}`, () => levelPuzzle(n));
  });
});

describe('picking out a word', () => {
  it('snaps a drag to the nearest of the eight ways', () => {
    expect(snapLine(8, { r: 2, c: 2 }, { r: 2, c: 5 })).toEqual([2, 3, 4, 5].map((c) => ({ r: 2, c })));
    expect(snapLine(8, { r: 2, c: 2 }, { r: 3, c: 5 })).toEqual([2, 3, 4, 5].map((c) => ({ r: 2, c })));
    expect(snapLine(8, { r: 0, c: 0 }, { r: 3, c: 3 })).toEqual([0, 1, 2, 3].map((i) => ({ r: i, c: i })));
    expect(snapLine(8, { r: 0, c: 0 }, { r: 4, c: 3 })).toHaveLength(5);
    expect(snapLine(8, { r: 5, c: 5 }, { r: 5, c: 5 })).toEqual([{ r: 5, c: 5 }]);
    // Up and left.
    expect(snapLine(8, { r: 4, c: 4 }, { r: 1, c: 1 }).at(-1)).toEqual({ r: 1, c: 1 });
  });

  it('stays inside the grid', () => {
    const line = snapLine(6, { r: 4, c: 4 }, { r: 9, c: 9 });
    expect(line.every(({ r, c }) => r < 6 && c < 6)).toBe(true);
    expect(line.at(-1)).toEqual({ r: 5, c: 5 });
  });

  it('finds a word read either way, and nothing for a near miss', () => {
    const p = levelPuzzle(25);
    for (const w of p.words) {
      const cells = cellsOf(w);
      expect(wordAt(p, cells)).toBe(w);
      expect(wordAt(p, [...cells].reverse())).toBe(w);
      expect(wordAt(p, cells.slice(0, -1))).toBeNull();
    }
    expect(wordAt(p, [{ r: 0, c: 0 }])).toBeNull();
  });

  it('gives 3 stars with no hints, 2 with one, 1 with more', () => {
    expect([0, 1, 2, 7].map(starsFor)).toEqual([3, 2, 1, 1]);
  });

  it('knows all eight ways', () => {
    expect(Object.keys(DIRS).sort()).toEqual(DIR_STEPS.flatMap((s) => s.dirs as DirName[]).sort());
  });
});

describe('the save', () => {
  it('reads back anything odd as empty, and keeps good parts', () => {
    expect(WORDWOOD_SAVE.parse(null)).toEqual(emptyProgress());
    expect(WORDWOOD_SAVE.parse({ done: -3, best: 'x' })).toEqual(emptyProgress());
    expect(
      WORDWOOD_SAVE.parse({ done: 4.7, best: { 'level:2': { ms: 5000, stars: 2 }, 'level:x': { ms: 1, stars: 1 }, 'daily:2026-12-24': { ms: 0, stars: 3 }, junk: 4 } }),
    ).toEqual({ done: 4, best: { 'level:2': { ms: 5000, stars: 2 } } });
  });

  it('a finish opens the next level, and the best only improves', () => {
    let p = withFinish(emptyProgress(), 'level:1', 42_000, 2);
    expect(p).toEqual({ done: 1, best: { 'level:1': { ms: 42_000, stars: 2 } } });
    p = withFinish(p, 'level:1', 50_000, 3);
    expect(p.best['level:1']).toEqual({ ms: 42_000, stars: 3 });
    p = withFinish(p, 'daily:2026-12-24', 90_000, 1);
    expect(p.done).toBe(1);
    expect(p.best['daily:2026-12-24']).toEqual({ ms: 90_000, stars: 1 });
  });

  it('merges two phones: furthest level, faster time, more stars', () => {
    const a = { done: 5, best: { 'level:3': { ms: 30_000, stars: 1 } } };
    const b = { done: 2, best: { 'level:3': { ms: 45_000, stars: 3 }, 'level:1': { ms: 9000, stars: 3 } } };
    expect(WORDWOOD_SAVE.merge(a, b)).toEqual({ done: 5, best: { 'level:3': { ms: 30_000, stars: 3 }, 'level:1': { ms: 9000, stars: 3 } } });
  });

  it('keeps only the newest days', () => {
    const best: Record<string, { ms: number; stars: number }> = {};
    for (let i = 0; i < DAYS_KEPT + 10; i++) best[`daily:2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`] = { ms: 1000, stars: 3 };
    const kept = Object.keys(WORDWOOD_SAVE.parse({ done: 0, best }).best);
    expect(kept).toHaveLength(DAYS_KEPT);
    expect(kept).not.toContain('daily:2026-01-01');
  });
});
