/**
 * Dots and Boxes' rules (no React): two players drawing lines between dots, closing boxes.
 *
 * The board is `size` by `size` boxes (4, 5 or 6), so one more dot than that each way.
 * Players take turns drawing one line between two dots next to each other:
 *
 * - Draw the last side of a box, or of two at once, and they're yours, and **you go again**
 *   (`turn` stays the same, so nobody else is told it's their move).
 * - When every line is drawn, the most boxes wins; the same is a draw. Every game is played
 *   out to the last line.
 *
 * Online tables may have a move clock: run out and a random line is drawn for you. It can
 * close a box, and then you go again with a fresh clock.
 *
 * Lines are numbered: first the ones going across, row by row from the top, then the ones
 * going down, row by row. The computer players are at the bottom.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const SIZES = [4, 5, 6] as const;
export const CLOCKS = [0, 30, 60] as const;

export interface Options {
  /** Boxes along each side. */
  size: (typeof SIZES)[number];
  clock: (typeof CLOCKS)[number];
}

export interface Move {
  edge: number;
}

export type Seat = 0 | 1;

export interface LogEntry {
  seat: Seat;
  edge: number;
  /** The boxes this line closed: none, one or two. */
  closed: number[];
  /** The clock ran out, and this line was drawn for them. */
  late?: true;
}

export interface State {
  size: number;
  clock: Options['clock'];
  /** Who drew each line, or null while it isn't drawn. */
  lines: (Seat | null)[];
  /** Who owns each box, row by row, or null while it's open. */
  boxes: (Seat | null)[];
  turn: Seat;
  log: LogEntry[];
  deadline: number | null;
  places: number[] | null;
}

/** Nothing is hidden: the view is the state, with the score, and the clock as time left. */
export interface View {
  size: number;
  lines: (Seat | null)[];
  boxes: (Seat | null)[];
  turn: Seat;
  log: LogEntry[];
  score: [number, number];
  timeLeft: number | null;
  places: number[] | null;
}

// ---------------------------------------------------------------------------------------
// The grid.

/** One line's place: across from dot (row, col) to the dot on its right, or down to the one below. */
export interface Line {
  across: boolean;
  row: number;
  col: number;
}

export interface Grid {
  size: number;
  lines: Line[];
  /** The boxes each line is a side of: one at the edge of the board, else two. */
  sides: number[][];
  /** Each box's four lines: top, bottom, left, right. */
  around: number[][];
}

function makeGrid(size: number): Grid {
  const lines: Line[] = [];
  for (let row = 0; row <= size; row++) for (let col = 0; col < size; col++) lines.push({ across: true, row, col });
  const down = lines.length;
  for (let row = 0; row < size; row++) for (let col = 0; col <= size; col++) lines.push({ across: false, row, col });
  const sides: number[][] = lines.map(() => []);
  const around: number[][] = [];
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const four = [row * size + col, (row + 1) * size + col, down + row * (size + 1) + col, down + row * (size + 1) + col + 1];
      for (const e of four) sides[e]!.push(around.length);
      around.push(four);
    }
  return { size, lines, sides, around };
}

const GRIDS = new Map<number, Grid>();
export function gridOf(size: number): Grid {
  let g = GRIDS.get(size);
  if (!g) GRIDS.set(size, (g = makeGrid(size)));
  return g;
}

/** Lines on the biggest board: no line's number reaches this. */
const MOST_LINES = 2 * 6 * 7;

// ---------------------------------------------------------------------------------------
// Playing.

export function newGame(options: Options = { size: 5, clock: 0 }, now = 0): State {
  const grid = gridOf(options.size);
  return {
    size: options.size,
    clock: options.clock,
    lines: grid.lines.map(() => null),
    boxes: grid.around.map(() => null),
    turn: 0,
    log: [],
    deadline: options.clock ? now + options.clock * 1000 : null,
    places: null,
  };
}

export function scoreOf(boxes: (Seat | null)[]): [number, number] {
  const score: [number, number] = [0, 0];
  for (const b of boxes) if (b !== null) score[b]++;
  return score;
}

export const openLines = (s: Pick<State, 'lines'>): number[] => s.lines.flatMap((l, i) => (l === null ? [i] : []));

