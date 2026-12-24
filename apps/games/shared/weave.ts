/**
 * Spellweave's rules (no React): a match-3 game played level by level. The levels and
 * their map are in `weave-levels.ts`; this is one level being played.
 *
 * Swap two gems side by side to line up three or more of a kind. They clear, and every
 * hex stone beside a gem a match clears cracks. A bigger match leaves a **charged gem**
 * where it was made, which goes off when it's matched or caught in another blast:
 *
 * - 4 in a line: a **Fire** gem, which burns the row (or column) it was made in;
 * - an L or a T: a **Nova** gem, which blasts the 3×3 around it;
 * - a 2×2 square: a **Wisp** gem, which pops the gems beside it and flies to a goal;
 * - 5 or more in a line: a **Storm** orb, no kind of its own: swap it with a gem to strike
 *   every gem of that kind.
 *
 * Swap two charged gems together for a bigger spell (Fire and Fire burn a cross, Fire and
 * Nova three rows and three columns, Nova and Nova a 5×5, a Wisp carries the other one to
 * its goal, Storm and a charged gem charges every gem of that kind, two Storms clear the
 * board).
 *
 * What a level asks: a score, a number of one kind of gem, every hex stone broken, every
 * **glyph** (marks on the board under the gems, one or two deep) faded, or **relics**
 * brought down to the bottom. Some levels' hex **rises**: every few moves the board moves
 * up a row and a row of hex comes in at the bottom; hex pushed off the top loses the level.
 * Each level has so many moves, and one swap is one move however long its cascades run.
 * Finish its goals and every move left becomes a Fire gem, and every charged gem on the
 * board goes off (the **surge**); the score then earns one to three stars. A level whose
 * only goal is a score plays all its moves instead: reaching the score doesn't end it.
 *
 * The board is COLS × ROWS, one array, row by row from the top. Some cells are closed
 * (`open` false): nothing is ever there, and what falls passes over them. A move resolves
 * at once; `frames` keeps each stage (the swap, each clear, each fall…) so the page can
 * play them back. Like the arcade games, these functions change the state they're given.
 */
import { Dice } from './arcade';

export const COLS = 7;
export const ROWS = 9;
export const CELLS = COLS * ROWS;
/** Kinds of gem there are. A level uses the first 4 or all 5. */
export const KINDS = 5;
export const KIND_NAMES = ['Flame', 'Tide', 'Spark', 'Leaf', 'Dusk'] as const;

/** What a charged gem does. */
export type Power = 'fire-h' | 'fire-v' | 'nova' | 'wisp';

export interface Gem {
  id: number;
  kind: 'gem';
  /** 0 to KINDS - 1. */
  color: number;
  power?: Power;
}
/** Made by 5 in a line; no kind of its own. */
export interface Storm {
  id: number;
  kind: 'storm';
}
export interface Hex {
  id: number;
  kind: 'hex';
  /** Cracks it takes to break: 1 to 3. */
  hp: number;
}
/** Brought down to the bottom row to collect. Nothing breaks it. */
export interface Relic {
  id: number;
  kind: 'relic';
}
export type Piece = Gem | Storm | Hex | Relic;
export type Grid = (Piece | null)[];

export type Goal =
  | { kind: 'score'; target: number }
  | { kind: 'gems'; color: number; count: number }
  | { kind: 'hex'; count: number }
  | { kind: 'glyph'; count: number }
  | { kind: 'relic'; count: number };

/**
 * A level, as `weave-levels.ts` writes it. `layout` is ROWS lines of COLS characters:
 *
 *     .  a gem             #  a closed cell
 *     x  hex (1 crack)     X  hex (2)          H  hex (3)
 *     g  glyph             G  glyph, 2 deep
 *     a  hex on a glyph    b  hex (2) on a glyph
 *     r  a relic
 */
export interface Level {
  n: number;
  moves: number;
  /** How many kinds of gem: 4 or 5. */
  colors: number;
  layout: string[];
  /** Score, gems or relic goals; hex and glyph goals are counted from the layout. */
  goals: Goal[];
  /** Scores for one, two and three stars. One star needs only the goals (and a score goal's score). */
  stars: [number, number, number];
  /** Relics in all, if it has relics: some start on the board, the rest fall in. */
  relics?: number;
  /** Moves between rises, if its hex rises, and how many hex stones a rising row brings. */
  rise?: { every: number; hex: number };
}

/** What a level's goals have left, in the order of its goals. */
export interface GoalLeft {
  goal: Goal;
  left: number;
}

/** A piece a stage cleared or cracked. */
export interface Hit {
  at: number;
  piece: Piece;
  /** Gone (true), or a hex stone only cracked. */
  broke: boolean;
}

/** A spell going off, for the page to draw. */
export type Blast =
  | { kind: 'row' | 'col' | 'nova' | 'self'; at: number; size?: number }
  | { kind: 'storm'; at: number; color: number; targets: number[] }
  | { kind: 'wisp'; at: number; to: number }
  | { kind: 'all'; at: number };

