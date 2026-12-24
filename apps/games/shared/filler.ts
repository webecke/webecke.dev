/**
 * Filler's rules (no React): two players flood a board of colored tiles outward from
 * opposite corners.
 *
 * The board is dealt so that no two side-by-side tiles share a color, and the two starting
 * corners (seat 0 bottom left, seat 1 top right) differ. A move picks a color: everything
 * you own turns that color, and every unowned tile of it that touches your land (edge to
 * edge, running on through tiles of the same color) joins you. You can't pick your own
 * color or the other player's. Land never changes hands.
 *
 * The game ends when every tile is owned, when someone owns more than half, or after
 * DRY_MAX moves in a row that took nothing (so it always ends). Most tiles wins; the same
 * is a draw. Online tables may have a move clock: run out and a random allowed color is
 * picked for you.
 */
import type { BotLevel, Ctx, TableRules } from './table/rules';

export const COLORS = 6;
/** This many moves in a row that take nothing end the game. */
export const DRY_MAX = 6;
export const CLOCKS = [0, 30, 60] as const;
export const SIZES = { regular: { cols: 8, rows: 7 }, large: { cols: 10, rows: 9 } } as const;
export type Size = keyof typeof SIZES;

export interface Options {
  clock: (typeof CLOCKS)[number];
  size: Size;
}

export interface Move {
  /** 0 to COLORS - 1. */
  color: number;
}

export interface LogEntry {
  seat: 0 | 1;
  color: number;
  /** How many tiles it took. */
  took: number;
  /** The clock ran out, and the color was picked at random. */
  timedOut: boolean;
}

/** A board: a color and an owner (-1: nobody) for each tile, row by row from the top left. */
export interface Board {
  cols: number;
  rows: number;
  cells: number[];
  owner: number[];
}

export interface State extends Board {
  /** The colors as dealt: with the log, enough to show any earlier point in the game. */
  dealt: number[];
  turn: 0 | 1;
  log: LogEntry[];
  /** Moves in a row that took nothing. */
  dry: number;
  deadline: number | null;
  clock: Options['clock'];
  places: number[] | null;
}

/** Nothing is hidden in Filler: the view is what the board needs, with the clock as time left. */
export interface View {
  cols: number;
  rows: number;
  dealt: number[];
  turn: 0 | 1;
  log: LogEntry[];
  timeLeft: number | null;
  places: number[] | null;
}

type Size2 = Pick<Board, 'cols' | 'rows'>;

/** The tile a seat starts on. */
export const corner = (b: Size2, seat: number): number => (seat === 0 ? (b.rows - 1) * b.cols : b.cols - 1);

const NEXT = new Map<string, number[][]>();
/** The tiles beside each tile. */
export function neighbors({ cols, rows }: Size2): number[][] {
  const key = `${cols}x${rows}`;
  let all = NEXT.get(key);
  if (!all) {
    all = Array.from({ length: cols * rows }, (_, i) => {
      const x = i % cols;
      const y = Math.floor(i / cols);
      return [...(y > 0 ? [i - cols] : []), ...(x > 0 ? [i - 1] : []), ...(x < cols - 1 ? [i + 1] : []), ...(y < rows - 1 ? [i + cols] : [])];
    });
    NEXT.set(key, all);
  }
  return all;
}

/**
 * Colors for a new board. Each corner's two neighbors differ from each other as well, so
 * nobody's first move can be one that has to take nothing.
 */
export function deal(size: Size2, rand: () => number): number[] {
  const { cols, rows } = size;
  const near = neighbors(size);
  const cells: number[] = [];
  const topRight = corner(size, 1);
  const bottomLeft = corner(size, 0);
  for (let i = 0; i < cols * rows; i++) {
    const not = new Set(near[i]!.filter((n) => n < i).map((n) => cells[n]!));
    if (i === bottomLeft) not.add(cells[topRight]!);
    if (i === topRight + cols) not.add(cells[topRight - 1]!);
    if (i === bottomLeft + 1) not.add(cells[bottomLeft - cols]!);
    const free = Array.from({ length: COLORS }, (_, c) => c).filter((c) => !not.has(c));
    cells.push(free[Math.min(free.length - 1, Math.floor(rand() * free.length))]!);
  }
  return cells;
}

