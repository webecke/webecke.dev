/**
 * Wordwood's rules: a word search played level by level. No React.
 *
 * Each level is made from a seed (`level:12`, `daily:2026-12-24`), so everyone gets the
 * same grid. As the levels go on (`recipeFor`):
 *
 * - the grid grows, from 6×6 to 12×12;
 * - there are more words, from 4 to 16;
 * - the words get longer and less common (each theme's easy, middle and hard lists);
 * - words run more ways: right and down first, then diagonally down, diagonally up,
 *   backwards (left and up), and at last every way;
 * - the spare letters get trickier: first everyday letters, then letters from the hidden
 *   words, then near misses (a word less its last letter) planted to fool the eye.
 *
 * Every word is in the grid exactly once, no word hides inside another, and the spare
 * letters spell nothing rude.
 */
import { seedFrom, seededRandom } from './waddle';
import { THEMES, type Theme } from './wordwood-words';

/** A way a word can run: rows down (+1 is down), columns across (+1 is right). */
export interface Dir {
  dr: number;
  dc: number;
}

/** Every way a word can run, in the order levels bring them in. */
export const DIRS = {
  right: { dr: 0, dc: 1 },
  down: { dr: 1, dc: 0 },
  downRight: { dr: 1, dc: 1 },
  upRight: { dr: -1, dc: 1 },
  left: { dr: 0, dc: -1 },
  up: { dr: -1, dc: 0 },
  upLeft: { dr: -1, dc: -1 },
  downLeft: { dr: 1, dc: -1 },
} as const satisfies Record<string, Dir>;
export type DirName = keyof typeof DIRS;

/** When each way opens, and how the level that brings it in says so. */
export const DIR_STEPS: { from: number; dirs: DirName[]; note: string }[] = [
  { from: 1, dirs: ['right', 'down'], note: 'Words run across and down.' },
  { from: 4, dirs: ['downRight'], note: 'New: words can run diagonally, down to the right.' },
  { from: 8, dirs: ['upRight'], note: 'New: diagonals can climb, up to the right.' },
  { from: 12, dirs: ['left', 'up'], note: 'New: words can run backwards, right to left and bottom to top.' },
  { from: 18, dirs: ['upLeft', 'downLeft'], note: 'New: words now hide every way, backwards diagonals too.' },
];

export const MAX_LEVEL = 100_000;
export const MIN_SIZE = 6;
export const MAX_SIZE = 12;
export const MAX_WORDS = 16;

export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

export type Tier = 'easy' | 'mid' | 'hard';

/** What a level is made of: its size, words, ways and how tricky its spare letters are. */
export interface Recipe {
  size: number;
  words: number;
  dirs: DirName[];
  /** A way this level brings in: at least one word runs that way, and the page says so. */
  newDirs: DirName[];
  /** Share of each kind of word, adding up to 1. */
  mix: Record<Tier, number>;
  /** Chance a spare letter is taken from the hidden words instead of everyday letters. */
  decoy: number;
  /** Near misses to plant: a word less its last letter. */
  nearMisses: number;
  /** Chance a word is placed where it crosses another (sharing letters), when it can. */
  cross: number;
}

export function sizeFor(n: number): number {
  if (n <= 2) return 6;
  if (n <= 5) return 7;
  if (n <= 9) return 8;
  if (n <= 14) return 9;
  if (n <= 21) return 10;
  if (n <= 30) return 11;
  return 12;
}

export function wordCountFor(n: number): number {
  return Math.min(MAX_WORDS, 4 + Math.floor(n / 3));
}

export function dirsFor(n: number): DirName[] {
  return DIR_STEPS.filter((s) => n >= s.from).flatMap((s) => s.dirs);
}

export function mixFor(n: number): Record<Tier, number> {
  if (n <= 4) return { easy: 1, mid: 0, hard: 0 };
  if (n <= 9) return { easy: 0.7, mid: 0.3, hard: 0 };
  if (n <= 17) return { easy: 0.4, mid: 0.5, hard: 0.1 };
  if (n <= 29) return { easy: 0.15, mid: 0.55, hard: 0.3 };
  return { easy: 0.05, mid: 0.45, hard: 0.5 };
}

