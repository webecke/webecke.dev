/**
 * Tack's computer player, for both boards. No React; the page runs it in a Web Worker
 * (src/games/tack/ai.worker.ts) so the page never freezes while it thinks.
 *
 * Classic:
 * - easy: takes a win it sees half the time, otherwise plays anywhere.
 * - medium: wins if it can, blocks if it must, then the middle, a corner, anything. Two
 *   threats at once (a fork) beat it.
 * - hard: looks at every possible game (minimax), so it never loses.
 *
 * Ultimate has far too many games to look at them all, so it uses Monte Carlo tree
 * search: it plays many quick random games from the position, grows a tree of the moves
 * that keep winning, and plays the move it tried most. More games make it stronger; the
 * levels are how many it gets (or how long, in the browser). It keeps the board as bit
 * masks (9 bits per small board) so a random game takes microseconds.
 *
 * `random` is passed in, so tests can repeat a game exactly.
 */
import { LINES, legalMoves, play, type Game, type Mark } from './rules';

export type Level = 'easy' | 'medium' | 'hard';
export const LEVELS: readonly Level[] = ['easy', 'medium', 'hard'];
export const isLevel = (v: unknown): v is Level => v === 'easy' || v === 'medium' || v === 'hard';

export interface ThinkOptions {
  random?: () => number;
  /** Ultimate: random games to play. Defaults to the level's. */
  iterations?: number;
  /** Ultimate: stop after this many milliseconds, even with iterations left. */
  timeMs?: number;
  /** Where the time comes from (tests replace it). */
  now?: () => number;
}

/** Random games for each level on ultimate. Hard also stops at HARD_TIME_MS in the browser. */
export const ULTIMATE_ITERATIONS: Record<Level, number> = { easy: 120, medium: 2500, hard: 100_000 };
export const HARD_TIME_MS = 1500;
/** On easy, how often ultimate plays any old move instead of thinking. */
const EASY_SLIP = 0.25;

/** The computer's move for the player whose turn it is, or null if the game is over. */
export function chooseMove(g: Game, level: Level, options: ThinkOptions = {}): number | null {
  const random = options.random ?? Math.random;
  const moves = legalMoves(g);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0]!;
  if (g.variant === 'classic') {
    if (level === 'easy') return classicEasy(g, moves, random);
    if (level === 'medium') return classicMedium(g, moves, random);
    return classicHard(g, random);
  }
  if (level === 'easy' && random() < EASY_SLIP) return pick(moves, random);
  return mcts(g, options.iterations ?? ULTIMATE_ITERATIONS[level], random, options.timeMs, options.now);
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

// ---- Classic ---------------------------------------------------------------------

/** A square that would finish three in a row for `mark`, if there is one. */
function finishing(cells: readonly (Mark | null)[], mark: Mark): number | null {
  for (const line of LINES) {
    const mine = line.filter((i) => cells[i] === mark).length;
    const free = line.filter((i) => cells[i] === null);
    if (mine === 2 && free.length === 1) return free[0]!;
  }
  return null;
}

function classicEasy(g: Game, moves: number[], random: () => number): number {
  const win = finishing(g.cells, g.turn);
  if (win !== null && random() < 0.5) return win;
  return pick(moves, random);
}

function classicMedium(g: Game, moves: number[], random: () => number): number {
  const me = g.turn;
  const them: Mark = me === 'X' ? 'O' : 'X';
  const win = finishing(g.cells, me);
  if (win !== null) return win;
  const block = finishing(g.cells, them);
  if (block !== null) return block;
  if (g.cells[4] === null) return 4;
  const free = (cells: number[]) => cells.filter((i) => moves.includes(i));
  const corners = free([0, 2, 6, 8]);
  return corners.length ? pick(corners, random) : pick(moves, random);
}

/**
 * The best score the player to move can force: above 0 a win (sooner is higher), 0 a
 * draw, below 0 a loss (later is higher).
 */
function minimax(g: Game, memo: Map<string, number>): number {
  if (g.result) return g.result.winner === 'draw' ? 0 : -(10 - g.moves.length); // the player who just moved won
  const key = g.cells.map((c) => c ?? '.').join('');
  const known = memo.get(key);
  if (known !== undefined) return known;
  let best = -Infinity;
  for (const m of legalMoves(g)) best = Math.max(best, -minimax(play(g, m), memo));
  memo.set(key, best);
  return best;
}

