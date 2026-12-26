/**
 * Wordwood as a puzzle race (docs/quest.md, "Minigames"): everyone gets the same small word
 * search, 7×7 with 6 easy words running across, down or diagonally down, made from the
 * race's seed by Wordwood's own maker (shared/wordwood.ts). The answer is each word's line,
 * its first and last letters, read either way.
 */
import { endOf, makePuzzle, mixFor, type Placement, type Puzzle, type Recipe } from '../../wordwood';
import { THEMES } from '../../wordwood-words';
import { puzzleRace } from '../kits/race';

/** About level 4's grid, with only easy words and no tricks in the spare letters. */
export const WORDWOOD_RACE: Recipe = { size: 7, words: 6, dirs: ['right', 'down', 'downRight'], newDirs: [], mix: mixFor(1), decoy: 0, nearMisses: 0, cross: 0.15 };

/** The race's grid from its seed: the same on every phone and the server. */
export function wordwoodPuzzle(seed: number): Puzzle {
  const theme = THEMES[seed % THEMES.length]!;
  return makePuzzle(`quest:${seed}`, theme.name, theme, WORDWOOD_RACE);
}

/** A found word's line: its first letter's row and column, then its last's. */
export type Line = [r1: number, c1: number, r2: number, c2: number];

/** A word's line, as the answer gives it. */
export const lineOf = (p: Placement): Line => {
  const end = endOf(p);
  return [p.r, p.c, end.r, end.c];
};

const matches = (p: Placement, [r1, c1, r2, c2]: Line) => {
  const [a, b, c, d] = lineOf(p);
  return (r1 === a && c1 === b && r2 === c && c2 === d) || (r1 === c && c1 === d && r2 === a && c2 === b);
};

export const wordwood = puzzleRace<Puzzle, Line[]>({
  id: 'wordwood',
  name: 'Wordwood Race',
  how: 'Find every word in the list in the grid. First to find them all wins.',
  controls: 'Drag across a word, or tap its first letter then its last',
  tips: [
    'Words run across, down, or diagonally down.',
    'Find a word’s first letter, then look all round it for the second.',
    'Everyone gets the same grid. First to find every word wins.',
    'The others place in the order they finish.',
  ],
  runMs: 120_000,
  make: wordwoodPuzzle,
  parseAnswer(raw) {
    if (!Array.isArray(raw) || raw.length !== WORDWOOD_RACE.words) return null;
    const ok = raw.every((l) => Array.isArray(l) && l.length === 4 && l.every((n) => Number.isInteger(n) && n >= 0 && n < WORDWOOD_RACE.size));
    return ok ? (raw as Line[]) : null;
  },
  check: (puzzle, lines) => lines.length === puzzle.words.length && puzzle.words.every((p) => lines.some((l) => matches(p, l))),
});