/** A charged gem a match made, and the cells that made it (they gather into it). */
export interface Made {
  at: number;
  piece: Gem | Storm;
  from: number[];
}

export type Frame =
  | { kind: 'swap'; grid: Grid; a: number; b: number }
  | {
      kind: 'clear';
      grid: Grid;
      glyph: number[];
      chain: number;
      points: number;
      score: number;
      hits: Hit[];
      blasts: Blast[];
      made: Made[];
      /** Cells whose glyph faded a layer. */
      faded: number[];
      goals: number[];
    }
  | { kind: 'charge'; grid: Grid; cells: number[] }
  | { kind: 'fall'; grid: Grid }
  | { kind: 'collect'; grid: Grid; cells: number[]; points: number; score: number; goals: number[] }
  | { kind: 'rise'; grid: Grid; glyph: number[]; broke: boolean }
  | { kind: 'shuffle'; grid: Grid }
  | { kind: 'won'; score: number }
  | { kind: 'surge'; grid: Grid; cells: number[]; points: number; score: number }
  | { kind: 'end'; won: boolean; stars: number; score: number };

export interface WeaveState {
  level: number;
  seed: number;
  grid: Grid;
  open: boolean[];
  /** Glyph layers on each cell. */
  glyph: number[];
  colors: number;
  nextId: number;
  movesLeft: number;
  moves: number;
  score: number;
  goals: GoalLeft[];
  /** Relics still to fall in. */
  relicsToCome: number;
  rise: { every: number; hex: number } | null;
  untilRise: number;
  stars: [number, number, number];
  phase: 'play' | 'won' | 'lost';
  /** Why a level was lost: out of moves, or the hex reached the top. */
  lostTo: 'moves' | 'hex' | null;
  /** Stars earned, once it's won. */
  earned: number;
  /** What the last call did, stage by stage. */
  frames: Frame[];
}

/** Cascades multiply what a stage scores by how far down the chain it is, up to this. */
export const MOST_CHAIN = 5;
/** Points for things. */
export const POINTS = { gem: 20, hex: 60, crack: 20, glyph: 50, made: 60, relic: 500, surge: 300 } as const;

// ---------------------------------------------------------------------------------------
// The board's geometry.

export const rowOf = (i: number) => Math.floor(i / COLS);
export const colOf = (i: number) => i % COLS;
export const at = (row: number, col: number) => row * COLS + col;
const inside = (row: number, col: number) => row >= 0 && row < ROWS && col >= 0 && col < COLS;

/** Whether two cells are side by side (not diagonal). */
export function adjacent(a: number, b: number): boolean {
  return a >= 0 && b >= 0 && a < CELLS && b < CELLS && Math.abs(rowOf(a) - rowOf(b)) + Math.abs(colOf(a) - colOf(b)) === 1;
}

/** The cells around `i`: the four beside it, or all eight with `corners`. */
export function around(i: number, corners = false): number[] {
  const r = rowOf(i);
  const c = colOf(i);
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++)
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      if (!corners && dr && dc) continue;
      if (inside(r + dr, c + dc)) out.push(at(r + dr, c + dc));
    }
  return out;
}

/** Cells within `radius` of `i` (a square), `i` included. */
function square(i: number, radius: number): number[] {
  const out: number[] = [];
  for (let dr = -radius; dr <= radius; dr++)
    for (let dc = -radius; dc <= radius; dc++) if (inside(rowOf(i) + dr, colOf(i) + dc)) out.push(at(rowOf(i) + dr, colOf(i) + dc));
  return out;
}
const rowCells = (r: number) => (r < 0 || r >= ROWS ? [] : Array.from({ length: COLS }, (_, n) => at(r, n)));
const colCells = (c: number) => (c < 0 || c >= COLS ? [] : Array.from({ length: ROWS }, (_, n) => at(n, c)));

/** The kind of gem at a cell (charged or not), or -1 for anything else. */
const colorAt = (grid: Grid, i: number) => {
  const p = grid[i];
  return p && p.kind === 'gem' ? p.color : -1;
};
/** Whether a piece can be swapped: gems and Storm orbs. */
const movable = (p: Piece | null | undefined): p is Gem | Storm => !!p && (p.kind === 'gem' || p.kind === 'storm');
/** A charged gem or a Storm orb. */
export const charged = (p: Piece | null | undefined): boolean => !!p && (p.kind === 'storm' || (p.kind === 'gem' && !!p.power));

// ---------------------------------------------------------------------------------------
// Finding matches.

/** A match on the board: its cells, its kind of gem, and the charged gem it makes. */
export interface Match {
  cells: number[];
  color: number;
  makes: Power | 'storm' | null;
  /** Where it centers: the corner of an L, the crossing of a T, the middle of a line. */
  at: number;
}

/**
 * Every match on the board. Lines of 3 or more of a kind, joined where they share a gem
 * (an L, T or cross), then 2×2 squares of a kind that aren't part of a line.
 */
