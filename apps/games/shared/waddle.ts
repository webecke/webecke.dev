/**
 * Waddles: the rules and the puzzle maker. No React, so the tests can run it directly.
 *
 * A puzzle is a size × size grid split into `size` colored ice floes (regions). The
 * player puts one penguin in every row, every column and every floe, and no two
 * penguins may touch, not even at a corner.
 *
 * Puzzles come from a seed, so the same level or day gives everyone the same board.
 * Each has exactly one answer: the maker checks with a solver and reshapes the floes
 * until no other answer fits.
 */

export interface Puzzle {
  size: number;
  /** regions[row * size + col] is that square's floe, 0 to size - 1. */
  regions: number[];
  /** The answer: solution[row] is the column of that row's penguin. */
  solution: number[];
}

/**
 * What's on a square: nothing, a "no penguin here" mark, a penguin, or a question mark.
 * A question mark means nothing to the rules: it's a note, so people can point at a
 * square ("what about the ? one?").
 */
export type Square = 0 | 1 | 2 | 3;
export const EMPTY: Square = 0;
export const MARK: Square = 1;
export const PENGUIN: Square = 2;
export const QUESTION: Square = 3;

export const MIN_SIZE = 4;
export const MAX_SIZE = 10;

// ── Random numbers from a seed ─────────────────────────────────────────────────────────

/** A small, fast seeded generator (mulberry32): the same seed gives the same numbers. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turns a name like "level:12" into a seed (FNV-1a). */
export function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

// ── Solving ────────────────────────────────────────────────────────────────────────────

/**
 * Finds up to `limit` answers for these floes, each as the penguin's column per row.
 * One penguin per row and column means the only touching to rule out is between
 * neighboring rows, so each row's column must be at least 2 away from the last.
 *
 * Answers come in order (row by row, columns left to right). After each penguin it
 * checks that every floe still without one has an open square in a row below, and backs
 * out early if not. That only skips dead ends, so the answers and their order are the
 * same as without it, just found much faster.
 */
export function solve(size: number, regions: number[], limit = 2): number[][] {
  const found: number[][] = [];
  const cols: number[] = [];
  const all = (1 << size) - 1;
  // inRow[region * size + row]: the columns of that floe's squares in that row, as bits.
  const inRow = new Array<number>(size * size).fill(0);
  regions.forEach((region, cell) => (inRow[region * size + Math.floor(cell / size)]! |= 1 << cell % size));
  let usedCols = 0;
  let usedRegions = 0;

  /** Whether every floe without a penguin can still get one, below `row`. */
  const open = (row: number): boolean => {
    const free = all & ~usedCols;
    // The row just below can't use the squares touching this row's penguin.
    const next = free & ~((7 << cols[row]!) >> 1);
    for (let region = 0; region < size; region++) {
      if (usedRegions & (1 << region)) continue;
      let room = row + 1 < size && (inRow[region * size + row + 1]! & next) !== 0;
      for (let r = row + 2; !room && r < size; r++) room = (inRow[region * size + r]! & free) !== 0;
      if (!room) return false;
    }
    return true;
  };

  const place = (row: number): void => {
    if (row === size) {
      found.push([...cols]);
      return;
    }
    for (let col = 0; col < size && found.length < limit; col++) {
      if (usedCols & (1 << col)) continue;
      if (row > 0 && Math.abs(col - cols[row - 1]!) < 2) continue;
      const region = regions[row * size + col]!;
      if (usedRegions & (1 << region)) continue;
      cols[row] = col;
      usedCols |= 1 << col;
      usedRegions |= 1 << region;
      if (open(row)) place(row + 1);
      usedCols &= ~(1 << col);
      usedRegions &= ~(1 << region);
    }
  };
  place(0);
  return found;
}

// ── Making puzzles ─────────────────────────────────────────────────────────────────────