/** Draws a line, or says why it can't be. */
export function play(s: State, seat: number, edge: number, now = 0, late = false): State | { error: string } {
  if (s.places) return { error: 'The game is over.' };
  if (seat !== s.turn) return { error: 'It’s not your move.' };
  if (!Number.isInteger(edge) || edge < 0 || edge >= s.lines.length) return { error: 'There’s no line there.' };
  if (s.lines[edge] !== null) return { error: 'That line is already drawn.' };
  const grid = gridOf(s.size);
  const me = s.turn;
  const lines = s.lines.map((l, i) => (i === edge ? me : l));
  const closed = grid.sides[edge]!.filter((b) => grid.around[b]!.every((e) => lines[e] !== null));
  const boxes = closed.length ? s.boxes.map((b, i) => (closed.includes(i) ? me : b)) : s.boxes;
  const log: LogEntry[] = [...s.log, { seat: me, edge, closed, ...(late ? { late: true as const } : {}) }];
  const over = log.length === lines.length;
  const [a, b] = scoreOf(boxes);
  return {
    ...s,
    lines,
    boxes,
    turn: closed.length ? me : ((1 - me) as Seat),
    log,
    deadline: s.clock && !over ? now + s.clock * 1000 : null,
    places: !over ? null : a === b ? [1, 1] : a > b ? [1, 2] : [2, 1],
  };
}