export function recipeFor(n: number): Recipe {
  const step = DIR_STEPS.find((s) => s.from === n);
  return {
    size: sizeFor(n),
    words: wordCountFor(n),
    dirs: dirsFor(n),
    newDirs: step && n > 1 ? step.dirs : [],
    mix: mixFor(n),
    decoy: n < 10 ? 0 : Math.min(0.55, (n - 8) * 0.03),
    nearMisses: n < 20 ? 0 : Math.min(4, 1 + Math.floor((n - 20) / 10)),
    cross: n < 6 ? 0.15 : Math.min(0.7, 0.2 + n * 0.015),
  };
}

/** Today's search: a big grid with every way open, about as hard as level 24. */
export function dailyRecipe(): Recipe {
  return { size: 11, words: 13, dirs: dirsFor(MAX_LEVEL), newDirs: [], mix: mixFor(24), decoy: 0.4, nearMisses: 2, cross: 0.55 };
}

// ── The grid ───────────────────────────────────────────────────────────────────────────

/** A hidden word: where it starts and the way it runs. */
export interface Placement {
  word: string;
  r: number;
  c: number;
  dir: DirName;
}

export interface Puzzle {
  /** Where its progress is kept: "level:12" or "daily:2026-12-24". */
  key: string;
  /** The level's theme, or the day's. */
  name: string;
  size: number;
  /** Row by row, one capital letter each. */
  letters: string[];
  /** The hidden words, in the order the list shows them (A to Z). */
  words: Placement[];
  recipe: Recipe;
}

export interface Cell {
  r: number;
  c: number;
}

/** The cells a word covers, first letter first. */
export function cellsOf(p: Placement): Cell[] {
  const { dr, dc } = DIRS[p.dir];
  return Array.from(p.word, (_, i) => ({ r: p.r + dr * i, c: p.c + dc * i }));
}

export const endOf = (p: Placement): Cell => cellsOf(p).at(-1)!;

const inGrid = (size: number, r: number, c: number) => r >= 0 && c >= 0 && r < size && c < size;

/** Everyday letters, about as often as English uses them, for the spare squares. */
const COMMON = [...'EEEEEEEEEEEETTTTTTTTTAAAAAAAAOOOOOOOIIIIIIINNNNNNNSSSSSSHHHHHHRRRRRRDDDDLLLLCCCUUUMMMWWFFGGYYPPBBVKJXQZ'];

/**
 * Words the spare letters must never help spell, in any way, ROT13 so this file reads
 * clean. One that sits wholly inside a hidden word (the hand-picked lists) is fine.
 */
const BLOCKED = ['NFF', 'PENC', 'QNZA', 'SHPX', 'FUVG', 'GVG', 'PBPX', 'QVPX', 'CVFF', 'FRK', 'ANMV', 'FYHG', 'JUBER', 'GJNG', 'PHAG', 'SNT', 'ENCR', 'OBBO', 'CBBC', 'CRAVF', 'NANY', 'PHZ', 'WVMM', 'CBEA', 'OVGPU', 'JNAX', 'GHEQ', 'AVTTRE', 'AVTTN', 'SNTTBG', 'QLXR', 'FCVP', 'PUVAX', 'XVXR', 'UBZB'].map(rot13);

function rot13(s: string): string {
  return s.replace(/[A-Z]/g, (ch) => String.fromCharCode(((ch.charCodeAt(0) - 65 + 13) % 26) + 65));
}

/** Every place a word can be read in the grid, every way: each as its squares' indexes. */
export function linesOf(letters: string[], size: number, word: string): number[][] {
  const out: number[][] = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      if (letters[r * size + c] !== word[0]) continue;
      for (const { dr, dc } of Object.values(DIRS)) {
        const line = [r * size + c];
        for (let i = 1; i < word.length; i++) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (!inGrid(size, rr, cc) || letters[rr * size + cc] !== word[i]) break;
          line.push(rr * size + cc);
        }
        if (line.length === word.length) out.push(line);
      }
    }
  return out;
}

/** How many times a word can be read in the grid, every way. */
export const occurrences = (letters: string[], size: number, word: string) => linesOf(letters, size, word).length;

const reverse = (w: string) => [...w].reverse().join('');

/** Two words where one hides inside the other (either way round) can't share a level. */
const clashes = (a: string, b: string) => a.includes(b) || b.includes(a) || a.includes(reverse(b)) || b.includes(reverse(a));

