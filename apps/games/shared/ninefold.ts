/**
 * Sudoku's rules, and puzzles made fresh. No React.
 *
 * Fill the grid so every row, column and box holds each number once. Two sizes:
 * - classic: 9×9 in 3×3 boxes, numbers 1 to 9;
 * - mini: 6×6 in boxes 2 tall and 3 wide, numbers 1 to 6, for a quick game.
 *
 * Every puzzle is made from a seed (`level:12`, `daily:2026-12-24`, `classic:hard:k3x9`),
 * so a seed always makes the same puzzle, and everyone gets the same level and day. Each
 * puzzle has exactly one answer, and how hard it is comes from the steps a person needs
 * to solve it without guessing (`grade`):
 *
 * 1. singles: a cell with one number left, or a number with one place left in a row,
 *    column or box;
 * 2. locked numbers (a number in a box that can only go in one row or column of it, or
 *    the other way round) and pairs (two cells that share the same two numbers);
 * 3. triples and X-wings;
 * 4. more than that.
 *
 * Changing how puzzles are made changes every level and every past day, so the makers
 * here stay as they are; a new way would need its own seeds.
 */
import { seedFrom, seededRandom } from './waddle';

/** A grid's shape: its side, and each box's height and width. */
export interface Shape {
  n: number;
  br: number;
  bc: number;
}

export type Size = 'mini' | 'classic';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';

export const SHAPES: Record<Size, Shape> = {
  classic: { n: 9, br: 3, bc: 3 },
  mini: { n: 6, br: 2, bc: 3 },
};

/** The difficulties each size comes in, easiest first. */
export const DIFFICULTIES: Record<Size, Difficulty[]> = {
  mini: ['easy', 'medium', 'hard'],
  classic: ['easy', 'medium', 'hard', 'expert'],
};

export const DIFFICULTY_NAMES: Record<Difficulty, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard', expert: 'Expert' };

export const isSize = (v: unknown): v is Size => v === 'mini' || v === 'classic';
export const isDifficulty = (size: Size, v: unknown): v is Difficulty => typeof v === 'string' && (DIFFICULTIES[size] as string[]).includes(v);

export const MAX_LEVEL = 100_000;
export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1 && n <= MAX_LEVEL;

/** Mistakes that end a round when the mistake limit is on. */
export const MAX_MISTAKES = 3;

// ── The grid's units ─────────────────────────────────────────────────────────────────────

/** Rows, columns and boxes of a shape, and each cell's peers (the cells that share one). */
export interface Layout {
  shape: Shape;
  cells: number;
  /** Rows, then columns, then boxes: each a list of cell indexes. */
  units: number[][];
  rowOf: number[];
  colOf: number[];
  boxOf: number[];
  peers: number[][];
  /** Every number's bit set: 0b111111111 for 9×9. */
  all: number;
}

const layouts = new Map<number, Layout>();

export function layoutOf(shape: Shape): Layout {
  const id = shape.n * 100 + shape.br * 10 + shape.bc;
  const cached = layouts.get(id);
  if (cached) return cached;
  const { n, br, bc } = shape;
  const cells = n * n;
  const rowOf: number[] = [];
  const colOf: number[] = [];
  const boxOf: number[] = [];
  const perRow = n / bc;
  for (let i = 0; i < cells; i++) {
    const r = Math.floor(i / n);
    const c = i % n;
    rowOf.push(r);
    colOf.push(c);
    boxOf.push(Math.floor(r / br) * perRow + Math.floor(c / bc));
  }
  const units: number[][] = [];
  for (let u = 0; u < n; u++) units.push(range(cells).filter((i) => rowOf[i] === u));
  for (let u = 0; u < n; u++) units.push(range(cells).filter((i) => colOf[i] === u));
  for (let u = 0; u < n; u++) units.push(range(cells).filter((i) => boxOf[i] === u));
  const peers = range(cells).map((i) => range(cells).filter((j) => j !== i && (rowOf[j] === rowOf[i] || colOf[j] === colOf[i] || boxOf[j] === boxOf[i])));
  const layout: Layout = { shape, cells, units, rowOf, colOf, boxOf, peers, all: (1 << n) - 1 };
  layouts.set(id, layout);
  return layout;
}