export function viewFor(s: State, _seat: number | null, now: number): View {
  return {
    size: s.size,
    lines: s.lines,
    boxes: s.boxes,
    turn: s.turn,
    log: s.log,
    score: scoreOf(s.boxes),
    timeLeft: s.deadline !== null && !s.places ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

// ---------------------------------------------------------------------------------------
// The computer players.
//
// They think of the board as boxes with lines still open round them. A box with one line
// left is there for the taking; a line is safe if it doesn't leave a box like that. Once no
// safe line is left, the rest of the board is chains and loops of boxes that all fall
// together, and the game is about who has to open each one.

/** A position to try lines on and take them back. */
interface Board {
  grid: Grid;
  open: boolean[];
  /** How many lines each box has left. */
  left: number[];
}

function boardOf(s: Pick<State, 'size' | 'lines'>): Board {
  const grid = gridOf(s.size);
  const open = s.lines.map((l) => l === null);
  return { grid, open, left: grid.around.map((four) => four.filter((e) => open[e]).length) };
}

function draw(b: Board, e: number) {
  b.open[e] = false;
  for (const x of b.grid.sides[e]!) b.left[x]!--;
}
function undraw(b: Board, e: number) {
  b.open[e] = true;
  for (const x of b.grid.sides[e]!) b.left[x]!++;
}

const isSafe = (b: Board, e: number): boolean => b.grid.sides[e]!.every((x) => b.left[x]! > 2);

/**
 * Boxes that can be taken one after another, starting at one with a single line left.
 * `lines` are the ones that take them, in order. `shut`: the far end can be taken from too
 * (an opened loop, or a pair left behind); otherwise the last line is the way out.
 */
interface Run {
  boxes: number;
  lines: number[];
  shut: boolean;
}

function runFrom(b: Board, start: number): Run & { end: number } {
  const lines: number[] = [];
  let boxes = 1;
  let at = start;
  let came = -1;
  for (;;) {
    const e = b.grid.around[at]!.find((x) => b.open[x] && x !== came)!;
    lines.push(e);
    const next = b.grid.sides[e]!.find((x) => x !== at);
    if (next === undefined || b.left[next]! > 2) return { boxes, lines, shut: false, end: at };
    boxes++;
    if (b.left[next] === 1) return { boxes, lines, shut: true, end: next };
    at = next;
    came = e;
  }
}

function runs(b: Board): Run[] {
  const out: Run[] = [];
  const seen = new Set<number>();
  for (let x = 0; x < b.left.length; x++) {
    if (b.left[x] !== 1 || seen.has(x)) continue;
    const r = runFrom(b, x);
    if (r.shut) seen.add(r.end);
    out.push(r);
  }
  return out;
}

/** Whether a run is long enough to leave its end behind (the double-cross): the boxes that costs, or 0. */
const leaves = (r: Run): number => (r.shut ? (r.boxes >= 4 ? 4 : 0) : r.boxes >= 2 ? 2 : 0);

/** The run to leave the end of, if any: an open-ended one costs 2 boxes, a loop 4. The longest first. */
function runToKeep(all: Run[]): Run | null {
  return all.filter((r) => leaves(r)).sort((a, z) => leaves(a) - leaves(z) || z.boxes - a.boxes)[0] ?? null;
}

/** Takes every box there for the taking; returns the lines drawn and how many boxes that was. */
function takeAll(b: Board, around: number[]): { drawn: number[]; boxes: number } {
  const drawn: number[] = [];
  let boxes = 0;
  const todo = [...around];
  while (todo.length) {
    const x = todo.pop()!;
    if (b.left[x] !== 1) continue;
    const e = b.grid.around[x]!.find((y) => b.open[y])!;
    draw(b, e);
    drawn.push(e);
    for (const y of b.grid.sides[e]!) {
      if (b.left[y] === 0) boxes++;
      else todo.push(y);
    }
  }
  return { drawn, boxes };
}

/** How many positions a search may look at before it gives up. Counted, not timed: a Worker's clock stands still while it computes. */
const MAX_NODES = 1500;
/** With more safe lines than this, a search won't finish: play the rest out at random instead. */
const FEW_SAFE = 9;

/**
 * Plays the endgame out. A position's value is how many more boxes the player to move gets
 * than the other one, from here on. It has nothing to take, so they draw a safe line, or open some
 * boxes; whoever is handed boxes takes them all and moves next, or leaves the last 2 (4 of a
 * loop) so the other player has to.
 */
class Endgame {
  private seen = new Map<number, number>();
  private bit: number[];
  private nodes = 0;
  constructor(private b: Board) {
    let n = 0;
    this.bit = b.open.map((o) => (o ? 2 ** n++ : 0));
  }

  /** The value for the player to move, or null if there's too much to search. */
  value(): number | null {
    return this.run(() => this.search(this.key()).value);
  }
  best(): number | null {
    return this.run(() => this.search(this.key(), true).edge);
  }

  private run<T>(f: () => T): T | null {
    const lines = this.b.open.flatMap((o, e) => (o ? [e] : []));
    // A position's key is a bit for each open line, in a whole number: 52 fit.
    if (lines.length > 52 || lines.filter((e) => isSafe(this.b, e)).length > FEW_SAFE) return null;
    const before = { open: [...this.b.open], left: [...this.b.left] };
    try {
      return f();
    } catch (err) {
      if (err !== TOO_MUCH) throw err;
      this.b.open = before.open;
      this.b.left = before.left;
      return null;
    }
  }

  private key(): number {
    let k = 0;
    for (let e = 0; e < this.bit.length; e++) if (this.b.open[e]) k += this.bit[e]!;
    return k;
  }

  private search(key: number, root = false): { value: number; edge: number } {
    if (key === 0) return { value: 0, edge: -1 };
    const known = this.seen.get(key);
    if (known !== undefined && !root) return { value: known, edge: -1 };
    if (++this.nodes > MAX_NODES) throw TOO_MUCH;
    const b = this.b;
    let value = -Infinity;
    let edge = -1;
    const opens = new Map<number, { e: number; boxes: number; cost: number }>();
    let safe = false;
    for (let e = 0; e < b.open.length; e++) {
      if (!b.open[e]) continue;
      if (isSafe(b, e)) {
        safe = true;
        draw(b, e);
        const v = -this.search(key - this.bit[e]!).value;
        undraw(b, e);
        if (v > value) [value, edge] = [v, e];
        continue;
      }
      // Opens a run: where that leaves the board, whichever of its lines is drawn.
      draw(b, e);
      const keep = runToKeep(runs(b));
      const { drawn, boxes } = takeAll(b, b.grid.sides[e]!);
      const after = drawn.reduce((k, x) => k - this.bit[x]!, key - this.bit[e]!);
      for (const x of drawn.reverse()) undraw(b, x);
      undraw(b, e);
      const cost = keep ? leaves(keep) : 0;
      const same = opens.get(after);
      if (!same || cost < same.cost) opens.set(after, { e, boxes, cost });
    }
    for (const [after, o] of opens) {
      // While safe lines are left, only giving away a box or two can be worth it.
      if (safe && o.boxes > 2) continue;
      draw(b, o.e);
      const { drawn } = takeAll(b, b.grid.sides[o.e]!);
      const rest = this.search(after).value;
      for (const x of drawn.reverse()) undraw(b, x);
      undraw(b, o.e);
      const v = -Math.max(o.boxes + rest, o.cost ? o.boxes - 2 * o.cost - rest : -Infinity);
      if (v > value) [value, edge] = [v, o.e];
    }
    this.seen.set(key, value);
    return { value, edge };
  }
}
const TOO_MUCH = new Error('Too much to search.');

/** About how the rest goes for the player to move once only chains and loops are left, opening the shortest first. */
function chainsValue(b: Board): number {
  const seen = new Set<number>();
  const parts: { boxes: number; cost: number }[] = [];
  for (let x = 0; x < b.left.length; x++) {
    if (b.left[x] !== 2 || seen.has(x)) continue;
    let boxes = 1;
    let loop = false;
    seen.add(x);
    for (const first of b.grid.around[x]!) {
      if (!b.open[first] || loop) continue;
      let at = x;
      let e = first;
      for (;;) {
        const next = b.grid.sides[e]!.find((y) => y !== at);
        if (next === x) loop = true;
        if (next === undefined || b.left[next] !== 2 || seen.has(next)) break;
        seen.add(next);
        boxes++;
        at = next;
        e = b.grid.around[next]!.find((y) => b.open[y] && y !== e)!;
      }
    }
    parts.push({ boxes, cost: loop ? 4 : boxes > 2 ? 2 : 0 });
  }
  parts.sort((a, z) => z.boxes - a.boxes);
  let v = 0;
  for (const p of parts) v = -Math.max(p.boxes + v, p.cost ? p.boxes - 2 * p.cost - v : -Infinity);
  return v;
}

/** With plenty of safe lines left: try some, play the other safe ones out at random many times, and keep the one that ends best. */
function playOuts(b: Board, safe: number[], rand: () => number): number {
  const tries = shuffle([...safe], rand).slice(0, 10);
  let best = tries[0]!;
  let bestV = -Infinity;
  for (const e of tries) {
    draw(b, e);
    let sum = 0;
    for (let i = 0; i < 30; i++) {
      const drawn: number[] = [];
      for (const x of shuffle([...safe], rand))
        if (b.open[x] && isSafe(b, x)) {
          draw(b, x);
          drawn.push(x);
        }
      const v = chainsValue(b);
      // Whoever draws the last safe line leaves the other to open the first chain.
      sum += drawn.length % 2 ? v : -v;
      for (const x of drawn) undraw(b, x);
    }
    undraw(b, e);
    if (sum > bestV) [bestV, best] = [sum, e];
  }
  return best;
}

function shuffle<T>(list: T[], rand: () => number): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}

/** The line that opens the fewest boxes. */
function cheapest(b: Board, lines: number[]): number {
  let best = lines[0]!;
  let fewest = Infinity;
  for (const e of lines) {
    draw(b, e);
    const keep = runToKeep(runs(b));
    const { drawn, boxes } = takeAll(b, b.grid.sides[e]!);
    for (const x of drawn.reverse()) undraw(b, x);
    undraw(b, e);
    // Of two boxes, better the line that doesn't let them be left behind.
    const v = boxes + (keep ? 0.5 : 0);
    if (v < fewest) [fewest, best] = [v, e];
  }
  return best;
}

function hardLine(b: Board, lines: number[], rand: () => number): number {
  const free = runs(b);
  if (free.length) {
    const keep = runToKeep(free);
    const other = free.find((r) => r !== keep);
    if (other) return other.lines[0]!;
    const cost = leaves(keep!);
    if (keep!.boxes > cost) return keep!.lines[0]!;
    // Down to the last 2 (or 4): take them and move next, or leave them and don't.
    const after: Board = { grid: b.grid, open: [...b.open], left: [...b.left] };
    takeAll(after, after.left.map((_, x) => x));
    const rest = new Endgame(after).value();
    return rest !== null && rest < -cost ? keep!.lines[1]! : keep!.lines[0]!;
  }
  const best = new Endgame(b).best();
  if (best !== null) return best;
  const safe = lines.filter((e) => isSafe(b, e));
  return safe.length ? playOuts(b, safe, rand) : cheapest(b, lines);
}

/**
 * A computer player's line. Easy usually takes a box it can have and otherwise draws
 * anything. Medium always takes boxes, and doesn't hand any over while it can help it. Hard
 * counts chains too: it opens the shortest, and leaves the end of one to stay in charge.
 */
export function botMove(s: State, _seat: number, level: BotLevel, rand: () => number): Move {
  const b = boardOf(s);
  const lines = openLines(s);
  const pick = (from: number[]): Move => ({ edge: from[Math.floor(rand() * from.length)]! });
  if (level === 'hard') return { edge: hardLine(b, lines, rand) };
  const takes = lines.filter((e) => b.grid.sides[e]!.some((x) => b.left[x] === 1));
  if (takes.length && (level === 'medium' || rand() < 0.8)) return pick(takes);
  if (level === 'easy') return pick(lines);
  const safe = lines.filter((e) => isSafe(b, e));
  return pick(safe.length ? safe : lines);
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const { size, clock } = raw as Record<string, unknown>;
  if (!SIZES.includes(size as Options['size']) || !CLOCKS.includes(clock as Options['clock'])) return null;
  return { size: size as Options['size'], clock: clock as Options['clock'] };
}

export function parseMove(raw: unknown): Move | null {
  if (!raw || typeof raw !== 'object') return null;
  const { edge } = raw as Record<string, unknown>;
  return Number.isInteger(edge) && (edge as number) >= 0 && (edge as number) < MOST_LINES ? { edge: edge as number } : null;
}

export const dots: TableRules<State, Move, View, Options> = {
  id: 'dots',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: { size: 5, clock: 0 },
  parseOptions,
  parseMove,
  start: (_seats, options, ctx: Ctx) => newGame(options, ctx.now),
  move: (s, seat, m, ctx) => play(s, seat, m.edge, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : [s.turn]),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => {
    if (s.places || s.deadline === null || ctx.now < s.deadline) return null;
    const lines = openLines(s);
    const r = play(s, s.turn, lines[Math.min(lines.length - 1, Math.floor(ctx.rand() * lines.length))]!, ctx.now, true);
    return 'error' in r ? null : r;
  },
  bot: botMove,
};