/** Words for a level: the recipe's mix from the theme, ones that fit, none inside another. */
export function pickWords(theme: Theme, recipe: Recipe, rand: () => number): string[] {
  const fits = (w: string) => w.length <= recipe.size && w.length >= 3 && w !== reverse(w);
  const pools: Record<Tier, string[]> = {
    easy: shuffle(theme.easy.filter(fits), rand),
    mid: shuffle(theme.mid.filter(fits), rand),
    hard: shuffle(theme.hard.filter(fits), rand),
  };
  const want: Record<Tier, number> = { easy: 0, mid: 0, hard: 0 };
  let left = recipe.words;
  for (const tier of ['hard', 'mid'] as const) {
    want[tier] = Math.min(left, Math.round(recipe.mix[tier] * recipe.words));
    left -= want[tier];
  }
  want.easy = left;
  const chosen: string[] = [];
  const take = (tier: Tier, count: number) => {
    let got = 0;
    while (got < count && pools[tier].length) {
      const w = pools[tier].shift()!;
      if (chosen.some((c) => clashes(c, w))) continue;
      chosen.push(w);
      got++;
    }
    return count - got;
  };
  // Short of one kind? Borrow from the next easier, then the next harder.
  let short = take('hard', want.hard);
  short = take('mid', want.mid + short);
  short = take('easy', want.easy + short);
  if (short) short = take('mid', short);
  if (short) take('hard', short);
  return chosen;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const pick = <T>(list: readonly T[], rand: () => number): T => list[Math.floor(rand() * list.length)]!;

/** Every spot a word fits going one way, and how many letters it shares with words already there. */
function spotsFor(grid: (string | null)[], size: number, word: string, dir: DirName): { p: Placement; crossings: number }[] {
  const { dr, dc } = DIRS[dir];
  const out: { p: Placement; crossings: number }[] = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      if (!inGrid(size, r + dr * (word.length - 1), c + dc * (word.length - 1))) continue;
      let crossings = 0;
      let ok = true;
      for (let i = 0; i < word.length; i++) {
        const at = grid[(r + dr * i) * size + (c + dc * i)];
        if (at === null) continue;
        if (at !== word[i]) {
          ok = false;
          break;
        }
        crossings++;
      }
      // Covering a word letter for letter would hide one inside the other.
      if (ok && crossings < word.length) out.push({ p: { word, r, c, dir }, crossings });
    }
  return out;
}

/** Lays the words in an empty grid, longest first. Null if one doesn't fit. */
function layWords(words: string[], recipe: Recipe, rand: () => number): { grid: (string | null)[]; placed: Placement[] } | null {
  const { size } = recipe;
  const grid: (string | null)[] = Array(size * size).fill(null);
  const placed: Placement[] = [];
  const order = [...words].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
  // A level that brings in a new way puts its longest word that way, so you meet it.
  const forced = recipe.newDirs.length ? pick(recipe.newDirs, rand) : null;
  for (const [index, word] of order.entries()) {
    // A way picked first, then a spot, so diagonals show up as often as straight lines.
    const dirs = index === 0 && forced ? [forced] : shuffle(recipe.dirs, rand);
    let options: { p: Placement; crossings: number }[] = [];
    for (const dir of dirs) {
      options = spotsFor(grid, size, word, dir);
      if (options.length) break;
    }
    if (!options.length) return null;
    const crossing = options.filter((o) => o.crossings > 0);
    const clear = options.filter((o) => o.crossings === 0);
    const chosen = crossing.length && (rand() < recipe.cross || !clear.length) ? pick(crossing, rand) : pick(clear, rand);
    placed.push(chosen.p);
    for (const [i, cell] of cellsOf(chosen.p).entries()) grid[cell.r * size + cell.c] = word[i]!;
  }
  return { grid, placed };
}

/** Plants near misses (a word less its last letter) in empty squares only. */
function plantNearMisses(grid: (string | null)[], placed: Placement[], recipe: Recipe, rand: () => number) {
  const { size } = recipe;
  const long = placed.filter((p) => p.word.length >= 5);
  for (let n = 0; n < recipe.nearMisses && long.length; n++) {
    const stem = pick(long, rand).word.slice(0, -1);
    for (let tries = 0; tries < 40; tries++) {
      const dir = pick(recipe.dirs, rand);
      const { dr, dc } = DIRS[dir];
      const r = Math.floor(rand() * size);
      const c = Math.floor(rand() * size);
      if (!inGrid(size, r + dr * (stem.length - 1), c + dc * (stem.length - 1))) continue;
      const cells = Array.from(stem, (_, i) => (r + dr * i) * size + (c + dc * i));
      if (cells.some((at) => grid[at] !== null)) continue;
      cells.forEach((at, i) => (grid[at] = stem[i]!));
      break;
    }
  }
}