/** A random answer: one penguin per row and column, none touching. */
function randomAnswer(size: number, rand: () => number): number[] {
  const cols: number[] = [];
  const used = new Set<number>();
  const place = (row: number): boolean => {
    if (row === size) return true;
    for (const col of shuffle([...Array(size).keys()], rand)) {
      if (used.has(col) || (row > 0 && Math.abs(col - cols[row - 1]!) < 2)) continue;
      cols[row] = col;
      used.add(col);
      if (place(row + 1)) return true;
      used.delete(col);
    }
    return false;
  };
  if (!place(0)) throw new Error(`No answer fits a ${size}×${size} board`);
  return cols;
}

/** The squares up, down, left and right of this one. */
function sides(size: number, cell: number): number[] {
  const r = Math.floor(cell / size);
  const c = cell % size;
  const out: number[] = [];
  if (r > 0) out.push(cell - size);
  if (r < size - 1) out.push(cell + size);
  if (c > 0) out.push(cell - 1);
  if (c < size - 1) out.push(cell + 1);
  return out;
}

/**
 * Grows one floe from each penguin of the answer until every square belongs to one.
 * With `minFloe` above 1, floes still smaller than that grow first, whenever they can.
 */
function growFloes(size: number, answer: number[], rand: () => number, minFloe = 1): number[] {
  const regions = new Array<number>(size * size).fill(-1);
  answer.forEach((col, row) => (regions[row * size + col] = row));
  const sizes = new Array<number>(size).fill(1);
  const small = (cell: number) => regions[cell]! >= 0 && sizes[regions[cell]!]! < minFloe;
  let left = size * size - size;
  while (left > 0) {
    const edge: number[] = [];
    regions.forEach((reg, cell) => {
      if (reg === -1 && sides(size, cell).some((n) => regions[n]! >= 0)) edge.push(cell);
    });
    // Ordinary boards never take this step, so they come out as they always have.
    const smallEdge = minFloe > 1 ? edge.filter((cell) => sides(size, cell).some(small)) : [];
    const growSmall = smallEdge.length > 0;
    const from = growSmall ? smallEdge : edge;
    const cell = from[Math.floor(rand() * from.length)]!;
    const options = sides(size, cell).filter((n) => (growSmall ? small(n) : regions[n]! >= 0));
    regions[cell] = regions[options[Math.floor(rand() * options.length)]!]!;
    sizes[regions[cell]!]!++;
    left--;
  }
  return regions;
}

/** How many squares the smallest floe has. */
export function smallestFloe(puzzle: Puzzle): number {
  const counts = new Array<number>(puzzle.size).fill(0);
  for (const r of puzzle.regions) counts[r]!++;
  return Math.min(...counts);
}

