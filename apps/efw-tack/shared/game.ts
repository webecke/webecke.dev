/** EFW-Tack's rules: plain tic-tac-toe on a 3×3 board. No React, so it's easy to test. */

export type Mark = 'X' | 'O';
export type Cell = Mark | null;
/** Nine cells, left to right, top to bottom. */
export type Board = Cell[];

export const EMPTY_BOARD: Board = Array(9).fill(null);

export const LINES: readonly [number, number, number][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6],            // diagonals
];

export type Outcome = { winner: Mark; line: [number, number, number] } | { winner: 'draw' } | null;

/** Who has won, a draw, or null while the game is still on. */
export function outcome(board: Board): Outcome {
  for (const line of LINES) {
    const [a, b, c] = line;
    const m = board[a];
    if (m && m === board[b] && m === board[c]) return { winner: m, line };
  }
  return board.every(Boolean) ? { winner: 'draw' } : null;
}

/** Whose turn it is: X always starts. */
export function nextMark(board: Board): Mark {
  const xs = board.filter((c) => c === 'X').length;
  const os = board.filter((c) => c === 'O').length;
  return xs === os ? 'X' : 'O';
}

/** The board after `mark` plays `cell`, or the same board if that move isn't allowed. */
export function play(board: Board, cell: number): Board {
  if (outcome(board) || board[cell] !== null || cell < 0 || cell > 8) return board;
  const next = board.slice();
  next[cell] = nextMark(board);
  return next;
}

/** A cell that would complete a line of `mark`, if there is one. */
function finishing(board: Board, mark: Mark): number | null {
  for (const [a, b, c] of LINES) {
    const cells = [a, b, c];
    const mine = cells.filter((i) => board[i] === mark).length;
    const free = cells.filter((i) => board[i] === null);
    if (mine === 2 && free.length === 1) return free[0]!;
  }
  return null;
}

/**
 * The computer's move, beatable on purpose: win if it can, block if it must, then take
 * the middle, then a corner, then anything. `random` is injectable for tests.
 */
export function computerMove(board: Board, random: () => number = Math.random): number | null {
  if (outcome(board)) return null;
  const me = nextMark(board);
  const them: Mark = me === 'X' ? 'O' : 'X';
  const win = finishing(board, me);
  if (win !== null) return win;
  const block = finishing(board, them);
  if (block !== null) return block;
  if (board[4] === null) return 4;
  const pick = (cells: number[]) => {
    const free = cells.filter((i) => board[i] === null);
    return free.length ? free[Math.floor(random() * free.length)]! : null;
  };
  return pick([0, 2, 6, 8]) ?? pick([1, 3, 5, 7]);
}
