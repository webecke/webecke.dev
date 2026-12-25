/**
 * Connect 4's rules (no React): a board of 7 columns and 6 rows standing on its edge, and
 * two players taking turns to drop a disc in at the top.
 *
 * Seat 0 goes first. A disc falls to the lowest empty cell of its column; a full column
 * takes no more. The first to line up 4 or more of their own, across, up or on a slant,
 * wins. One disc can finish more than one line, and `lines` has them all. A full board
 * with no line is a draw. Online tables may have a move clock: run out, and a disc drops
 * in a random open column for you.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const COLS = 7;
export const ROWS = 6;
export const CELLS = COLS * ROWS;
export const CLOCKS = [0, 30, 60] as const;

export interface Options {
  clock: (typeof CLOCKS)[number];
}

export interface Move {
  col: number;
}

export interface LogEntry {
  seat: 0 | 1;
  col: number;
  /** Where the disc landed; row 0 is the bottom. */
  row: number;
  /** The clock ran out and dropped this one. */
  auto: boolean;
}

export interface State {
  /** Each cell, row by row from the bottom: a seat, or -1 for empty. */
  cells: number[];
  turn: 0 | 1;
  log: LogEntry[];
  /** The winning lines, each a run of 4 or more cells end to end; empty until someone wins. */
  lines: number[][];
  deadline: number | null;
  clock: Options['clock'];
  places: number[] | null;
}

/** Nothing is hidden in Connect 4: the view is the state, with the clock as time left. */
export interface View {
  cells: number[];
  turn: 0 | 1;
  log: LogEntry[];
  lines: number[][];
  timeLeft: number | null;
  places: number[] | null;
}

export const cellAt = (col: number, row: number): number => row * COLS + col;
export const colOf = (cell: number): number => cell % COLS;
export const rowOf = (cell: number): number => Math.floor(cell / COLS);

/** The row a disc would land in, or -1 if the column is full. */
export function landing(cells: ArrayLike<number>, col: number): number {
  for (let row = 0; row < ROWS; row++) if (cells[cellAt(col, row)] === -1) return row;
  return -1;
}

export const openColumns = (cells: ArrayLike<number>): number[] => Array.from({ length: COLS }, (_, c) => c).filter((c) => landing(cells, c) >= 0);

export function newGame(options: Options = { clock: 0 }, now = 0): State {
  return {
    cells: Array<number>(CELLS).fill(-1),
    turn: 0,
    log: [],
    lines: [],
    deadline: options.clock ? now + options.clock * 1000 : null,
    clock: options.clock,
    places: null,
  };
}

/** Every line of 4 or more through this cell, end to end. */
function linesThrough(cells: number[], cell: number): number[][] {
  const seat = cells[cell];
  const run = (dc: number, dr: number) => {
    const out: number[] = [];
    for (let c = colOf(cell) + dc, r = rowOf(cell) + dr; c >= 0 && c < COLS && r >= 0 && r < ROWS && cells[cellAt(c, r)] === seat; c += dc, r += dr) out.push(cellAt(c, r));
    return out;
  };
  return [[1, 0], [0, 1], [1, 1], [1, -1]].flatMap(([dc, dr]) => {
    const line = [...run(-dc!, -dr!).reverse(), cell, ...run(dc!, dr!)];
    return line.length >= 4 ? [line] : [];
  });
}

/** Drops a seat's disc (`auto`: for a player whose clock ran out). */
export function play(s: State, seat: number, m: Move, now = 0, auto = false): State | { error: string } {
  if (s.places) return { error: 'The game is over.' };
  if (seat !== s.turn) return { error: 'It’s not your move.' };
  if (!Number.isInteger(m.col) || m.col < 0 || m.col >= COLS) return { error: 'Pick one of the 7 columns.' };
  const row = landing(s.cells, m.col);
  if (row < 0) return { error: 'That column is full.' };
  const cells = [...s.cells];
  const cell = cellAt(m.col, row);
  cells[cell] = s.turn;
  const lines = linesThrough(cells, cell);
  const log = [...s.log, { seat: s.turn, col: m.col, row, auto }];
  const places = lines.length ? (s.turn === 0 ? [1, 2] : [2, 1]) : log.length === CELLS ? [1, 1] : null;
  return { ...s, cells, turn: (1 - s.turn) as 0 | 1, log, lines, deadline: s.clock && !places ? now + s.clock * 1000 : null, places };
}

