/**
 * Waddles' grader: solves a board the way a person does, with no guessing, and says the
 * hardest kind of step it needed. Hard levels are boards that need counting or a what-if
 * (see levels.ts), and every board from level 50 must be solvable this way at all.
 *
 * The steps come in four tiers, cheapest first, after Michael Spiegel's "Queens Without
 * Backtracking", which solved all 667 published LinkedIn Queens boards with them
 * (https://mspiegel.github.io/queens-without-backtracking/). Waddles' rules are the same
 * as Queens'. Each step is sound: it only rules squares out, or puts down a penguin that
 * has to be there.
 *
 *  1. Basics. A penguin rules out its row, column, floe and the squares around it. A row,
 *     column or floe with one open square left gets its penguin there. A floe whose open
 *     squares are all in one row (or column) rules out the rest of that row, and a row
 *     (or column) whose open squares are all in one floe rules out the rest of that floe.
 *  2. Shapes. A square that would rule out every open square of some row, column or floe
 *     can't hold a penguin. This is the general form of Spiegel's 27 shape rules and of
 *     Krazydad's "Rule of Nosy Neighbors".
 *  3. Counting. If n floes have all their open squares in the same n rows (or columns),
 *     those rows hold exactly those floes' penguins, so nothing else in them can.
 *     Krazydad calls it "Container Cabals".
 *  4. What-if. Putting a penguin on a square, then two rounds of the basics, runs into a
 *     dead end (a row, column or floe with nowhere left, or two penguins that clash), so
 *     the square is out. Capped at two rounds: past that it's search, not reasoning.
 *
 * A board none of these can finish needs guessing.
 */
import type { Puzzle } from './waddle';

export const BASICS = 1;
export const SHAPES = 2;
export const COUNTING = 3;
export const WHAT_IF = 4;
/** Stuck: the four tiers can't finish it, so it needs guessing. */
export const GUESSING = 5;
export type Grade = typeof BASICS | typeof SHAPES | typeof COUNTING | typeof WHAT_IF | typeof GUESSING;

/** How many rounds of the basics a what-if may run. */
export const WHAT_IF_ROUNDS = 2;

/** Everything about a board that doesn't change while solving it. */
interface Layout {
  size: number;
  regions: number[];
  /** Every row, then every column, then every floe, as lists of squares. */
  units: number[][];
  /** unitsOf[cell]: the row, column and floe it's in (indexes into units). */
  unitsOf: number[][];
  /** kills[cell]: what a penguin there rules out. */
  kills: number[][];
  /** attacks[a * cells + b]: a penguin on a rules out b. */
  attacks: Uint8Array;
}

function layout({ size, regions }: Puzzle): Layout {
  const cells = size * size;
  const units: number[][] = [];
  for (let r = 0; r < size; r++) units.push(Array.from({ length: size }, (_, c) => r * size + c));
  for (let c = 0; c < size; c++) units.push(Array.from({ length: size }, (_, r) => r * size + c));
  for (let f = 0; f < size; f++) units.push(regions.flatMap((x, i) => (x === f ? [i] : [])));
  const unitsOf = Array.from({ length: cells }, (_, i) => [Math.floor(i / size), size + (i % size), 2 * size + regions[i]!]);
  const attacks = new Uint8Array(cells * cells);
  const kills: number[][] = [];
  for (let a = 0; a < cells; a++) {
    const ra = Math.floor(a / size);
    const ca = a % size;
    const list: number[] = [];
    for (let b = 0; b < cells; b++) {
      if (a === b) continue;
      const rb = Math.floor(b / size);
      const cb = b % size;
      if (ra === rb || ca === cb || regions[a] === regions[b] || (Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1)) {
        attacks[a * cells + b] = 1;
        list.push(b);
      }
    }
    kills.push(list);
  }
  return { size, regions, units, unitsOf, kills, attacks };
}

/** Where a solve stands: which squares are still open, and where the penguins are. */
interface State {
  open: Uint8Array;
  penguin: Uint8Array;
  /** Set when something has gone wrong: only ever in a what-if. */
  broken: boolean;
}

const copy = (s: State): State => ({ open: s.open.slice(), penguin: s.penguin.slice(), broken: s.broken });