/** A dealt board with only the two corners owned. */
export function opening(size: Size2, dealt: number[]): Board {
  const owner = dealt.map(() => -1);
  owner[corner(size, 0)] = 0;
  owner[corner(size, 1)] = 1;
  return { cols: size.cols, rows: size.rows, cells: [...dealt], owner };
}

export function newGame(options: Options = filler.defaultOptions, rand: () => number = Math.random, now = 0): State {
  const size = SIZES[options.size];
  const dealt = deal(size, rand);
  return {
    ...opening(size, dealt),
    dealt,
    turn: 0,
    log: [],
    dry: 0,
    deadline: options.clock ? now + options.clock * 1000 : null,
    clock: options.clock,
    places: null,
  };
}

/** The color a seat's land is now. */
export const colorOf = (b: Board, seat: number): number => b.cells[corner(b, seat)]!;

export function scoreOf(b: Board): [number, number] {
  const n: [number, number] = [0, 0];
  for (const o of b.owner) if (o === 0 || o === 1) n[o]++;
  return n;
}

/** The unowned tiles a seat would take by picking this color. */
export function takes(b: Board, seat: number, color: number): number[] {
  const near = neighbors(b);
  const got = new Set<number>();
  const spread = (from: number) => {
    for (const n of near[from]!) {
      if (b.owner[n] !== -1 || b.cells[n] !== color || got.has(n)) continue;
      got.add(n);
      spread(n);
    }
  };
  b.owner.forEach((o, i) => o === seat && spread(i));
  return [...got];
}

/** The board after a seat picks a color. */
export function flood(b: Board, seat: number, color: number): { board: Board; took: number } {
  const got = takes(b, seat, color);
  const owner = [...b.owner];
  for (const i of got) owner[i] = seat;
  return { board: { cols: b.cols, rows: b.rows, cells: b.cells.map((c, i) => (owner[i] === seat ? color : c)), owner }, took: got.length };
}

/** The colors a seat may pick: all but its own and the other player's. */
export function legalColors(b: Board): number[] {
  const mine = colorOf(b, 0);
  const theirs = colorOf(b, 1);
  return Array.from({ length: COLORS }, (_, c) => c).filter((c) => c !== mine && c !== theirs);
}

export function checkMove(s: State, seat: number, m: Move): string | null {
  if (s.places) return 'The game is over.';
  if (seat !== s.turn) return 'It’s not your move.';
  if (!Number.isInteger(m.color) || m.color < 0 || m.color >= COLORS) return 'Pick one of the six colors.';
  if (m.color === colorOf(s, seat)) return 'That’s already your color. Pick another.';
  if (m.color === colorOf(s, 1 - seat)) return 'The other player has that color. Pick another.';
  return null;
}

export function play(s: State, seat: number, m: Move, now = 0, timedOut = false): State | { error: string } {
  const error = checkMove(s, seat, m);
  if (error) return { error };
  const { board, took } = flood(s, seat, m.color);
  const next: State = {
    ...s,
    ...board,
    turn: (1 - s.turn) as 0 | 1,
    log: [...s.log, { seat: s.turn, color: m.color, took, timedOut }],
    dry: took ? 0 : s.dry + 1,
    deadline: s.clock ? now + s.clock * 1000 : null,
  };
  const places = placesOf(next);
  return { ...next, places, deadline: places ? null : next.deadline };
}

function placesOf(s: State): number[] | null {
  const [a, b] = scoreOf(s);
  const half = s.cells.length / 2;
  if (a <= half && b <= half && a + b < s.cells.length && s.dry < DRY_MAX) return null;
  return a === b ? [1, 1] : a > b ? [1, 2] : [2, 1];
}

export function viewFor(s: State, _seat: number | null, now: number): View {
  return {
    cols: s.cols,
    rows: s.rows,
    dealt: s.dealt,
    turn: s.turn,
    log: s.log,
    timeLeft: s.deadline !== null && !s.places ? Math.max(0, s.deadline - now) : null,
    places: s.places,
  };
}