export function viewFor(s: State, _seat: number | null, now: number): View {
  return {
    cells: s.cells,
    turn: s.turn,
    log: s.log,
    lines: s.lines,
    timeLeft: s.deadline !== null && !s.places ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// The computer players: a look-ahead search over the 69 places a line of 4 can go, keeping
// count of each side's discs in every one, so a drop only touches the few through its cell.

const FOURS: number[][] = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++)
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]] as const) {
      const ec = c + dc * 3;
      const er = r + dr * 3;
      if (ec < COLS && er >= 0 && er < ROWS) FOURS.push([0, 1, 2, 3].map((k) => cellAt(c + dc * k, r + dr * k)));
    }
const THROUGH: number[][] = Array.from({ length: CELLS }, (_, cell) => FOURS.flatMap((f, i) => (f.includes(cell) ? [i] : [])));

/** What 0 to 4 discs in a line nobody else is in are worth. */
const WORTH = [0, 1, 5, 24, 0];
const WIN = 100_000;
/** Middle first: those columns are in the most lines, so the search cuts off sooner. */
const ORDER = [3, 2, 4, 1, 5, 0, 6];
/**
 * How many positions a hard player looks at. A count, not a clock: time stands still
 * inside a Worker's request.
 */
const BUDGET = 120_000;

class Search {
  /** Discs in each column. */
  height = new Int8Array(COLS);
  /** Each seat's discs in each of the FOURS. */
  count = [new Int8Array(FOURS.length), new Int8Array(FOURS.length)];
  /** How good the board is for seat 0. */
  score = 0;
  discs = 0;
  nodes = 0;
  budget = Infinity;

  constructor(cells: number[]) {
    cells.forEach((seat, cell) => {
      if (seat >= 0) this.drop(seat, colOf(cell));
    });
  }

  next(col: number): number {
    const h = this.height[col]!;
    return h < ROWS ? h * COLS + col : -1;
  }

  drop(seat: number, col: number) {
    this.change(seat, this.height[col]! * COLS + col, 1);
    this.height[col]!++;
    this.discs++;
  }

  lift(seat: number, col: number) {
    this.height[col]!--;
    this.discs--;
    this.change(seat, this.height[col]! * COLS + col, -1);
  }

  private change(seat: number, cell: number, by: 1 | -1) {
    const mine = this.count[seat]!;
    const theirs = this.count[1 - seat]!;
    const sign = seat === 0 ? 1 : -1;
    for (const i of THROUGH[cell]!) {
      const was = mine[i]!;
      const foe = theirs[i]!;
      mine[i] = was + by;
      if (foe === 0) this.score += sign * (WORTH[was + by]! - WORTH[was]!);
      // The line is theirs alone only while none of mine is in it.
      else if (was === 0) this.score += sign * WORTH[foe]!;
      else if (was + by === 0) this.score -= sign * WORTH[foe]!;
    }
  }

  /** Whether this seat's disc here finishes a line. */
  wins(seat: number, cell: number): boolean {
    const mine = this.count[seat]!;
    for (const i of THROUGH[cell]!) if (mine[i] === 3) return true;
    return false;
  }

  /** A column where this seat wins at once, or -1. */
  winning(seat: number): number {
    for (const col of ORDER) {
      const cell = this.next(col);
      if (cell >= 0 && this.wins(seat, cell)) return col;
    }
    return -1;
  }