export function findMatches(grid: Grid): Match[] {
  const runs: { cells: number[]; dir: 'h' | 'v'; color: number }[] = [];
  for (const dir of ['h', 'v'] as const) {
    const outer = dir === 'h' ? ROWS : COLS;
    const inner = dir === 'h' ? COLS : ROWS;
    for (let o = 0; o < outer; o++) {
      const cell = (n: number) => (dir === 'h' ? at(o, n) : at(n, o));
      let start = 0;
      for (let k = 1; k <= inner; k++) {
        const same = k < inner && colorAt(grid, cell(k)) >= 0 && colorAt(grid, cell(k)) === colorAt(grid, cell(start));
        if (same) continue;
        if (k - start >= 3 && colorAt(grid, cell(start)) >= 0) {
          runs.push({ cells: Array.from({ length: k - start }, (_, n) => cell(start + n)), dir, color: colorAt(grid, cell(start)) });
        }
        start = k;
      }
    }
  }

  // Join runs that share a cell.
  const parent = runs.map((_, n) => n);
  const find = (n: number): number => (parent[n] === n ? n : (parent[n] = find(parent[n]!)));
  const owner = new Map<number, number>();
  runs.forEach((run, n) => {
    for (const c of run.cells) {
      const o = owner.get(c);
      if (o === undefined) owner.set(c, n);
      else parent[find(n)] = find(o);
    }
  });
  const groups = new Map<number, number[]>();
  runs.forEach((_, n) => {
    const root = find(n);
    groups.set(root, [...(groups.get(root) ?? []), n]);
  });

  const matches: Match[] = [];
  const used = new Set<number>();
  for (const members of groups.values()) {
    const group = members.map((n) => runs[n]!);
    const cells = [...new Set(group.flatMap((r) => r.cells))];
    cells.forEach((c) => used.add(c));
    const color = group[0]!.color;
    const longest = group.reduce((a, b) => (b.cells.length > a.cells.length ? b : a));
    if (longest.cells.length >= 5) {
      matches.push({ cells, color, makes: 'storm', at: longest.cells[Math.floor(longest.cells.length / 2)]! });
      continue;
    }
    if (group.length === 1) {
      const run = group[0]!;
      matches.push({ cells, color, makes: run.cells.length === 4 ? (run.dir === 'h' ? 'fire-h' : 'fire-v') : null, at: run.cells[1]! });
      continue;
    }
    // Lines that cross: an L or a T. It centers where they cross.
    let pivot = longest.cells[0]!;
    for (const h of group) for (const v of group) if (h.dir === 'h' && v.dir === 'v') pivot = h.cells.find((c) => v.cells.includes(c)) ?? pivot;
    matches.push({ cells, color, makes: 'nova', at: pivot });
  }

  // Squares.
  for (let r = 0; r < ROWS - 1; r++)
    for (let c = 0; c < COLS - 1; c++) {
      const cells = [at(r, c), at(r, c + 1), at(r + 1, c), at(r + 1, c + 1)];
      const color = colorAt(grid, cells[0]!);
      if (color < 0 || cells.some((x) => colorAt(grid, x) !== color || used.has(x))) continue;
      cells.forEach((x) => used.add(x));
      matches.push({ cells, color, makes: 'wisp', at: cells[0]! });
    }
  return matches;
}

/** The grid with two cells swapped. */
function swapped(grid: Grid, a: number, b: number): Grid {
  const g = [...grid];
  [g[a], g[b]] = [g[b]!, g[a]!];
  return g;
}

/**
 * Whether swapping two cells is a move: side by side, both gems (or Storm), and it makes
 * a match, or it's a Storm orb, or two charged gems together.
 */
export function canSwap(grid: Grid, a: number, b: number): boolean {
  if (!adjacent(a, b)) return false;
  const pa = grid[a];
  const pb = grid[b];
  if (!movable(pa) || !movable(pb)) return false;
  if (pa.kind === 'storm' || pb.kind === 'storm') return true;
  if (pa.power && pb.power) return true;
  if (pa.color === pb.color) return false;
  return findMatches(swapped(grid, a, b)).some((m) => m.cells.includes(a) || m.cells.includes(b));
}

/** A move that works, or null if there's none: for hints, and to know when to shuffle. */
export function findMove(grid: Grid): [number, number] | null {
  for (let i = 0; i < CELLS; i++) {
    for (const j of [i + 1, i + COLS]) {
      if (j >= CELLS || (j === i + 1 && colOf(j) === 0)) continue;
      if (canSwap(grid, i, j)) return [i, j];
    }
  }
  return null;
}