/** The board as it stood after the first `moves` moves. */
export function boardAfter(v: Pick<View, 'cols' | 'rows' | 'dealt' | 'log'>, moves: number): Board {
  let b = opening(v, v.dealt);
  for (const e of v.log.slice(0, moves)) b = flood(b, e.seat, e.color).board;
  return b;
}

// ---------------------------------------------------------------------------------------
// The computer players. Easy often picks at random; medium takes the most it can now; hard
// searches ahead, deeper as the board fills, for tiles owned and tiles it would reach first.

const WIN = 1e5;
/** How many positions a hard move may look at: a count, not a time, as time stands still in a Worker. */
const LOOKS = 12_000;

interface Search {
  b: Board;
  near: number[][];
  score: [number, number];
  color: [number, number];
  left: number;
}

/** How good the board is for `seat`: tiles owned, plus the unowned ones it's closer to. */
function worth(x: Search, seat: number): number {
  const { owner, cells } = x.b;
  const n = cells.length;
  const dist = [new Int8Array(n).fill(99), new Int8Array(n).fill(99)];
  for (const who of [0, 1]) {
    const d = dist[who]!;
    const queue: number[] = [];
    for (let i = 0; i < n; i++)
      if (owner[i] === who) {
        d[i] = 0;
        queue.push(i);
      }
    for (let at = 0; at < queue.length; at++) {
      const from = queue[at]!;
      for (const k of x.near[from]!)
        if (owner[k] === -1 && d[k] === 99) {
          d[k] = d[from]! + 1;
          queue.push(k);
        }
    }
  }
  let v = (x.score[seat]! - x.score[1 - seat]!) * 10;
  const mine = dist[seat]!;
  const theirs = dist[1 - seat]!;
  for (let i = 0; i < n; i++) {
    if (owner[i] !== -1) continue;
    if (mine[i]! < theirs[i]!) v += theirs[i] === 99 ? 10 : 7;
    else if (mine[i]! > theirs[i]!) v -= mine[i] === 99 ? 10 : 7;
    // The sooner the better, a little.
    v += (Math.min(theirs[i]!, 12) - Math.min(mine[i]!, 12)) * 0.3;
  }
  return v;
}

/** What each allowed color would take, most first: `takes` for all of them in one pass. */
function options(x: Search, seat: number): { color: number; got: number[] }[] {
  const { owner, cells } = x.b;
  const n = cells.length;
  const got: number[][] = Array.from({ length: COLORS }, () => []);
  const seen = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (owner[i] !== seat) continue;
    for (const k of x.near[i]!) {
      if (owner[k] !== -1 || seen[k]) continue;
      seen[k] = 1;
      const list = got[cells[k]!]!;
      let at = list.push(k) - 1;
      for (; at < list.length; at++)
        for (const j of x.near[list[at]!]!)
          if (owner[j] === -1 && !seen[j] && cells[j] === cells[k]) {
            seen[j] = 1;
            list.push(j);
          }
    }
  }
  const out = got.map((g, color) => ({ color, got: g })).filter((o) => o.color !== x.color[0] && o.color !== x.color[1]);
  return out.sort((p, q) => q.got.length - p.got.length);
}