  /** How good the board is for the seat to move; a sooner win is worth more. */
  value(seat: number, depth: number, alpha: number, beta: number): number {
    if (this.discs === CELLS) return 0;
    if (++this.nodes > this.budget) return 0;
    if (this.winning(seat) >= 0) return WIN - this.discs - 1;
    if (depth <= 0) return seat === 0 ? this.score : -this.score;
    // One they'd win with has to be blocked, so nothing else is worth a look.
    const block = this.winning(1 - seat);
    let best = -Infinity;
    for (const col of block >= 0 ? [block] : ORDER) {
      if (this.height[col]! >= ROWS) continue;
      this.drop(seat, col);
      const v = -this.value(1 - seat, depth - 1, -beta, -alpha);
      this.lift(seat, col);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
}

/**
 * A computer player's move. Easy drops anywhere half the time, else takes a win or the
 * likeliest-looking column; it never looks at what you'll do next. Medium looks a few
 * moves ahead, with slips. Hard searches as deep as its budget goes.
 */
export function botMove(s: State, seat: number, level: BotLevel, rand: () => number): Move {
  const b = new Search(s.cells);
  const open = ORDER.filter((c) => b.next(c) >= 0);
  if (!open.length) return { col: 0 };
  if (level === 'easy' && rand() < 0.5) return { col: open[Math.floor(rand() * open.length)]! };

  const win = b.winning(seat);
  if (win >= 0) return { col: win };
  if (level === 'easy') return { col: pick(open, (col) => glance(b, seat, col) + rand() * 12) };
  const block = b.winning(1 - seat);
  if (block >= 0) return { col: block };

  const look = (col: number, depth: number, alpha: number) => {
    b.drop(seat, col);
    const v = -b.value(1 - seat, depth, -Infinity, -alpha);
    b.lift(seat, col);
    return v;
  };
  if (level === 'medium') return { col: pick(open, (col) => look(col, 2, -Infinity) + rand() * 14) };

  // Left and right are as good as each other, so which comes first varies the games.
  let order = rand() < 0.5 ? open : open.map((c) => COLS - 1 - c).filter((c) => b.next(c) >= 0);
  if (order.length !== open.length) order = open;
  let best = order[0]!;
  b.budget = BUDGET;
  for (let depth = 2; depth < CELLS - b.discs + 1; depth++) {
    const seen: { col: number; v: number }[] = [];
    let alpha = -Infinity;
    for (const col of order) {
      const v = look(col, depth, alpha);
      if (b.nodes > b.budget) return { col: best };
      seen.push({ col, v });
      if (v > alpha) alpha = v;
    }
    seen.sort((x, y) => y.v - x.v);
    order = seen.map((x) => x.col);
    best = order[0]!;
    // Won or lost for certain: looking deeper changes nothing.
    if (Math.abs(alpha) > WIN / 2) break;
  }
  return { col: best };
}

/** How the board looks for a seat right after it drops here. */
function glance(b: Search, seat: number, col: number): number {
  b.drop(seat, col);
  const v = seat === 0 ? b.score : -b.score;
  b.lift(seat, col);
  return v;
}

/** The column that scores best. */
function pick(cols: number[], score: (col: number) => number): number {
  let best = cols[0]!;
  let bestV = -Infinity;
  for (const col of cols) {
    const v = score(col);
    if (v > bestV) {
      bestV = v;
      best = col;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const clock = (raw as { clock?: unknown }).clock;
  return CLOCKS.includes(clock as Options['clock']) ? { clock: clock as Options['clock'] } : null;
}

export function parseMove(raw: unknown): Move | null {
  if (!raw || typeof raw !== 'object') return null;
  const col = (raw as { col?: unknown }).col;
  return typeof col === 'number' && Number.isInteger(col) && col >= 0 && col < COLS ? { col } : null;
}

export const connect4: TableRules<State, Move, View, Options> = {
  id: 'connect4',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: { clock: 0 },
  parseOptions,
  parseMove,
  start: (_seats, options, ctx: Ctx) => newGame(options, ctx.now),
  move: (s, seat, m, ctx) => play(s, seat, m, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : [s.turn]),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => {
    if (s.places || s.deadline === null || ctx.now < s.deadline) return null;
    const open = openColumns(s.cells);
    const r = play(s, s.turn, { col: open[Math.floor(ctx.rand() * open.length)]! }, ctx.now, true);
    return 'error' in r ? null : r;
  },
  bot: botMove,
};
