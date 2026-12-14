// Tack's rules (shared/tack/rules.ts), both boards.
import { describe, expect, it } from 'vitest';
import { LINES, cellAt, isLegal, legalMoves, newGame, play, playableBoards, replay, type Game, type Mark } from '../shared/tack/rules';

const moves = (g: Game, ...cells: number[]) => cells.reduce((acc, c) => {
  const next = play(acc, c);
  if (next === acc) throw new Error(`move ${c} not allowed`);
  return next;
}, g);
/** Cell `square` of small board `board`. */
const at = (board: number, square: number) => board * 9 + square;

describe('classic', () => {
  it('starts with X and alternates', () => {
    const g = newGame('classic');
    expect(g.turn).toBe('X');
    expect(legalMoves(g)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const after = moves(g, 4, 0);
    expect(after.cells.map((c) => c ?? '.').join('')).toBe('O...X....');
    expect(after.turn).toBe('X');
    expect(after.moves).toEqual([4, 0]);
  });

  it('refuses a taken square, one off the board, and moves after the game ends', () => {
    const once = moves(newGame('classic'), 4);
    expect(play(once, 4)).toBe(once);
    expect(play(once, 9)).toBe(once);
    expect(play(once, -1)).toBe(once);
    expect(play(once, 1.5)).toBe(once);
    const won = moves(newGame('classic'), 0, 3, 1, 4, 2);
    expect(won.result).toEqual({ winner: 'X', line: [0, 1, 2] });
    expect(play(won, 8)).toBe(won);
    expect(legalMoves(won)).toEqual([]);
  });

  it('finds a draw', () => {
    // X O X / X O O / O X X
    const g = moves(newGame('classic'), 0, 1, 2, 4, 3, 5, 7, 6, 8);
    expect(g.result).toEqual({ winner: 'draw' });
  });

  it('wins on a diagonal for O', () => {
    const g = moves(newGame('classic'), 1, 0, 2, 4, 3, 8);
    expect(g.result).toEqual({ winner: 'O', line: [0, 4, 8] });
  });
});

describe('ultimate', () => {
  it('lets the first move go anywhere', () => {
    const g = newGame('ultimate');
    expect(g.cells).toHaveLength(81);
    expect(legalMoves(g)).toHaveLength(81);
    expect(playableBoards(g)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('sends the next player to the board matching the square just played', () => {
    // X plays the top-right square of the middle board: O must play in the top-right board.
    const g = moves(newGame('ultimate'), at(4, 2));
    expect(g.active).toBe(2);
    expect(legalMoves(g)).toEqual([18, 19, 20, 21, 22, 23, 24, 25, 26]);
    expect(isLegal(g, at(4, 0))).toBe(false);
    expect(isLegal(g, at(2, 0))).toBe(true);
  });

  it('closes a small board once it is won, and frees anyone sent there', () => {
    // Win board 4 for X: X needs squares 0,1,2 of board 4.
    const h = moves(newGame('ultimate'), at(4, 0), at(0, 4), at(4, 1), at(1, 4), at(4, 2));
    expect(h.boards[4]).toBe('X');
    expect(h.boardLines[4]).toEqual([0, 1, 2]);
    // X's last move was square 2, so O goes to board 2 (open).
    expect(h.active).toBe(2);
    // O plays square 4 of board 2: that would send X to board 4, which is closed, so X goes anywhere open.
    const i = moves(h, at(2, 4));
    expect(i.active).toBe(null);
    expect(playableBoards(i)).toEqual([0, 1, 2, 3, 5, 6, 7, 8]);
    // Nobody plays in a won board again, even with empty squares in it.
    expect(isLegal(i, at(4, 5))).toBe(false);
    expect(legalMoves(i).some((c) => Math.floor(c / 9) === 4)).toBe(false);
  });

  it('wins the game with three small boards in a row', () => {
    // X wins boards 0, 1 and 2 (the top row). Build it from a scripted position.
    const g = winTopRow();
    expect(g.result).toEqual({ winner: 'X', line: [0, 1, 2] });
    expect(legalMoves(g)).toEqual([]);
  });

  it('counts a full board with no winner for nobody', () => {
    const g = fullBoardDraw();
    expect(g.boards[4]).toBe('draw');
    expect(g.result).toBe(null);
  });

  it('replays a list of moves, or says no', () => {
    const g = moves(newGame('ultimate'), at(4, 2), at(2, 4));
    expect(replay('ultimate', [at(4, 2), at(2, 4)])).toEqual(g);
    expect(replay('ultimate', [at(4, 2), at(4, 0)])).toBe(null);
    expect(replay('classic', [0, 0])).toBe(null);
    expect(replay('classic', [81])).toBe(null);
  });

  it('maps rows and columns of the 9×9 grid to cells', () => {
    expect(cellAt('ultimate', 0, 0)).toBe(0);
    expect(cellAt('ultimate', 0, 3)).toBe(9);
    expect(cellAt('ultimate', 1, 1)).toBe(4);
    expect(cellAt('ultimate', 8, 8)).toBe(80);
    expect(cellAt('ultimate', 4, 4)).toBe(at(4, 4));
    expect(cellAt('classic', 2, 1)).toBe(7);
    const seen = new Set<number>();
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) seen.add(cellAt('ultimate', r, c));
    expect(seen.size).toBe(81);
  });
});

/**
 * An ultimate position built directly: X's and O's cells, whose turn, and where they're
 * sent. Small boards' results are worked out the way play() does.
 */
function position(xs: number[], os: number[], turn: Mark, active: number | null): Game {
  const g = newGame('ultimate');
  for (const c of xs) g.cells[c] = 'X';
  for (const c of os) g.cells[c] = 'O';
  for (let b = 0; b < 9; b++) {
    const small = g.cells.slice(b * 9, b * 9 + 9);
    const line = LINES.find(([p, q, r]) => small[p] && small[p] === small[q] && small[p] === small[r]);
    if (line) [g.boards[b], g.boardLines[b]] = [small[line[0]]!, line];
    else if (small.every(Boolean)) g.boards[b] = 'draw';
  }
  return { ...g, turn, active };
}

function winTopRow(): Game {
  // X has won boards 0 and 1, and has two in a row in board 2; O has a few squares
  // elsewhere. X is sent to board 2 and finishes it.
  const xs = [at(0, 0), at(0, 1), at(0, 2), at(1, 3), at(1, 4), at(1, 5), at(2, 0), at(2, 4)];
  const os = [at(3, 0), at(3, 1), at(5, 2), at(6, 0), at(7, 2), at(8, 8), at(4, 4)];
  const g = position(xs, os, 'X', 2);
  expect(g.boards.slice(0, 3)).toEqual(['X', 'X', null]);
  return moves(g, at(2, 8));
}

function fullBoardDraw(): Game {
  // Board 4 is X O X / X O O / O X . and X is sent there: X fills the last square with no line.
  const xs = [at(4, 0), at(4, 2), at(4, 3), at(4, 7), at(0, 4)];
  const os = [at(4, 1), at(4, 4), at(4, 5), at(4, 6), at(1, 4)];
  const g = position(xs, os, 'X', 4);
  const after = moves(g, at(4, 8));
  // X played square 8, so O goes to board 8 (open).
  expect(after.active).toBe(8);
  return after;
}