const range = (k: number) => Array.from({ length: k }, (_, i) => i);

/** How many bits are set, for numbers up to 9 bits. */
const POP = range(512).map((m) => {
  let k = 0;
  for (let x = m; x; x &= x - 1) k++;
  return k;
});
const bit = (d: number) => 1 << (d - 1);
/** The numbers in a bit set, smallest first. */
export const digitsOf = (mask: number) => range(9).filter((b) => mask & (1 << b)).map((b) => b + 1);
const lowest = (mask: number) => 31 - Math.clz32(mask & -mask) + 1;

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

// ── Solving by search ────────────────────────────────────────────────────────────────────

/**
 * Searches for answers to a grid (0 for an empty cell), filling the fewest-choice cell
 * first. Stops at `limit` answers. With `rand`, tries numbers in a random order, and
 * `found` gets the first answer.
 */
function search(grid: number[], L: Layout, limit: number, rand?: () => number, found?: (g: number[]) => void): number {
  const g = grid.slice();
  const { n } = L.shape;
  const rows = new Array<number>(n).fill(0);
  const cols = new Array<number>(n).fill(0);
  const boxes = new Array<number>(n).fill(0);
  for (let i = 0; i < L.cells; i++) {
    const d = g[i]!;
    if (!d) continue;
    const b = bit(d);
    if (rows[L.rowOf[i]!]! & b || cols[L.colOf[i]!]! & b || boxes[L.boxOf[i]!]! & b) return 0;
    rows[L.rowOf[i]!]! |= b;
    cols[L.colOf[i]!]! |= b;
    boxes[L.boxOf[i]!]! |= b;
  }
  let count = 0;
  const step = (): void => {
    let best = -1;
    let bestMask = 0;
    let bestPop = 99;
    for (let i = 0; i < L.cells; i++) {
      if (g[i]) continue;
      const mask = L.all & ~(rows[L.rowOf[i]!]! | cols[L.colOf[i]!]! | boxes[L.boxOf[i]!]!);
      const p = POP[mask]!;
      if (p < bestPop) {
        best = i;
        bestMask = mask;
        bestPop = p;
        if (p <= 1) break;
      }
    }
    if (best < 0) {
      count++;
      if (count === 1 && found) found(g.slice());
      return;
    }
    if (bestPop === 0) return;
    const ds = digitsOf(bestMask);
    if (rand) shuffle(ds, rand);
    const r = L.rowOf[best]!;
    const c = L.colOf[best]!;
    const x = L.boxOf[best]!;
    for (const d of ds) {
      const b = bit(d);
      g[best] = d;
      rows[r]! |= b;
      cols[c]! |= b;
      boxes[x]! |= b;
      step();
      rows[r]! &= ~b;
      cols[c]! &= ~b;
      boxes[x]! &= ~b;
      g[best] = 0;
      if (count >= limit) return;
    }
  };
  step();
  return count;
}

/** How many answers a grid has, counting no further than `limit`. */
export const countSolutions = (grid: number[], shape: Shape, limit = 2) => search(grid, layoutOf(shape), limit);

/** The grid's answer, if it has exactly one. */
export function solve(grid: number[], shape: Shape): number[] | null {
  let answer: number[] | null = null;
  const k = search(grid, layoutOf(shape), 2, undefined, (g) => (answer = g));
  return k === 1 ? answer : null;
}

/** A full, random, valid grid. */
function fullGrid(L: Layout, rand: () => number): number[] {
  let out: number[] = [];
  search(new Array<number>(L.cells).fill(0), L, 1, rand, (g) => (out = g));
  return out;
}

// ── Solving by reasoning (how hard it is) ────────────────────────────────────────────────