function hasPenguin(s: State, unit: number[]): boolean {
  for (const i of unit) if (s.penguin[i]) return true;
  return false;
}

function openIn(s: State, unit: number[]): number[] {
  const out: number[] = [];
  for (const i of unit) if (s.open[i]) out.push(i);
  return out;
}

function place(L: Layout, s: State, cell: number) {
  // A penguin where one is ruled out, or two in one row, column or floe: a dead end.
  if (!s.open[cell] || L.unitsOf[cell]!.some((u) => hasPenguin(s, L.units[u]!))) {
    s.broken = true;
    return;
  }
  s.penguin[cell] = 1;
  s.open[cell] = 0;
  for (const i of L.kills[cell]!) s.open[i] = 0;
}

/** A row, column or floe with no penguin and nowhere left to put one. */
function deadEnd(L: Layout, s: State): boolean {
  if (s.broken) return true;
  for (const u of L.units) if (!hasPenguin(s, u) && openIn(s, u).length === 0) return true;
  return false;
}

function penguins(s: State): number {
  let n = 0;
  for (const p of s.penguin) n += p;
  return n;
}

// ── Tier 1: basics ─────────────────────────────────────────────────────────────────────

/** One open square left in a row, column or floe: its penguin goes there. Places every one it finds. */
function singles(L: Layout, s: State): boolean {
  let changed = false;
  for (const u of L.units) {
    if (hasPenguin(s, u)) continue;
    const open = openIn(s, u);
    if (open.length === 1) {
      place(L, s, open[0]!);
      changed = true;
      if (s.broken) return true;
    }
  }
  return changed;
}

/**
 * A floe whose open squares share one row (or column) rules out the rest of that line;
 * a line whose open squares are all in one floe rules out the rest of that floe.
 */
function confined(L: Layout, s: State): boolean {
  const { size } = L;
  let changed = false;
  const lineOf = [(c: number) => Math.floor(c / size), (c: number) => size + (c % size)];
  for (let f = 0; f < size; f++) {
    const floe = L.units[2 * size + f]!;
    if (hasPenguin(s, floe)) continue;
    const open = openIn(s, floe);
    if (!open.length) continue;
    for (const line of lineOf) {
      const first = line(open[0]!);
      if (!open.every((c) => line(c) === first)) continue;
      for (const i of L.units[first]!) if (s.open[i] && L.regions[i] !== f) (s.open[i] = 0), (changed = true);
    }
  }
  for (let u = 0; u < 2 * size; u++) {
    const unit = L.units[u]!;
    if (hasPenguin(s, unit)) continue;
    const open = openIn(s, unit);
    if (!open.length) continue;
    const f = L.regions[open[0]!]!;
    if (!open.every((c) => L.regions[c] === f)) continue;
    for (const i of L.units[2 * size + f]!) if (s.open[i] && !unit.includes(i)) (s.open[i] = 0), (changed = true);
  }
  return changed;
}

function basics(L: Layout, s: State): boolean {
  const a = singles(L, s);
  if (s.broken) return true;
  const b = confined(L, s);
  return a || b;
}

// ── Tier 2: shapes ─────────────────────────────────────────────────────────────────────

/** A square that would rule out every open square of some row, column or floe is out. */
function shapes(L: Layout, s: State): boolean {
  const cells = L.size * L.size;
  let changed = false;
  for (const u of L.units) {
    if (hasPenguin(s, u)) continue;
    const open = openIn(s, u);
    if (!open.length) continue;
    for (let c = 0; c < cells; c++) {
      if (!s.open[c] || open.includes(c)) continue;
      const row = c * cells;
      if (open.every((o) => L.attacks[row + o])) (s.open[c] = 0), (changed = true);
    }
  }
  return changed;
}

// ── Tier 3: counting ───────────────────────────────────────────────────────────────────

function bits(n: number): number {
  let c = 0;
  while (n) (n &= n - 1), c++;
  return c;
}

/**
 * n floes whose open squares all lie in the same n rows (or columns): every other floe's
 * squares in those rows are out. Looks at every group of floes without a penguin.
 */