/** Whether `region` stays in one piece without `cell`, starting from `from`. */
function staysWhole(size: number, regions: number[], region: number, cell: number, from: number): boolean {
  const total = regions.filter((r) => r === region).length - 1;
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length) {
    for (const n of sides(size, queue.pop()!)) {
      if (n !== cell && regions[n] === region && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen.size === total;
}

/**
 * For hard boards: gives the floe holding `cell` one more square, taken from a neighboring
 * floe that has more than `minFloe`, so the floe can then give `cell` away and still be
 * big enough and in one piece. The square taken is never one of either answer's penguins,
 * and the floe it comes from stays in one piece. False if no square will do.
 */
function refill(size: number, regions: number[], answer: number[], other: number[], cell: number, minFloe: number, rand: () => number): boolean {
  const from = regions[cell]!;
  const anchor = from * size + answer[from]!;
  const penguins = new Set([...answer.map((col, row) => row * size + col), ...other.map((col, row) => row * size + col)]);
  const count = (floe: number) => regions.filter((r) => r === floe).length;
  const options = shuffle(
    regions.flatMap((floe, c) => (floe !== from && !penguins.has(c) && sides(size, c).some((n) => regions[n] === from) ? [c] : [])),
    rand,
  );
  for (const c of options) {
    const donor = regions[c]!;
    if (count(donor) <= minFloe) continue;
    if (!staysWhole(size, regions, donor, c, donor * size + answer[donor]!)) continue;
    regions[c] = from;
    if (staysWhole(size, regions, from, cell, anchor)) return true;
    regions[c] = donor;
  }
  return false;
}

/**
 * Reshapes the floes until the answer is the only one. Each time the solver finds
 * another answer, a square holding one of its penguins (never one of ours) moves to a
 * neighboring floe. That floe then holds two of the other answer's penguins, so it no
 * longer fits, while ours still does. Gives up (false) if it gets stuck.
 */
function makeUnique(size: number, regions: number[], answer: number[], rand: () => number, minFloe = 1): boolean {
  for (let step = 0; step < size * size * 2; step++) {
    const other = solve(size, regions, 2).find((s) => s.some((col, row) => col !== answer[row]));
    if (!other) return true;
    let moved = false;
    const rows = shuffle(
      other.flatMap((col, row) => (col !== answer[row] ? [row] : [])),
      rand,
    );
    for (const row of rows) {
      const cell = row * size + other[row]!;
      const from = regions[cell]!;
      // While growing and reshaping, a floe's id is the row of its penguin in our answer,
      // and that square never moves, so it's where the floe must stay joined to.
      const anchor = from * size + answer[from]!;
      // A hard board's floes never shrink below minFloe squares: a floe that small takes
      // a square from a bigger neighbor first, so it can give this one up.
      if (minFloe > 1 && regions.filter((r) => r === from).length <= minFloe && !refill(size, regions, answer, other, cell, minFloe, rand)) continue;
      if (!staysWhole(size, regions, from, cell, anchor)) continue;
      const to = shuffle(sides(size, cell).map((n) => regions[n]!).filter((r) => r !== from), rand)[0];
      if (to === undefined) continue;
      regions[cell] = to;
      moved = true;
      break;
    }
    if (!moved) return false;
  }
  return false;
}

/** How hard levels are made: no floe smaller than this many squares. */
export const HARD_MIN_FLOE = 3;

export interface MakeOptions {
  /** A hard board: no floe smaller than HARD_MIN_FLOE squares. Ordinary boards often have floes of one or two, which give penguins away. */
  hard?: boolean;
}

/**
 * Makes the puzzle for a seed: always the same one for the same size, seed and options.
 * An ordinary board never depends on the hard-board code, so boards already played stay
 * exactly as they were.
 */
export function makePuzzle(size: number, seed: number, { hard = false }: MakeOptions = {}): Puzzle {
  if (!Number.isInteger(size) || size < MIN_SIZE || size > MAX_SIZE) throw new Error(`Boards are ${MIN_SIZE}×${MIN_SIZE} to ${MAX_SIZE}×${MAX_SIZE}`);
  const minFloe = hard ? HARD_MIN_FLOE : 1;
  const rand = seededRandom(seed);
  for (;;) {
    const answer = randomAnswer(size, rand);
    const regions = growFloes(size, answer, rand, minFloe);
    if (!makeUnique(size, regions, answer, rand, minFloe)) continue;
    // A floe that got boxed in before it could reach minFloe: start again.
    if (hard && smallestFloe({ size, regions, solution: answer }) < minFloe) continue;
    // Give the floes a random order, so the colors don't follow the rows.
    const order = shuffle([...Array(size).keys()], rand);
    return { size, regions: regions.map((r) => order[r]!), solution: answer };
  }
}

// ── Playing ────────────────────────────────────────────────────────────────────────────

export function emptyBoard(size: number): Square[] {
  return new Array<Square>(size * size).fill(EMPTY);
}

/** A second tap on the same square this soon (in milliseconds) makes it a penguin. */
export const DOUBLE_TAP_MS = 500;

/** The last single tap: which square, and when (milliseconds, any steady clock). */
export interface Tap {
  cell: number;
  at: number;
}

/**
 * What a tap does. A single tap marks an empty square (×) and clears anything else.
 * A second tap on the same square within DOUBLE_TAP_MS makes a penguin, whatever the
 * square was before the first tap. Keep the returned `tap` for the next call: it's null
 * after a double tap, so a third tap starts afresh.
 */
export function tapSquare(square: Square, previous: Tap | null, cell: number, now: number): { square: Square; tap: Tap | null; double: boolean } {
  const gap = previous && previous.cell === cell ? now - previous.at : Infinity;
  if (gap >= 0 && gap < DOUBLE_TAP_MS) return { square: PENGUIN, tap: null, double: true };
  return { square: square === EMPTY ? MARK : EMPTY, tap: { cell, at: now }, double: false };
}

/** Holding a finger on a square this long (milliseconds) puts a question mark on it. */
export const HOLD_MS = 1000;

/** What holding a square does: an empty or marked square gets a question mark; penguins and question marks stay. */
export function holdSquare(square: Square): Square {
  return square === EMPTY || square === MARK ? QUESTION : square;
}

/**
 * The squares to show as breaking a rule: every square of a row, column or floe with
 * more than one penguin, and any two penguins that touch.
 */
export function clashes(puzzle: Puzzle, board: Square[]): Set<number> {
  const { size, regions } = puzzle;
  const out = new Set<number>();
  const penguins = board.flatMap((s, i) => (s === PENGUIN ? [i] : []));
  const groups: [string, (cell: number) => number][] = [
    ['row', (cell) => Math.floor(cell / size)],
    ['col', (cell) => cell % size],
    ['floe', (cell) => regions[cell]!],
  ];
  for (const [, key] of groups) {
    const count = new Map<number, number>();
    for (const p of penguins) count.set(key(p), (count.get(key(p)) ?? 0) + 1);
    for (let cell = 0; cell < size * size; cell++) if ((count.get(key(cell)) ?? 0) > 1) out.add(cell);
  }
  for (const a of penguins) {
    for (const b of penguins) {
      if (b <= a) continue;
      const dr = Math.abs(Math.floor(a / size) - Math.floor(b / size));
      const dc = Math.abs((a % size) - (b % size));
      if (dr <= 1 && dc <= 1) {
        out.add(a);
        out.add(b);
      }
    }
  }
  return out;
}

/** Solved: a penguin in every row and none breaking a rule. */
export function isSolved(puzzle: Puzzle, board: Square[]): boolean {
  const penguins = board.filter((s) => s === PENGUIN).length;
  return penguins === puzzle.size && clashes(puzzle, board).size === 0;
}

/** Lives mode: how many wrong penguins you can place before the round is over. */
export const LIVES = 3;

// ── Turning the board ──────────────────────────────────────────────────────────────────

/** The eight ways to turn or flip a square board: 0 is as made, 1–3 quarter turns, 4–7 those flipped. */
export const TURNS = 8;

/** Where square (row, col) lands when the board is turned `turn` (0 to 7). */
export function turnSquare(size: number, turn: number, row: number, col: number): [number, number] {
  const n = size - 1;
  // Flip first (mirror left to right), then turn clockwise a quarter at a time.
  let [r, c] = turn >= 4 ? [row, n - col] : [row, col];
  for (let i = 0; i < turn % 4; i++) [r, c] = [c, n - r];
  return [r, c];
}

/**
 * The same puzzle, turned or flipped: the same floe shapes and the same answer, seen
 * from another side. Rows, columns, floes and touching all survive a turn, so it still
 * has exactly one answer.
 */
export function turnPuzzle(puzzle: Puzzle, turn: number): Puzzle {
  const { size } = puzzle;
  const regions = new Array<number>(size * size);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const [r, c] = turnSquare(size, turn, row, col);
      regions[r * size + c] = puzzle.regions[row * size + col]!;
    }
  }
  const solution = new Array<number>(size);
  puzzle.solution.forEach((col, row) => {
    const [r, c] = turnSquare(size, turn, row, col);
    solution[r] = c;
  });
  return { size, regions, solution };
}

