/**
 * Tack's rules, for both boards. No React, so the page, the computer player and the
 * online game's Durable Object all use the same rules.
 *
 * - **Classic**: tic-tac-toe on one 3×3 board.
 * - **Ultimate**: nine small boards in a 3×3. Where you play in a small board sends the
 *   other player to the matching small board (play the top-right square, and they must
 *   play in the top-right board). Three in a row wins a small board, and three small
 *   boards in a row win the game. A small board that's won or full is closed: nobody
 *   plays in it again, and anyone sent there may play in any open board. A full board
 *   with no winner counts for nobody.
 *
 * Classic is the same game with one small board, so both share this code. A cell is
 * `board * 9 + square`: board 0–8 and square 0–8, each left to right, top to bottom.
 * Classic has only board 0, so its cells are 0–8.
 */

export type Mark = 'X' | 'O';
export type Variant = 'classic' | 'ultimate';
export type Line = readonly [number, number, number];

/** A small board: won by X or O, full with no winner ('draw'), or still open (null). */
export type BoardResult = Mark | 'draw' | null;

/**
 * How the game ended. `line` is the three in a row: squares for classic, small boards
 * for ultimate.
 */
export type Result = { winner: Mark; line: Line } | { winner: 'draw' };

export interface Game {
  variant: Variant;
  /** Every cell: 9 for classic, 81 for ultimate (`board * 9 + square`). */
  cells: (Mark | null)[];
  /** Each small board's result: 1 for classic, 9 for ultimate. */
  boards: BoardResult[];
  /** The three in a row that won each small board, if one did. */
  boardLines: (Line | null)[];
  /** The small board the next move must be in, or null for any open one. */
  active: number | null;
  /** Whose turn it is. X always starts. */
  turn: Mark;
  /** Every move so far, as cells. */
  moves: number[];
  result: Result | null;
}

export const LINES: readonly Line[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6],            // diagonals
];

export const VARIANTS: readonly Variant[] = ['classic', 'ultimate'];
export const isVariant = (v: unknown): v is Variant => v === 'classic' || v === 'ultimate';

export const other = (m: Mark): Mark => (m === 'X' ? 'O' : 'X');
export const boardCount = (v: Variant) => (v === 'classic' ? 1 : 9);
export const cellCount = (v: Variant) => boardCount(v) * 9;
export const boardOf = (cell: number) => Math.floor(cell / 9);
export const squareOf = (cell: number) => cell % 9;

/** The cell at a row and column of the full grid (3×3 for classic, 9×9 for ultimate). */
export function cellAt(variant: Variant, row: number, col: number): number {
  if (variant === 'classic') return row * 3 + col;
  return (Math.floor(row / 3) * 3 + Math.floor(col / 3)) * 9 + (row % 3) * 3 + (col % 3);
}

export function newGame(variant: Variant): Game {
  const boards = boardCount(variant);
  return {
    variant,
    cells: Array(boards * 9).fill(null),
    boards: Array(boards).fill(null),
    boardLines: Array(boards).fill(null),
    active: variant === 'classic' ? 0 : null,
    turn: 'X',
    moves: [],
    result: null,
  };
}

/** Three of the same in a row among nine values, if there is one. */
function threeInARow<T>(nine: readonly T[], is: (v: T) => Mark | null): { winner: Mark; line: Line } | null {
  for (const line of LINES) {
    const m = is(nine[line[0]]!);
    if (m && m === is(nine[line[1]]!) && m === is(nine[line[2]]!)) return { winner: m, line };
  }
  return null;
}

const asMark = (v: Mark | null | 'draw'): Mark | null => (v === 'X' || v === 'O' ? v : null);

/** Whether a small board can still be played in. */
export const isOpen = (g: Game, board: number) => g.boards[board] === null;

/** The small boards the next move may be in. */
export function playableBoards(g: Game): number[] {
  if (g.result) return [];
  if (g.active !== null) return [g.active];
  return g.boards.flatMap((r, b) => (r === null ? [b] : []));
}

/** Every move the player whose turn it is may make. */
export function legalMoves(g: Game): number[] {
  const out: number[] = [];
  for (const b of playableBoards(g)) for (let s = 0; s < 9; s++) if (g.cells[b * 9 + s] === null) out.push(b * 9 + s);
  return out;
}

export function isLegal(g: Game, cell: number): boolean {
  if (g.result || !Number.isInteger(cell) || cell < 0 || cell >= g.cells.length) return false;
  if (g.cells[cell] !== null) return false;
  const b = boardOf(cell);
  return isOpen(g, b) && (g.active === null || g.active === b);
}

/** The game after the player whose turn it is plays `cell`, or the same game if that move isn't allowed. */
export function play(g: Game, cell: number): Game {
  if (!isLegal(g, cell)) return g;
  const mark = g.turn;
  const b = boardOf(cell);
  const cells = g.cells.slice();
  cells[cell] = mark;
  const boards = g.boards.slice();
  const boardLines = g.boardLines.slice();

  const small = cells.slice(b * 9, b * 9 + 9);
  const won = threeInARow(small, (v) => v);
  if (won) {
    boards[b] = won.winner;
    boardLines[b] = won.line;
  } else if (small.every(Boolean)) {
    boards[b] = 'draw';
  }

  let result: Result | null = null;
  if (g.variant === 'classic') {
    if (boards[0] === 'draw') result = { winner: 'draw' };
    else if (boards[0]) result = { winner: boards[0], line: boardLines[0]! };
  } else {
    const big = threeInARow(boards, asMark);
    if (big) result = big;
    else if (boards.every((r) => r !== null)) result = { winner: 'draw' };
  }

  const square = squareOf(cell);
  const active = result ? null : g.variant === 'classic' ? 0 : boards[square] === null ? square : null;
  return { variant: g.variant, cells, boards, boardLines, active, turn: other(mark), moves: [...g.moves, cell], result };
}

/** The game after these moves, or null if any of them isn't allowed. */
export function replay(variant: Variant, moves: readonly number[]): Game | null {
  let g = newGame(variant);
  for (const m of moves) {
    const next = play(g, m);
    if (next === g) return null;
    g = next;
  }
  return g;
}