function classicHard(g: Game, random: () => number): number {
  const memo = new Map<string, number>();
  let best = -Infinity;
  let bests: number[] = [];
  for (const m of legalMoves(g)) {
    const score = -minimax(play(g, m), memo);
    if (score > best) [best, bests] = [score, [m]];
    else if (score === best) bests.push(m);
  }
  // Every move that's just as good, picked at random, so games aren't all the same.
  return pick(bests, random);
}

// ---- Ultimate: bit masks ---------------------------------------------------------

/** WINS[mask] is 1 if the 9-bit mask holds three in a row. */
const WINS = new Uint8Array(512);
for (let mask = 0; mask < 512; mask++) {
  WINS[mask] = LINES.some(([a, b, c]) => (mask >> a) & (mask >> b) & (mask >> c) & 1) ? 1 : 0;
}
/** BITS[mask]: how many bits are set. */
const BITS = new Uint8Array(512);
for (let mask = 1; mask < 512; mask++) BITS[mask] = (mask & 1) + BITS[mask >> 1]!;

const FULL = 511;
const NOBODY = -1;
const DRAW = 2;

/** A position as bit masks. Players are 0 (X) and 1 (O). */
class Position {
  /** Squares taken in each small board, for each player: mine[player * 9 + board]. */
  taken = new Uint16Array(18);
  /** Small boards each player has won, and every closed one (won or full). */
  won = [0, 0];
  closed = 0;
  /** The small board the next move must be in, or -1 for any open one. */
  active = -1;
  turn = 0;
  /** 0 or 1 when someone has won, DRAW when it's a draw, NOBODY while it's on. */
  winner = NOBODY;

  static from(g: Game): Position {
    const p = new Position();
    for (let b = 0; b < 9; b++) {
      for (let s = 0; s < 9; s++) {
        const c = g.cells[b * 9 + s];
        if (c) p.taken[(c === 'X' ? 0 : 9) + b]! |= 1 << s;
      }
      const r = g.boards[b];
      if (r === 'X') p.won[0] |= 1 << b;
      if (r === 'O') p.won[1] |= 1 << b;
      if (r !== null) p.closed |= 1 << b;
    }
    p.active = g.active ?? -1;
    p.turn = g.turn === 'X' ? 0 : 1;
    p.winner = !g.result ? NOBODY : g.result.winner === 'draw' ? DRAW : g.result.winner === 'X' ? 0 : 1;
    return p;
  }

  copyFrom(o: Position): void {
    this.taken.set(o.taken);
    this.won[0] = o.won[0]!;
    this.won[1] = o.won[1]!;
    this.closed = o.closed;
    this.active = o.active;
    this.turn = o.turn;
    this.winner = o.winner;
  }

  private free(b: number): number {
    return FULL & ~(this.taken[b]! | this.taken[9 + b]!);
  }

  /** Writes the legal moves into `out` and returns how many there are. */
  moves(out: Int8Array): number {
    let n = 0;
    if (this.winner !== NOBODY) return 0;
    const from = this.active >= 0 ? this.active : 0;
    const to = this.active >= 0 ? this.active : 8;
    for (let b = from; b <= to; b++) {
      if ((this.closed >> b) & 1) continue;
      let f = this.free(b);
      while (f) {
        const bit = f & -f;
        out[n++] = b * 9 + 31 - Math.clz32(bit);
        f ^= bit;
      }
    }
    return n;
  }

  /** A random legal move, or -1 if the game is over. Doesn't allocate. */
  randomMove(random: () => number): number {
    if (this.winner !== NOBODY) return -1;
    if (this.active >= 0) return this.active * 9 + nthBit(this.free(this.active), Math.floor(random() * BITS[this.free(this.active)]!));
    let total = 0;
    for (let b = 0; b < 9; b++) if (!((this.closed >> b) & 1)) total += BITS[this.free(b)]!;
    let k = Math.floor(random() * total);
    for (let b = 0; b < 9; b++) {
      if ((this.closed >> b) & 1) continue;
      const f = this.free(b);
      const n = BITS[f]!;
      if (k < n) return b * 9 + nthBit(f, k);
      k -= n;
    }
    return -1;
  }