/**
 * Solves a grid the way a person would, step by step, and says the hardest kind of step
 * it took (1 to 3, as at the top of this file), or 4 if those steps aren't enough.
 */
export const grade = (grid: number[], shape: Shape): number => reason(grid, shape).level;

/** Solves a grid step by step as `grade` says: the hardest step taken, and how far it got. */
export function reason(grid: number[], shape: Shape): { level: number; values: number[] } {
  const L = layoutOf(shape);
  const values = grid.slice();
  const cand = new Array<number>(L.cells).fill(0);
  for (let i = 0; i < L.cells; i++) {
    if (values[i]) continue;
    let used = 0;
    for (const p of L.peers[i]!) if (values[p]) used |= bit(values[p]!);
    cand[i] = L.all & ~used;
  }
  let hardest = 0;
  let left = values.filter((v) => !v).length;

  const place = (i: number, d: number) => {
    values[i] = d;
    cand[i] = 0;
    left--;
    for (const p of L.peers[i]!) cand[p]! &= ~bit(d);
  };
  /** Takes `mask` out of cell i; says whether anything went. */
  const strike = (i: number, mask: number) => {
    if (values[i] || !(cand[i]! & mask)) return false;
    cand[i]! &= ~mask;
    return true;
  };

  const singles = (): boolean => {
    let moved = false;
    for (let i = 0; i < L.cells; i++)
      if (!values[i] && POP[cand[i]!] === 1) {
        place(i, lowest(cand[i]!));
        moved = true;
      }
    for (const unit of L.units)
      for (let d = 1; d <= L.shape.n; d++) {
        const b = bit(d);
        let at = -1;
        let k = 0;
        for (const i of unit) {
          if (values[i] === d) {
            k = -1;
            break;
          }
          if (cand[i]! & b) {
            k++;
            at = i;
          }
        }
        if (k === 1) {
          place(at, d);
          moved = true;
        }
      }
    return moved;
  };

  const n = L.shape.n;
  const rowUnits = L.units.slice(0, n);
  const colUnits = L.units.slice(n, 2 * n);
  const boxUnits = L.units.slice(2 * n);

  const locked = (): boolean => {
    let moved = false;
    for (let d = 1; d <= n; d++) {
      const b = bit(d);
      // A number in a box that can only go in one row or column of it: not elsewhere there.
      for (const box of boxUnits) {
        const at = box.filter((i) => cand[i]! & b);
        if (at.length < 2) continue;
        const r = L.rowOf[at[0]!]!;
        const c = L.colOf[at[0]!]!;
        if (at.every((i) => L.rowOf[i] === r)) for (const i of rowUnits[r]!) if (!box.includes(i)) moved = strike(i, b) || moved;
        if (at.every((i) => L.colOf[i] === c)) for (const i of colUnits[c]!) if (!box.includes(i)) moved = strike(i, b) || moved;
      }
      // A number in a row or column that can only go in one box: not elsewhere in that box.
      for (const line of [...rowUnits, ...colUnits]) {
        const at = line.filter((i) => cand[i]! & b);
        if (at.length < 2) continue;
        const x = L.boxOf[at[0]!]!;
        if (at.every((i) => L.boxOf[i] === x)) for (const i of boxUnits[x]!) if (!line.includes(i)) moved = strike(i, b) || moved;
      }
    }
    return moved;
  };

  /** Naked and hidden subsets of size k in every unit. */
  const subsets = (k: number): boolean => {
    let moved = false;
    for (const unit of L.units) {
      const open = unit.filter((i) => !values[i]);
      if (open.length <= k) continue;
      // Naked: k cells whose numbers together are only k numbers.
      const small = open.filter((i) => POP[cand[i]!]! >= 2 && POP[cand[i]!]! <= k);
      for (const combo of combos(small, k)) {
        let union = 0;
        for (const i of combo) union |= cand[i]!;
        if (POP[union] !== k) continue;
        for (const i of open) if (!combo.includes(i)) moved = strike(i, union) || moved;
      }
      // Hidden: k numbers that can only go in the same k cells.
      const digits = range(n)
        .map((x) => x + 1)
        .filter((d) => {
          const c = open.filter((i) => cand[i]! & bit(d)).length;
          return c >= 2 && c <= k;
        });
      for (const combo of combos(digits, k)) {
        let mask = 0;
        for (const d of combo) mask |= bit(d);
        const where = open.filter((i) => cand[i]! & mask);
        if (where.length !== k) continue;
        for (const i of where) moved = strike(i, ~mask & L.all) || moved;
      }
    }
    return moved;
  };

  const xwing = (): boolean => {
    let moved = false;
    for (let d = 1; d <= n; d++) {
      const b = bit(d);
      for (const [lines, cross, posOf] of [
        [rowUnits, colUnits, L.colOf],
        [colUnits, rowUnits, L.rowOf],
      ] as const) {
        const pairs = lines.map((line) => line.filter((i) => cand[i]! & b).map((i) => posOf[i]!)).map((p) => (p.length === 2 ? p : null));
        for (let a = 0; a < n; a++)
          for (let z = a + 1; z < n; z++) {
            const pa = pairs[a];
            const pz = pairs[z];
            if (!pa || !pz || pa[0] !== pz[0] || pa[1] !== pz[1]) continue;
            for (const p of pa) for (const i of cross[p]!) if (!lines[a]!.includes(i) && !lines[z]!.includes(i)) moved = strike(i, b) || moved;
          }
      }
    }
    return moved;
  };

  while (left > 0) {
    if (cand.some((m, i) => !values[i] && m === 0)) return { level: 4, values };
    if (singles()) {
      hardest = Math.max(hardest, 1);
      continue;
    }
    if (locked() || subsets(2)) {
      hardest = Math.max(hardest, 2);
      continue;
    }
    if (subsets(3) || xwing()) {
      hardest = Math.max(hardest, 3);
      continue;
    }
    return { level: 4, values };
  }
  return { level: Math.max(hardest, 1), values };
}