function counting(L: Layout, s: State): boolean {
  const { size } = L;
  const free: number[] = [];
  for (let f = 0; f < size; f++) if (!hasPenguin(s, L.units[2 * size + f]!)) free.push(f);
  const n = free.length;
  let changed = false;
  for (const lineOf of [(c: number) => Math.floor(c / size), (c: number) => c % size]) {
    // linesOf[k]: the rows (or columns) floe free[k] still has open squares in, as bits.
    const linesOf = free.map((f) => {
      let m = 0;
      for (const c of L.units[2 * size + f]!) if (s.open[c]) m |= 1 << lineOf(c);
      return m;
    });
    for (let group = 1; group < (1 << n) - 1; group++) {
      const k = bits(group);
      if (k < 2) continue; // One floe in one line is the basics' confined step.
      let lines = 0;
      for (let b = 0; b < n; b++) if (group & (1 << b)) lines |= linesOf[b]!;
      if (bits(lines) !== k) continue;
      for (let b = 0; b < n; b++) {
        if (group & (1 << b)) continue;
        for (const c of L.units[2 * size + free[b]!]!) if (s.open[c] && lines & (1 << lineOf(c))) (s.open[c] = 0), (changed = true);
      }
      if (changed) return true;
    }
  }
  return changed;
}

// ── Tier 4: what-if ────────────────────────────────────────────────────────────────────

/** A square where a penguin, then up to WHAT_IF_ROUNDS rounds of the basics, hits a dead end, is out. */
function whatIf(L: Layout, s: State): boolean {
  const cells = L.size * L.size;
  for (let c = 0; c < cells; c++) {
    if (!s.open[c]) continue;
    const t = copy(s);
    place(L, t, c);
    for (let round = 0; round < WHAT_IF_ROUNDS && !deadEnd(L, t); round++) if (!basics(L, t)) break;
    if (deadEnd(L, t)) {
      s.open[c] = 0;
      return true;
    }
  }
  return false;
}

// ── Grading ────────────────────────────────────────────────────────────────────────────

const TIERS: [Grade, (L: Layout, s: State) => boolean][] = [
  [BASICS, basics],
  [SHAPES, shapes],
  [COUNTING, counting],
  [WHAT_IF, whatIf],
];

export interface Graded {
  grade: Grade;
  /** How many times each tier made progress, by grade (index 1 to 4). */
  steps: number[];
}

export interface Attempt {
  /** Every penguin it put down, and every square still open, when it finished or got stuck. */
  penguins: number[];
  open: number[];
  solved: boolean;
  /** The hardest tier it used. */
  hardest: Grade;
  steps: number[];
}

/**
 * Solves as far as the tiers up to `upTo` go, always using the cheapest one that makes
 * progress. For the tests: what each tier reaches, and that none rules out the answer.
 */
export function attempt(puzzle: Puzzle, upTo: Grade = WHAT_IF): Attempt {
  const L = layout(puzzle);
  const cells = puzzle.size * puzzle.size;
  const s: State = { open: new Uint8Array(cells).fill(1), penguin: new Uint8Array(cells), broken: false };
  const steps = [0, 0, 0, 0, 0];
  let hardest: Grade = BASICS;
  const tiers = TIERS.filter(([g]) => g <= upTo);
  while (penguins(s) < puzzle.size && !deadEnd(L, s)) {
    const tier = tiers.find(([, step]) => step(L, s));
    if (!tier) break;
    steps[tier[0]]!++;
    if (tier[0] > hardest) hardest = tier[0];
  }
  const list = (a: Uint8Array) => [...a.keys()].filter((i) => a[i]);
  return { penguins: list(s.penguin), open: list(s.open), solved: penguins(s) === puzzle.size && !deadEnd(L, s), hardest, steps };
}

/**
 * Solves the board with the four tiers and gives the hardest it needed: GUESSING if they
 * can't finish it, or (which a board with one answer never does) they reach something
 * other than the answer.
 */
export function gradeDetail(puzzle: Puzzle): Graded {
  const a = attempt(puzzle);
  const right = a.solved && puzzle.solution.every((col, row) => a.penguins.includes(row * puzzle.size + col));
  return { grade: right ? a.hardest : GUESSING, steps: a.steps };
}

/** The hardest tier a board needs, or GUESSING if it can't be solved without guessing. */
export function grade(puzzle: Puzzle): Grade {
  return gradeDetail(puzzle).grade;
}