/** Every move there is. */
export function allMoves(grid: Grid): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < CELLS; i++) {
    for (const j of [i + 1, i + COLS]) {
      if (j >= CELLS || (j === i + 1 && colOf(j) === 0)) continue;
      if (canSwap(grid, i, j)) out.push([i, j]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------
// Making pieces.

function gem(s: WeaveState, color: number, power?: Power): Gem {
  return power ? { id: s.nextId++, kind: 'gem', color, power } : { id: s.nextId++, kind: 'gem', color };
}

/**
 * A kind of gem for cell `i` that makes no line or square with the cells above it and to
 * its left. The board fills from the top left, so that's all it needs to check.
 */
function safeColor(grid: Grid, i: number, colors: number, dice: Dice): number {
  const r = rowOf(i);
  const c = colOf(i);
  const banned = new Set<number>();
  const pair = (a: number, b: number) => {
    const x = colorAt(grid, a);
    if (x >= 0 && x === colorAt(grid, b)) banned.add(x);
  };
  if (c >= 2) pair(at(r, c - 1), at(r, c - 2));
  if (r >= 2) pair(at(r - 1, c), at(r - 2, c));
  if (c >= 1 && r >= 1) {
    const x = colorAt(grid, at(r, c - 1));
    if (x >= 0 && x === colorAt(grid, at(r - 1, c)) && x === colorAt(grid, at(r - 1, c - 1))) banned.add(x);
  }
  const allowed = Array.from({ length: colors }, (_, n) => n).filter((n) => !banned.has(n));
  return dice.pick(allowed.length ? allowed : [0]);
}

// ---------------------------------------------------------------------------------------
// Starting a level.

const HEX_CHARS: Record<string, [hp: number, glyph: number]> = { x: [1, 0], X: [2, 0], H: [3, 0], a: [1, 1], b: [2, 1] };

/** Checks a level's layout: the right size, known characters. Throws if not. */
export function checkLayout(level: Level) {
  if (level.layout.length !== ROWS || level.layout.some((l) => l.length !== COLS)) throw new Error(`Level ${level.n}: the layout must be ${ROWS} lines of ${COLS}`);
  if (level.layout.some((l) => /[^.#xXHgGabr]/.test(l))) throw new Error(`Level ${level.n}: unknown character in its layout`);
}

/** The goals a level has, hex and glyph counted from its layout. */
export function levelGoals(level: Level): Goal[] {
  const text = level.layout.join('');
  const hex = [...text].filter((ch) => ch in HEX_CHARS).length;
  const glyph = [...text].reduce((n, ch) => n + (ch === 'g' || ch === 'a' || ch === 'b' ? 1 : ch === 'G' ? 2 : 0), 0);
  return level.goals.map((g) => (g.kind === 'hex' ? { kind: 'hex', count: g.count || hex } : g.kind === 'glyph' ? { kind: 'glyph', count: g.count || glyph } : g));
}

const goalSize = (g: Goal) => (g.kind === 'score' ? g.target : g.count);

/** A level, ready to play, its gems from the seed. */
export function startLevel(level: Level, seed: number): WeaveState {
  checkLayout(level);
  const text = level.layout.join('');
  const s: WeaveState = {
    level: level.n,
    seed,
    grid: [],
    open: [...text].map((ch) => ch !== '#'),
    glyph: [...text].map((ch) => (ch === 'G' ? 2 : ch === 'g' ? 1 : (HEX_CHARS[ch]?.[1] ?? 0))),
    colors: level.colors,
    nextId: 1,
    movesLeft: level.moves,
    moves: 0,
    score: 0,
    goals: levelGoals(level).map((goal) => ({ goal, left: goalSize(goal) })),
    relicsToCome: 0,
    rise: level.rise ?? null,
    untilRise: level.rise?.every ?? 0,
    stars: level.stars,
    phase: 'play',
    lostTo: null,
    earned: 0,
    frames: [],
  };
  const dice = new Dice(s);
  const placedRelics = [...text].filter((ch) => ch === 'r').length;
  for (let tries = 0; ; tries++) {
    s.nextId = 1;
    s.grid = [...text].map((ch) => {
      if (ch === '#' || ch === '.' || ch === 'g' || ch === 'G') return null;
      if (ch === 'r') return { id: s.nextId++, kind: 'relic' } as Relic;
      return { id: s.nextId++, kind: 'hex', hp: HEX_CHARS[ch]![0] } as Hex;
    });
    // Relics the layout doesn't place start a few rows down, up to two.
    let extra = 0;
    if (level.relics && placedRelics < Math.min(2, level.relics)) {
      const top = rowCells(Math.min(ROWS - 1, firstOpenRow(s) + 2)).filter((i) => s.open[i] && !s.grid[i]);
      for (const i of dice.sample(top, Math.min(2, level.relics) - placedRelics)) {
        s.grid[i] = { id: s.nextId++, kind: 'relic' };
        extra++;
      }
    }
    s.relicsToCome = Math.max(0, (level.relics ?? 0) - placedRelics - extra);
    for (let i = 0; i < CELLS; i++) if (s.open[i] && !s.grid[i]) s.grid[i] = gem(s, safeColor(s.grid, i, s.colors, dice));
    if ((findMove(s.grid) && !findMatches(s.grid).length) || tries > 200) break;
  }
  return s;
}

function firstOpenRow(s: WeaveState): number {
  for (let r = 0; r < ROWS; r++) if (rowCells(r).some((i) => s.open[i])) return r;
  return 0;
}

// ---------------------------------------------------------------------------------------
// A move.

/** One spell going off: where, and what. `carry` is what a Wisp takes to its goal. */
interface Act {
  at: number;
  does: Power | 'storm' | 'cross' | 'bigcross' | 'nova2' | 'all' | 'self';
  color?: number;
  carry?: Power;
}

/**
 * Swaps two gems, if that's a move, and resolves everything it sets off: the matches and
 * their charged gems, spells going off, cascades, relics landing, the hex rising, the
 * level won or lost, a shuffle if no move is left. False (and nothing changes) if it isn't
 * a move.
 */
export function swap(s: WeaveState, a: number, b: number): boolean {
  s.frames = [];
  if (s.phase !== 'play' || !canSwap(s.grid, a, b)) return false;
  const dice = new Dice(s);
  s.grid = swapped(s.grid, a, b);
  s.frames.push({ kind: 'swap', grid: [...s.grid], a, b });
  s.movesLeft -= 1;
  s.moves += 1;

  const combo = comboOf(s, a, b, dice);
  stage(s, dice, 1, [b, a], combo?.acts ?? [], combo?.fired ?? []);
  settle(s, dice, 2);

  // A score level plays all its moves: reaching the score early doesn't end it.
  const early = !playsOut(s);
  if (early && goalsMet(s)) return win(s, dice);
  if (s.rise) {
    s.untilRise -= 1;
    if (s.untilRise <= 0) {
      rise(s, dice);
      s.untilRise = s.rise.every;
      if (s.phase !== 'play') return true;
      if (early && goalsMet(s)) return win(s, dice);
    }
  }
  if (s.movesLeft <= 0) {
    if (goalsMet(s)) return win(s, dice);
    s.phase = 'lost';
    s.lostTo = 'moves';
    s.frames.push({ kind: 'end', won: false, stars: 0, score: s.score });
    return true;
  }
  ensureMove(s, dice);
  return true;
}

/** What swapping a Storm orb or two charged gems sets off, if it does. */
function comboOf(s: WeaveState, a: number, b: number, dice: Dice): { acts: Act[]; fired: number[] } | null {
  // After the swap, what was at a is at b.
  const x = s.grid[b]!;
  const y = s.grid[a]!;
  const fired = [a, b];
  if (x.kind === 'storm' && y.kind === 'storm') return { acts: [{ at: b, does: 'all' }], fired };
  if (x.kind === 'storm' || y.kind === 'storm') {
    const [orb, other] = x.kind === 'storm' ? [b, y as Gem] : [a, x as Gem];
    const gemAt = orb === b ? a : b;
    if (!other.power) return { acts: [{ at: orb, does: 'storm', color: other.color }], fired: [orb] };
    // Storm and a charged gem: every gem of its kind takes its charge, and they all go off.
    const cells: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const p = s.grid[i];
      if (p?.kind !== 'gem' || p.color !== other.color) continue;
      if (!p.power) {
        const power = other.power === 'fire-h' || other.power === 'fire-v' ? (dice.chance(0.5) ? 'fire-h' : 'fire-v') : other.power;
        s.grid[i] = { ...p, power };
      }
      cells.push(i);
    }
    s.frames.push({ kind: 'charge', grid: [...s.grid], cells: [orb, ...cells] });
    const acts: Act[] = [{ at: orb, does: 'self' }, ...cells.map((i) => ({ at: i, does: (s.grid[i] as Gem).power!, color: other.color }))];
    return { acts, fired: [orb, gemAt, ...cells] };
  }
  const gx = x as Gem;
  const gy = y as Gem;
  if (!gx.power || !gy.power) return null;
  const fire = (p: Power) => p === 'fire-h' || p === 'fire-v';
  const powers = [gx.power, gy.power];
  if (powers.includes('wisp')) {
    if (gx.power === 'wisp' && gy.power === 'wisp')
      return {
        acts: [
          { at: b, does: 'wisp' },
          { at: a, does: 'wisp' },
          { at: b, does: 'wisp' },
        ],
        fired,
      };
    const [wisp, other] = gx.power === 'wisp' ? [b, gy] : [a, gx];
    return { acts: [{ at: wisp, does: 'wisp', carry: other.power, color: gx.color }, { at: wisp === b ? a : b, does: 'self' }], fired };
  }
  if (fire(gx.power) && fire(gy.power)) return { acts: [{ at: b, does: 'cross' }], fired };
  if (gx.power === 'nova' && gy.power === 'nova') return { acts: [{ at: b, does: 'nova2' }], fired };
  return { acts: [{ at: b, does: 'bigcross' }], fired };
}

/**
 * One stage of a move: the matches on the board clear (making charged gems), and the
 * spells set off go off, catching more charged gems as they go. False if nothing happened.
 */
function stage(s: WeaveState, dice: Dice, chain: number, swapCells: number[], start: Act[], preFired: number[]): boolean {
  const matches = findMatches(s.grid);
  if (!matches.length && !start.length) return false;
  const matched = new Set<number>();
  const blasted = new Set<number>();
  const made: Made[] = [];
  const spots = new Set<number>();
  for (const m of matches) {
    m.cells.forEach((c) => matched.add(c));
    if (!m.makes) continue;
    const want = (chain === 1 ? swapCells.find((c) => m.cells.includes(c)) : undefined) ?? m.at;
    const spot = [want, ...m.cells].find((c) => !spots.has(c));
    if (spot === undefined) continue;
    spots.add(spot);
    const piece: Gem | Storm = m.makes === 'storm' ? { id: s.nextId++, kind: 'storm' } : gem(s, m.color, m.makes);
    made.push({ at: spot, piece, from: m.cells });
  }

  const fired = new Set<number>(preFired);
  const queue: Act[] = [...start];
  const goOff = (c: number) => {
    const p = s.grid[c];
    if (fired.has(c) || !charged(p)) return;
    fired.add(c);
    if (p!.kind === 'storm') queue.push({ at: c, does: 'storm', color: commonColor(s, dice) });
    else queue.push({ at: c, does: (p as Gem).power!, color: (p as Gem).color });
  };
  matched.forEach(goOff);

  const blasts: Blast[] = [];
  for (let n = 0; n < queue.length; n++) {
    const act = queue[n]!;
    for (const c of reach(s, act, dice, blasts, queue, blasted)) {
      if (!s.open[c]) continue;
      blasted.add(c);
      goOff(c);
    }
  }

  // What's hit: every matched or blasted cell once, and the hex beside a matched gem.
  const hit = new Set<number>([...matched, ...blasted]);
  const cracked = new Set<number>();
  for (const c of matched) for (const n of around(c)) if (s.grid[n]?.kind === 'hex' && !hit.has(n)) cracked.add(n);

  const hits: Hit[] = [];
  const faded: number[] = [];
  const gems = Array<number>(KINDS).fill(0);
  let hexBroken = 0;
  let points = 0;
  for (const c of [...hit, ...cracked]) {
    const p = s.grid[c];
    if (!p || p.kind === 'relic') continue;
    let gone = true;
    if (p.kind === 'hex') {
      gone = p.hp <= 1;
      if (gone) {
        hexBroken++;
        points += POINTS.hex;
        s.grid[c] = null;
      } else {
        s.grid[c] = { ...p, hp: p.hp - 1 };
        points += POINTS.crack;
      }
    } else {
      if (p.kind === 'gem') gems[p.color]! += 1;
      points += POINTS.gem;
      s.grid[c] = null;
    }
    hits.push({ at: c, piece: p, broke: gone });
    if (gone && s.glyph[c]! > 0) {
      s.glyph[c]! -= 1;
      faded.push(c);
      points += POINTS.glyph;
    }
  }
  for (const m of made) {
    s.grid[m.at] = m.piece;
    points += POINTS.made;
  }

  const gained = points * Math.min(chain, MOST_CHAIN);
  s.score += gained;
  for (const g of s.goals) {
    if (g.goal.kind === 'gems') g.left = Math.max(0, g.left - gems[g.goal.color]!);
    if (g.goal.kind === 'hex') g.left = Math.max(0, g.left - hexBroken);
    if (g.goal.kind === 'glyph') g.left = Math.max(0, g.left - faded.length);
    if (g.goal.kind === 'score') g.left = Math.max(0, g.goal.target - s.score);
  }
  s.frames.push({ kind: 'clear', grid: [...s.grid], glyph: [...s.glyph], chain, points: gained, score: s.score, hits, blasts, made, faded, goals: s.goals.map((g) => g.left) });
  return true;
}

/** The cells a spell reaches, adding what it draws to `blasts`, and any spell it carries to `queue`. */
function reach(s: WeaveState, act: Act, dice: Dice, blasts: Blast[], queue: Act[], taken: Set<number>): number[] {
  const r = rowOf(act.at);
  const c = colOf(act.at);
  switch (act.does) {
    case 'self':
      return [act.at];
    case 'fire-h':
      blasts.push({ kind: 'row', at: act.at });
      return rowCells(r);
    case 'fire-v':
      blasts.push({ kind: 'col', at: act.at });
      return colCells(c);
    case 'cross':
      blasts.push({ kind: 'row', at: act.at }, { kind: 'col', at: act.at });
      return [...rowCells(r), ...colCells(c)];
    case 'bigcross': {
      const out: number[] = [];
      for (const d of [-1, 0, 1]) {
        if (inside(r + d, c)) blasts.push({ kind: 'row', at: at(r + d, c) });
        if (inside(r, c + d)) blasts.push({ kind: 'col', at: at(r, c + d) });
        out.push(...rowCells(r + d), ...colCells(c + d));
      }
      return out;
    }
    case 'nova':
      blasts.push({ kind: 'nova', at: act.at, size: 1 });
      return square(act.at, 1);
    case 'nova2':
      blasts.push({ kind: 'nova', at: act.at, size: 2 });
      return square(act.at, 2);
    case 'all':
      blasts.push({ kind: 'all', at: act.at });
      return Array.from({ length: CELLS }, (_, i) => i);
    case 'storm': {
      const color = act.color ?? 0;
      const targets: number[] = [];
      for (let i = 0; i < CELLS; i++) if (colorAt(s.grid, i) === color) targets.push(i);
      blasts.push({ kind: 'storm', at: act.at, color, targets });
      return [act.at, ...targets];
    }
    case 'wisp': {
      const near = [act.at, ...around(act.at)];
      const to = wispTarget(s, dice, new Set([...near, ...taken]));
      blasts.push({ kind: 'wisp', at: act.at, to });
      if (act.carry) {
        queue.push({ at: to, does: act.carry === 'fire-h' || act.carry === 'fire-v' ? (dice.chance(0.5) ? 'fire-h' : 'fire-v') : act.carry });
        return near;
      }
      return [...near, to];
    }
  }
}

/** Where a Wisp flies: a goal it can help with, or else any gem. */
function wispTarget(s: WeaveState, dice: Dice, skip: Set<number>): number {
  const wants = (g: Goal['kind']) => s.goals.some((x) => x.goal.kind === g && x.left > 0);
  const cells = Array.from({ length: CELLS }, (_, i) => i).filter((i) => s.open[i] && s.grid[i] && !skip.has(i) && s.grid[i]!.kind !== 'relic');
  const tiers: ((i: number) => boolean)[] = [
    (i) => wants('glyph') && s.glyph[i]! > 0,
    (i) => wants('hex') && s.grid[i]!.kind === 'hex',
    (i) => wants('relic') && rowOf(i) > 0 && s.grid[i - COLS]?.kind === 'relic',
    (i) => s.goals.some((x) => x.goal.kind === 'gems' && x.left > 0 && colorAt(s.grid, i) === x.goal.color),
    (i) => s.grid[i]!.kind === 'hex',
    () => true,
  ];
  for (const t of tiers) {
    const some = cells.filter(t);
    if (some.length) return dice.pick(some);
  }
  return [...skip][0] ?? 0;
}

/** The kind of gem there's most of on the board (what a Storm caught in a blast strikes). */
function commonColor(s: WeaveState, dice: Dice): number {
  const count = Array<number>(KINDS).fill(0);
  for (let i = 0; i < CELLS; i++) if (colorAt(s.grid, i) >= 0) count[colorAt(s.grid, i)]! += 1;
  const most = Math.max(...count);
  return dice.pick(count.flatMap((n, k) => (n === most ? [k] : [])));
}

/** Falls, relics landing and cascades, until the board is still. */
function settle(s: WeaveState, dice: Dice, chain: number) {
  for (let guard = 0; guard < 200; guard++) {
    fall(s, dice);
    if (collect(s)) continue;
    if (!stage(s, dice, chain, [], [], [])) return;
    chain++;
  }
}

/** Everything drops into the gaps below it (passing over closed cells), and new gems fill the top. */
function fall(s: WeaveState, dice: Dice) {
  let changed = false;
  const relicsOn = s.grid.filter((p) => p?.kind === 'relic').length;
  let relicMade = false;
  for (let c = 0; c < COLS; c++) {
    const cells = colCells(c).filter((i) => s.open[i]);
    const pieces = cells.map((i) => s.grid[i]).filter((p): p is Piece => !!p);
    const empty = cells.length - pieces.length;
    if (!empty) continue;
    changed = true;
    const fresh: Piece[] = [];
    for (let n = 0; n < empty; n++) {
      // A relic still to come falls in now and then, one or two on the board at a time.
      if (!relicMade && s.relicsToCome > 0 && relicsOn < 2 && (relicsOn === 0 || dice.chance(0.4))) {
        fresh.push({ id: s.nextId++, kind: 'relic' });
        s.relicsToCome -= 1;
        relicMade = true;
      } else fresh.push(gem(s, dice.int(s.colors)));
    }
    const column = [...fresh, ...pieces];
    cells.forEach((i, n) => (s.grid[i] = column[n]!));
  }
  if (changed) s.frames.push({ kind: 'fall', grid: [...s.grid] });
}

/** Relics in the bottom open cell of their column are collected. True if any were. */
function collect(s: WeaveState): boolean {
  const cells: number[] = [];
  for (let c = 0; c < COLS; c++) {
    const bottom = colCells(c)
      .filter((i) => s.open[i])
      .pop();
    if (bottom !== undefined && s.grid[bottom]?.kind === 'relic') cells.push(bottom);
  }
  if (!cells.length) return false;
  for (const i of cells) s.grid[i] = null;
  const points = POINTS.relic * cells.length;
  s.score += points;
  for (const g of s.goals) {
    if (g.goal.kind === 'relic') g.left = Math.max(0, g.left - cells.length);
    if (g.goal.kind === 'score') g.left = Math.max(0, g.goal.target - s.score);
  }
  s.frames.push({ kind: 'collect', grid: [...s.grid], cells, points, score: s.score, goals: s.goals.map((g) => g.left) });
  return true;
}

/** The hex rises: everything moves up a row, and a row with hex in it comes in at the bottom. */
function rise(s: WeaveState, dice: Dice) {
  const broke = s.grid.slice(0, COLS).some((p) => p?.kind === 'hex');
  s.grid = [...s.grid.slice(COLS), ...Array<Piece | null>(COLS).fill(null)];
  s.glyph = [...s.glyph.slice(COLS), ...Array<number>(COLS).fill(0)];
  const hexCols = new Set(dice.sample(Array.from({ length: COLS }, (_, n) => n), s.rise!.hex));
  for (let c = 0; c < COLS; c++) {
    const i = at(ROWS - 1, c);
    s.grid[i] = hexCols.has(c) ? { id: s.nextId++, kind: 'hex', hp: 1 } : gem(s, safeColor(s.grid, i, s.colors, dice));
  }
  s.frames.push({ kind: 'rise', grid: [...s.grid], glyph: [...s.glyph], broke });
  // On a score level whose score is already reached, the hex breaking through ends it won.
  if (broke && goalsMet(s)) {
    win(s, dice);
    return;
  }
  if (broke) {
    s.phase = 'lost';
    s.lostTo = 'hex';
    s.frames.push({ kind: 'end', won: false, stars: 0, score: s.score });
    return;
  }
  // The new row matches nothing, but what rose with it might.
  settle(s, dice, 1);
}

/**
 * Whether a level plays all its moves: one whose only goal is a score. Reaching the score
 * earns the first star, and every move left is a chance to score more. A level with any
 * other goal ends as soon as its goals are met, and the moves left become the surge.
 */
export function playsOut(s: Pick<WeaveState, 'goals'>): boolean {
  return s.goals.length > 0 && s.goals.every((g) => g.goal.kind === 'score');
}

/** Whether every goal is met. */
export function goalsMet(s: WeaveState): boolean {
  return s.goals.every((g) => g.left <= 0);
}

/** The level is won: the surge, then the stars. */
function win(s: WeaveState, dice: Dice): true {
  s.phase = 'won';
  s.frames.push({ kind: 'won', score: s.score });
  // Every move left charges a gem with Fire.
  if (s.movesLeft > 0) {
    const plain = Array.from({ length: CELLS }, (_, i) => i).filter((i) => s.grid[i]?.kind === 'gem' && !(s.grid[i] as Gem).power);
    const cells = dice.sample(plain, s.movesLeft);
    for (const i of cells) s.grid[i] = { ...(s.grid[i] as Gem), power: dice.chance(0.5) ? 'fire-h' : 'fire-v' };
    const points = POINTS.surge * s.movesLeft;
    s.score += points;
    s.frames.push({ kind: 'surge', grid: [...s.grid], cells, points, score: s.score });
    s.movesLeft = 0;
  }
  // Then everything charged goes off, until nothing charged is left.
  for (let round = 0; round < 10; round++) {
    const acts: Act[] = [];
    for (let i = 0; i < CELLS; i++) {
      const p = s.grid[i];
      if (p?.kind === 'storm') acts.push({ at: i, does: 'storm', color: commonColor(s, dice) });
      else if (p?.kind === 'gem' && p.power) acts.push({ at: i, does: p.power, color: p.color });
    }
    if (!acts.length) break;
    stage(
      s,
      dice,
      1,
      [],
      acts,
      acts.map((x) => x.at),
    );
    settle(s, dice, 2);
  }
  s.earned = starsFor(s.score, s.stars);
  s.frames.push({ kind: 'end', won: true, stars: s.earned, score: s.score });
  return true;
}

/** Stars a won level's score earns: always one, two and three at their scores. */
export function starsFor(score: number, stars: [number, number, number]): number {
  return score >= stars[2] ? 3 : score >= stars[1] ? 2 : 1;
}

/** If there's no move left, the gems change places until there is. */
function ensureMove(s: WeaveState, dice: Dice) {
  if (findMove(s.grid)) return;
  const spots = s.grid.flatMap((p, i) => (movable(p) ? [i] : []));
  for (let tries = 0; tries < 200; tries++) {
    const pieces = dice.sample(
      spots.map((i) => s.grid[i]!),
      spots.length,
    );
    const g = [...s.grid];
    spots.forEach((i, n) => (g[i] = pieces[n]!));
    if (!findMatches(g).length && findMove(g)) {
      s.grid = g;
      s.frames.push({ kind: 'shuffle', grid: [...s.grid] });
      return;
    }
  }
  // Hardly ever: new gems, then, which always leaves some move.
  for (const i of spots) if (!charged(s.grid[i])) s.grid[i] = null;
  for (const i of spots) if (!s.grid[i]) s.grid[i] = gem(s, safeColor(s.grid, i, s.colors, dice));
  s.frames.push({ kind: 'shuffle', grid: [...s.grid] });
}