/** The squares where the answer's penguins go. */
export function answerCells(puzzle: Puzzle): Set<number> {
  return new Set(puzzle.solution.map((col, row) => row * puzzle.size + col));
}

/**
 * Lives mode checks each penguin the moment it's placed. A wrong one comes straight
 * off (the square gets a × instead) and is reported in `wrong`, to cost a life. A right
 * one is locked in: nothing takes it off again.
 */
export function checkPlacement(puzzle: Puzzle, before: Square[], next: Square[]): { board: Square[]; wrong: number[] } {
  const right = answerCells(puzzle);
  const board = [...next];
  const wrong: number[] = [];
  board.forEach((s, i) => {
    if (before[i] === PENGUIN && right.has(i)) board[i] = PENGUIN;
    else if (s === PENGUIN && before[i] !== PENGUIN && !right.has(i)) {
      board[i] = MARK;
      wrong.push(i);
    }
  });
  return { board, wrong };
}

/**
 * The squares a penguin rules out: the rest of its row, its column and its floe, and the
 * eight squares around it.
 */
export function ruledOut(puzzle: Puzzle, cell: number): number[] {
  const { size, regions } = puzzle;
  const row = Math.floor(cell / size);
  const col = cell % size;
  const out: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if (i === cell) continue;
    const r = Math.floor(i / size);
    const c = i % size;
    if (r === row || c === col || regions[i] === regions[cell] || (Math.abs(r - row) <= 1 && Math.abs(c - col) <= 1)) out.push(i);
  }
  return out;
}