function combos<T>(list: T[], k: number): T[][] {
  const out: T[][] = [];
  const pick = (from: number, acc: T[]) => {
    if (acc.length === k) {
      out.push(acc.slice());
      return;
    }
    for (let i = from; i <= list.length - (k - acc.length); i++) {
      acc.push(list[i]!);
      pick(i + 1, acc);
      acc.pop();
    }
  };
  pick(0, []);
  return out;
}

// ── Making puzzles ───────────────────────────────────────────────────────────────────────

/** How a difficulty is made: the fewest numbers to leave, and the kinds of step it may and must take. */
interface Recipe {
  /** Never fewer numbers shown than this. */
  floor: number;
  /** The hardest kind of step allowed (grade). */
  max: number;
  /** The hardest kind of step it must need. */
  min: number;
  /**
   * The hardest kind of step it's best to need. Puzzles that need it are rare, so it
   * tries a few times, and keeps one that needs `min` if none do.
   */
  prefer?: number;
  /** Puzzles to make before keeping the closest (TRIES if not given). */
  tries?: number;
}

const RECIPES: Record<Size, Partial<Record<Difficulty, Recipe>>> = {
  classic: {
    easy: { floor: 38, max: 1, min: 1 },
    medium: { floor: 30, max: 2, min: 1 },
    hard: { floor: 25, max: 2, min: 2 },
    expert: { floor: 22, max: 3, min: 2, prefer: 3, tries: 8 },
  },
  mini: {
    easy: { floor: 18, max: 1, min: 1 },
    medium: { floor: 13, max: 1, min: 1 },
    hard: { floor: 8, max: 2, min: 1 },
  },
};

export interface Puzzle {
  /** Its seed, and its name on the leaderboards: "level:12", "daily:2026-12-24", "classic:hard:k3x9". */
  key: string;
  size: Size;
  difficulty: Difficulty;
  shape: Shape;
  /** The numbers shown at the start, row by row; 0 for an empty cell. */
  givens: number[];
  /** The one answer. */
  solution: number[];
}