function search(x: Search, seat: 0 | 1, depth: number, dry: number, alpha: number, beta: number): number {
  const half = x.b.cells.length / 2;
  const lead = x.score[seat] - x.score[1 - seat]!;
  if (x.score[0] > half || x.score[1] > half || x.score[0] + x.score[1] === x.b.cells.length || dry >= DRY_MAX)
    return lead === 0 ? 0 : Math.sign(lead) * (WIN + depth * 100) + lead;
  x.left--;
  if (depth === 0 || x.left <= 0) return worth(x, seat);
  let best = -Infinity;
  for (const o of options(x, seat)) {
    const v = attempt(x, seat, o, () => -search(x, (1 - seat) as 0 | 1, depth - 1, o.got.length ? 0 : dry + 1, -beta, -alpha));
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  return best;
}

/** Makes a move on the search's own board, looks, and takes it back. */
function attempt(x: Search, seat: 0 | 1, o: { color: number; got: number[] }, look: () => number): number {
  const was = x.color[seat];
  for (const i of o.got) x.b.owner[i] = seat;
  x.score[seat] += o.got.length;
  x.color[seat] = o.color;
  const v = look();
  for (const i of o.got) x.b.owner[i] = -1;
  x.score[seat] -= o.got.length;
  x.color[seat] = was;
  return v;
}

function hardMove(s: State, seat: 0 | 1, rand: () => number): number {
  const x: Search = {
    b: { cols: s.cols, rows: s.rows, cells: s.cells, owner: [...s.owner] },
    near: neighbors(s),
    score: scoreOf(s),
    color: [colorOf(s, 0), colorOf(s, 1)],
    left: LOOKS,
  };
  let order = options(x, seat);
  let best = order[0]!;
  const open = s.owner.filter((o) => o === -1).length;
  for (let depth = 2; depth <= Math.min(16, open + DRY_MAX); depth++) {
    const scored: { o: (typeof order)[number]; v: number }[] = [];
    let alpha = -Infinity;
    for (const o of order) {
      const v = attempt(x, seat, o, () => -search(x, (1 - seat) as 0 | 1, depth - 1, o.got.length ? 0 : s.dry + 1, -Infinity, -alpha));
      if (x.left <= 0) break;
      // Slightly different games from the same position.
      const shaken = v + rand() * 0.5;
      scored.push({ o, v: shaken });
      if (v > alpha) alpha = v;
    }
    // A look cut short isn't worth trusting; the one before it stands.
    if (x.left <= 0) break;
    scored.sort((a, z) => z.v - a.v);
    order = scored.map((y) => y.o);
    best = order[0]!;
    if (Math.abs(scored[0]!.v) >= WIN) break;
  }
  return best.color;
}

export function botMove(s: State, seat: number, level: BotLevel, rand: () => number): Move {
  if (level === 'hard') return { color: hardMove(s, seat as 0 | 1, rand) };
  const legal = legalColors(s);
  const any = () => legal[Math.floor(rand() * legal.length)]!;
  if (level === 'easy' && rand() < 0.5) return { color: any() };
  const ranked = legal.map((color) => ({ color, v: takes(s, seat, color).length + rand() * 0.5 })).sort((a, z) => z.v - a.v);
  return { color: ranked[0]!.color };
}

// ---------------------------------------------------------------------------------------
// As a table game.

export function parseOptions(raw: unknown): Options | null {
  if (!raw || typeof raw !== 'object') return null;
  const { clock, size } = raw as Record<string, unknown>;
  if (!CLOCKS.includes(clock as Options['clock'])) return null;
  if (size !== 'regular' && size !== 'large') return null;
  return { clock: clock as Options['clock'], size };
}

export function parseMove(raw: unknown): Move | null {
  if (!raw || typeof raw !== 'object') return null;
  const { color } = raw as Record<string, unknown>;
  return typeof color === 'number' && Number.isInteger(color) && color >= 0 && color < COLORS ? { color } : null;
}

export const filler: TableRules<State, Move, View, Options> = {
  id: 'filler',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: { clock: 0, size: 'regular' },
  parseOptions,
  parseMove,
  start: (_seats, options, ctx: Ctx) => newGame(options, ctx.rand, ctx.now),
  move: (s, seat, m, ctx) => play(s, seat, m, ctx.now),
  view: viewFor,
  toAct: (s) => (s.places ? [] : [s.turn]),
  result: (s) => s.places,
  deadline: (s) => (s.places ? null : s.deadline),
  timeout: (s, ctx) => {
    if (s.places || s.deadline === null || ctx.now < s.deadline) return null;
    const legal = legalColors(s);
    const r = play(s, s.turn, { color: legal[Math.min(legal.length - 1, Math.floor(ctx.rand() * legal.length))]! }, ctx.now, true);
    return 'error' in r ? null : r;
  },
  bot: botMove,
};