/**
 * Super penguin: when a change puts a penguin down, every empty square it rules out
 * gets a ×. Penguins and marks already there stay as they are.
 */
export function superMarks(puzzle: Puzzle, before: Square[], after: Square[]): Square[] {
  const board = [...after];
  after.forEach((s, cell) => {
    if (s !== PENGUIN || before[cell] === PENGUIN) return;
    for (const i of ruledOut(puzzle, cell)) if (board[i] === EMPTY) board[i] = MARK;
  });
  return board;
}

/** How a change on the board feels on a phone that can buzz (see src/games/waddle/haptics.ts). */
export type Feel = 'tick' | 'buzz' | 'celebrate';

/**
 * What a change on the board should feel like: a stronger buzz when a wrong penguin cost
 * a life, a celebration when it solved the puzzle, a tick when it placed a × or a penguin,
 * and nothing when it only cleared squares.
 */
export function feelFor(before: Square[], after: Square[], { wrong, solved }: { wrong: number; solved: boolean }): Feel | null {
  if (wrong > 0) return 'buzz';
  if (solved) return 'celebrate';
  return after.some((s, i) => s !== EMPTY && s !== before[i]) ? 'tick' : null;
}

export type Hint =
  | { kind: 'wrong-penguin'; cell: number }
  | { kind: 'wrong-mark'; cell: number }
  | { kind: 'penguin-here'; cell: number };

/**
 * A nudge: first a penguin in the wrong place, then a mark on a square that needs a
 * penguin, then where the next missing penguin goes. Null once it's solved.
 */
export function hint(puzzle: Puzzle, board: Square[]): Hint | null {
  const right = answerCells(puzzle);
  const wrong = board.findIndex((s, i) => s === PENGUIN && !right.has(i));
  if (wrong >= 0) return { kind: 'wrong-penguin', cell: wrong };
  const marked = board.findIndex((s, i) => s === MARK && right.has(i));
  if (marked >= 0) return { kind: 'wrong-mark', cell: marked };
  const missing = [...right].find((i) => board[i] !== PENGUIN);
  return missing === undefined ? null : { kind: 'penguin-here', cell: missing };
}
