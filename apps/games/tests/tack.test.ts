// Tack's rules (shared/tack.ts): moves, wins, draws and the computer player.
import { describe, expect, it } from 'vitest';
import { EMPTY_BOARD, computerMove, nextMark, outcome, play, type Board } from '../shared/tack';

const b = (s: string): Board => [...s].map((c) => (c === '.' ? null : (c as 'X' | 'O')));
const moves = (...cells: number[]) => cells.reduce(play, EMPTY_BOARD);

describe('the rules', () => {
  it('starts with X and alternates', () => {
    expect(nextMark(EMPTY_BOARD)).toBe('X');
    expect(nextMark(moves(4))).toBe('O');
    expect(moves(4, 0)).toEqual(b('O...X....'));
  });

  it('ignores a taken cell, an off-board cell, and moves after the game ends', () => {
    const once = moves(4);
    expect(play(once, 4)).toBe(once);
    expect(play(once, 9)).toBe(once);
    const won = b('XXXOO....');
    expect(play(won, 8)).toBe(won);
  });

  it('finds rows, columns and diagonals, and draws', () => {
    expect(outcome(b('XXXOO....'))).toEqual({ winner: 'X', line: [0, 1, 2] });
    expect(outcome(b('OX.OX.O..'))).toEqual({ winner: 'O', line: [0, 3, 6] });
    expect(outcome(b('X.O.XO..X'))).toEqual({ winner: 'X', line: [0, 4, 8] });
    expect(outcome(b('XOXXOOOXX'))).toEqual({ winner: 'draw' });
    expect(outcome(b('XO.......'))).toBeNull();
  });
});

describe('the computer', () => {
  it('wins when it can, before blocking', () => {
    // O to move; O can win at 5, X threatens 2.
    expect(computerMove(b('XX.OO...X'))).toBe(5);
  });

  it('blocks a win', () => {
    expect(computerMove(b('XX..O....'))).toBe(2);
  });

  it('takes the middle, then a corner', () => {
    expect(computerMove(b('X........'))).toBe(4);
    expect([0, 2, 6, 8]).toContain(computerMove(b('....X....'), () => 0.99));
  });

  it('has nothing to do once the game is over', () => {
    expect(computerMove(b('XXXOO....'))).toBeNull();
  });

  it('rarely loses to random play', () => {
    let losses = 0;
    for (let seed = 1; seed <= 300; seed++) {
      let r = seed;
      const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      let board = EMPTY_BOARD;
      while (!outcome(board)) {
        const free = board.flatMap((c, i) => (c ? [] : [i]));
        const cell = nextMark(board) === 'X' ? free[Math.floor(rand() * free.length)]! : computerMove(board, rand)!;
        board = play(board, cell);
      }
      if (outcome(board)!.winner === 'X') losses++;
    }
    // Beatable on purpose (it doesn't see forks), but random play should rarely win.
    expect(losses).toBeLessThan(30);
  });
});