/** The theme a level uses: every theme once, in an order from a seed, then again. */
export function themeFor(n: number): Theme {
  const lap = Math.floor((n - 1) / THEMES.length);
  const order = shuffle(
    THEMES.map((_, i) => i),
    seededRandom(seedFrom(`themes:${lap}`)),
  );
  return THEMES[order[(n - 1) % THEMES.length]!]!;
}

/** Makes a puzzle from its key and recipe: the same key always gives the same grid. */
export function makePuzzle(key: string, name: string, theme: Theme, recipe: Recipe): Puzzle {
  const { size } = recipe;
  for (let attempt = 0; attempt < 400; attempt++) {
    const rand = seededRandom(seedFrom(`${key}#${attempt}`));
    const words = pickWords(theme, recipe, rand);
    const laid = layWords(words, recipe, rand);
    if (!laid) continue;
    const { grid, placed } = laid;
    plantNearMisses(grid, placed, recipe, rand);
    const fromWords = [...placed.map((p) => p.word).join('')];
    const letters = grid.map((at) => at ?? (rand() < recipe.decoy ? pick(fromWords, rand) : pick(COMMON, rand)));
    if (!placed.every((p) => occurrences(letters, size, p.word) === 1)) continue;
    if (BLOCKED.some((bad) => linesOf(letters, size, bad).some((line) => line.some((at) => grid[at] === null)))) continue;
    const sorted = [...placed].sort((a, b) => (a.word < b.word ? -1 : 1));
    return { key, name, size, letters, words: sorted, recipe };
  }
  throw new Error(`No grid for ${key}`);
}

export function levelPuzzle(n: number): Puzzle {
  const theme = themeFor(n);
  return makePuzzle(`level:${n}`, theme.name, theme, recipeFor(n));
}

export function dailyPuzzle(day: string): Puzzle {
  const theme = pick(THEMES, seededRandom(seedFrom(`daily-theme:${day}`)));
  return makePuzzle(`daily:${day}`, theme.name, theme, dailyRecipe());
}

// ── Picking out a word ─────────────────────────────────────────────────────────────────

/**
 * The straight line from `from` toward `to`, snapped to the nearest of the eight ways
 * and kept inside the grid: what a drag across the letters picks.
 */
export function snapLine(size: number, from: Cell, to: Cell): Cell[] {
  const dr = to.r - from.r;
  const dc = to.c - from.c;
  if (!dr && !dc) return [from];
  const angle = Math.atan2(dr, dc);
  const step = Math.round(angle / (Math.PI / 4));
  const ur = Math.round(Math.sin((step * Math.PI) / 4));
  const uc = Math.round(Math.cos((step * Math.PI) / 4));
  let len = Math.max(Math.abs(dr), Math.abs(dc));
  // On a slant, go only as far as the drag went along it.
  if (ur && uc) len = Math.round((Math.abs(dr) + Math.abs(dc)) / 2);
  const out: Cell[] = [];
  for (let i = 0; i <= len; i++) {
    const r = from.r + ur * i;
    const c = from.c + uc * i;
    if (!inGrid(size, r, c)) break;
    out.push({ r, c });
  }
  return out;
}

/** The hidden word a line of cells picks out, read either way, or null. */
export function wordAt(puzzle: Puzzle, line: Cell[]): Placement | null {
  if (line.length < 2) return null;
  const a = line[0]!;
  const b = line.at(-1)!;
  for (const p of puzzle.words) {
    if (p.word.length !== line.length) continue;
    const s = { r: p.r, c: p.c };
    const e = endOf(p);
    const same = (x: Cell, y: Cell) => x.r === y.r && x.c === y.c;
    if ((same(s, a) && same(e, b)) || (same(s, b) && same(e, a))) return p;
  }
  return null;
}

/** The letters a line of cells spells. */
export const spell = (puzzle: Puzzle, line: Cell[]) => line.map(({ r, c }) => puzzle.letters[r * puzzle.size + c]).join('');

// ── Stars ──────────────────────────────────────────────────────────────────────────────

/** Stars for a finished grid: 3 with no hints, 2 with one, 1 with more. */
export const starsFor = (hints: number) => (hints === 0 ? 3 : hints === 1 ? 2 : 1);