  play(move: number): void {
    const b = (move / 9) | 0;
    const s = move - b * 9;
    const me = this.turn;
    const mine = (this.taken[me * 9 + b]! |= 1 << s);
    if (WINS[mine]) {
      this.won[me] |= 1 << b;
      this.closed |= 1 << b;
      if (WINS[this.won[me]!]) this.winner = me;
    } else if ((mine | this.taken[(1 - me) * 9 + b]!) === FULL) {
      this.closed |= 1 << b;
    }
    if (this.winner === NOBODY && this.closed === FULL) this.winner = DRAW;
    this.active = (this.closed >> s) & 1 ? -1 : s;
    this.turn = 1 - me;
  }
}

/** The position of the k-th set bit (from 0) in a mask. */
function nthBit(mask: number, k: number): number {
  for (let i = 0; i < k; i++) mask &= mask - 1;
  return 31 - Math.clz32(mask & -mask);
}

// ---- Ultimate: Monte Carlo tree search -------------------------------------------

interface Node {
  move: number;
  /** Who made `move` (0 or 1): `score` is from their side. */
  player: number;
  parent: Node | null;
  children: Node[];
  /** Moves from here not yet in `children`. */
  untried: number[] | null;
  visits: number;
  /** 1 for each win and 0.5 for each draw, for `player`. */
  score: number;
}

/** How much the search tries moves it knows little about. √2 is the textbook value; a bit less suits this game. */
const EXPLORE = 1.2;

function mcts(g: Game, iterations: number, random: () => number, timeMs?: number, now: () => number = () => Date.now()): number {
  const root = Position.from(g);
  const buffer = new Int8Array(81);
  const rootMoves = Array.from(buffer.subarray(0, root.moves(buffer)));

  // A move that wins the game outright is always right; searching might not be sure.
  const scratch = new Position();
  for (const m of rootMoves) {
    scratch.copyFrom(root);
    scratch.play(m);
    if (scratch.winner === root.turn) return m;
  }

  const tree: Node = { move: -1, player: 1 - root.turn, parent: null, children: [], untried: rootMoves.slice(), visits: 0, score: 0 };
  const pos = new Position();
  const deadline = timeMs === undefined ? Infinity : now() + timeMs;

  for (let i = 0; i < iterations; i++) {
    if ((i & 255) === 0 && i > 0 && now() >= deadline) break;
    pos.copyFrom(root);
    let node = tree;

    // Down the tree, by the best balance of "wins a lot" and "barely tried".
    while (node.untried !== null && node.untried.length === 0 && node.children.length > 0) {
      const logN = Math.log(node.visits);
      let best = node.children[0]!;
      let bestValue = -Infinity;
      for (const c of node.children) {
        const v = c.score / c.visits + EXPLORE * Math.sqrt(logN / c.visits);
        if (v > bestValue) [best, bestValue] = [c, v];
      }
      node = best;
      pos.play(node.move);
    }

    // Add one new move to the tree.
    if (node.untried === null) node.untried = Array.from(buffer.subarray(0, pos.moves(buffer)));
    if (node.untried.length > 0) {
      const k = Math.floor(random() * node.untried.length);
      const move = node.untried[k]!;
      node.untried[k] = node.untried[node.untried.length - 1]!;
      node.untried.pop();
      const player = pos.turn;
      pos.play(move);
      const child: Node = { move, player, parent: node, children: [], untried: null, visits: 0, score: 0 };
      node.children.push(child);
      node = child;
    }

    // Play the rest of the game at random.
    while (pos.winner === NOBODY) pos.play(pos.randomMove(random));

    // Count the result all the way back up.
    for (let n: Node | null = node; n; n = n.parent) {
      n.visits++;
      if (pos.winner === DRAW) n.score += 0.5;
      else if (pos.winner === n.player) n.score += 1;
    }
  }

  let best = tree.children[0];
  for (const c of tree.children) if (!best || c.visits > best.visits) best = c;
  return best ? best.move : rootMoves[0]!;
}