/** Takes numbers away in mirrored pairs while it keeps one answer and stays within the recipe. */
function carve(solution: number[], L: Layout, rand: () => number, recipe: Recipe): number[] {
  const grid = solution.slice();
  const last = L.cells - 1;
  const order = shuffle(
    range(L.cells).filter((i) => i <= last - i),
    rand,
  );
  let shown = L.cells;
  for (const i of order) {
    const j = last - i;
    const gone = i === j ? 1 : 2;
    if (shown - gone < recipe.floor) continue;
    const keep = [grid[i]!, grid[j]!];
    grid[i] = 0;
    grid[j] = 0;
    if (search(grid, L, 2) === 1 && grade(grid, L.shape) <= recipe.max) shown -= gone;
    else [grid[i], grid[j]] = keep;
  }
  // Then single numbers, if it's still easier than it should be: fewer numbers shown,
  // without the mirror, makes harder puzzles likelier.
  if (grade(grid, L.shape) < (recipe.prefer ?? recipe.min))
    for (const i of shuffle(
      range(L.cells).filter((k) => grid[k]),
      rand,
    )) {
      if (shown - 1 < recipe.floor) break;
      const keep = grid[i]!;
      grid[i] = 0;
      if (search(grid, L, 2) === 1 && grade(grid, L.shape) <= recipe.max) {
        shown--;
        if (grade(grid, L.shape) >= (recipe.prefer ?? recipe.min)) break;
      } else grid[i] = keep;
    }
  return grid;
}

/** Puzzles to make before keeping the closest to its recipe. */
const TRIES = 30;

/** The puzzle a seed makes, at a size and difficulty. Always the same for the same three. */
export function makePuzzle(key: string, size: Size, difficulty: Difficulty): Puzzle {
  const shape = SHAPES[size];
  const L = layoutOf(shape);
  const recipe = RECIPES[size][difficulty] ?? RECIPES[size].hard!;
  const rand = seededRandom(seedFrom(`ninefold:${size}:${difficulty}:${key}`));
  const want = recipe.prefer ?? recipe.min;
  let best: { givens: number[]; solution: number[]; miss: number } | null = null;
  for (let t = 0; t < (recipe.tries ?? TRIES); t++) {
    const solution = fullGrid(L, rand);
    const givens = carve(solution, L, rand, recipe);
    const g = grade(givens, shape);
    // Closest to the recipe first; between two as close, the one showing fewer numbers.
    const miss = (Math.max(0, want - g) + (g < recipe.min ? 10 : 0)) * 100 + givens.filter(Boolean).length;
    if (!best || miss < best.miss) best = { givens, solution, miss };
    if (g >= want) break;
  }
  return { key, size, difficulty, shape, givens: best!.givens, solution: best!.solution };
}

// ── Levels and days ──────────────────────────────────────────────────────────────────────

/** What level n is: endless, from minis to expert 9×9s. */
export function levelRecipe(n: number): { size: Size; difficulty: Difficulty } {
  if (n <= 2) return { size: 'mini', difficulty: 'easy' };
  if (n <= 4) return { size: 'mini', difficulty: 'medium' };
  if (n === 5) return { size: 'mini', difficulty: 'hard' };
  if (n <= 12) return { size: 'classic', difficulty: 'easy' };
  if (n <= 22) return { size: 'classic', difficulty: 'medium' };
  if (n <= 35) return { size: 'classic', difficulty: 'hard' };
  return { size: 'classic', difficulty: 'expert' };
}

/** Where the levels step up, for the level list. */
export const LEVEL_STEPS: { from: number; size: Size; difficulty: Difficulty }[] = [
  { from: 1, size: 'mini', difficulty: 'easy' },
  { from: 3, size: 'mini', difficulty: 'medium' },
  { from: 5, size: 'mini', difficulty: 'hard' },
  { from: 6, size: 'classic', difficulty: 'easy' },
  { from: 13, size: 'classic', difficulty: 'medium' },
  { from: 23, size: 'classic', difficulty: 'hard' },
  { from: 36, size: 'classic', difficulty: 'expert' },
];

export function levelPuzzle(n: number): Puzzle {
  const { size, difficulty } = levelRecipe(n);
  return makePuzzle(`level:${n}`, size, difficulty);
}

/** Today's is a 9×9 that gets harder through the week: easy on Monday, expert on Sunday. */
export function dailyDifficulty(day: string): Difficulty {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(y!, m! - 1, d!)).getUTCDay(); // 0 is Sunday
  return (['expert', 'easy', 'easy', 'medium', 'medium', 'hard', 'hard'] as const)[weekday]!;
}

export function dailyPuzzle(day: string): Puzzle {
  return makePuzzle(`daily:${day}`, 'classic', dailyDifficulty(day));
}

/** A key for a fresh quick or classic puzzle: "classic:hard:k3x9". */
export function freshKey(size: Size, difficulty: Difficulty, rand: () => number = Math.random): string {
  const id = Math.floor(rand() * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
  return `${size === 'mini' ? 'quick' : 'classic'}:${difficulty}:${id}`;
}

/** The size and difficulty in a quick or classic key, or null if it isn't one. */
export function parseFreshKey(key: unknown): { size: Size; difficulty: Difficulty } | null {
  if (typeof key !== 'string') return null;
  const m = /^(quick|classic):([a-z]+):[0-9a-z]{1,8}$/.exec(key);
  if (!m) return null;
  const size: Size = m[1] === 'quick' ? 'mini' : 'classic';
  return isDifficulty(size, m[2]) ? { size, difficulty: m[2] } : null;
}

// ── While playing ────────────────────────────────────────────────────────────────────────

/** Cells whose number is already in one of their rows, columns or boxes. */
export function clashes(values: number[], shape: Shape): Set<number> {
  const L = layoutOf(shape);
  const out = new Set<number>();
  for (const unit of L.units) {
    const seen = new Map<number, number>();
    for (const i of unit) {
      const d = values[i]!;
      if (!d) continue;
      const other = seen.get(d);
      if (other !== undefined) {
        out.add(i);
        out.add(other);
      } else seen.set(d, i);
    }
  }
  return out;
}

/** Units (rows, columns, boxes) that hold the right numbers all the way through. */
export function doneUnits(values: number[], solution: number[], shape: Shape): number[] {
  const L = layoutOf(shape);
  return L.units.map((u, k) => (u.every((i) => values[i] === solution[i]) ? k : -1)).filter((k) => k >= 0);
}

/** The numbers still possible in a cell, from the numbers around it. */
export function candidates(values: number[], i: number, shape: Shape): number {
  const L = layoutOf(shape);
  let used = 0;
  for (const p of L.peers[i]!) if (values[p]) used |= bit(values[p]!);
  return L.all & ~used;
}

/**
 * Where a hint goes: the picked cell if it's empty or wrong, or else the empty or wrong
 * cell with the fewest numbers possible (counting only right numbers around it).
 */
export function hintCell(values: number[], puzzle: Puzzle, picked: number | null): number | null {
  const wrong = (i: number) => values[i] !== puzzle.solution[i];
  if (picked !== null && !puzzle.givens[picked] && wrong(picked)) return picked;
  const right = values.map((v, i) => (v === puzzle.solution[i] ? v : 0));
  let best: number | null = null;
  let bestPop = 99;
  for (let i = 0; i < right.length; i++) {
    if (!wrong(i)) continue;
    const p = POP[candidates(right, i, puzzle.shape)]!;
    if (p < bestPop) {
      best = i;
      bestPop = p;
    }
  }
  return best;
}

/** Stars for a round: 3 with no hints or mistakes, 2 with one of either, 1 with more. */
export const starsFor = (hints: number, mistakes: number) => {
  const slips = hints + mistakes;
  return slips === 0 ? 3 : slips === 1 ? 2 : 1;
};
