// Tack's computer player (shared/tack/ai.ts).
import { describe, expect, it } from 'vitest';
import { chooseMove } from '../shared/tack/ai';
import { legalMoves, newGame, play, type Game, type Mark } from '../shared/tack/rules';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const classic = (...cells: number[]) => cells.reduce(play, newGame('classic'));

describe('classic', () => {
  it('takes a win and blocks a loss on medium and hard', () => {
    // X X . / O O . / . . .  with X to move: X wins at 2.
    const g = classic(0, 3, 1, 4);
    for (const level of ['medium', 'hard'] as const) expect(chooseMove(g, level, { random: seeded(1) })).toBe(2);
    // X X . / O . . / . . .  with O to move: O must block at 2.
    const h = classic(0, 3, 1);
    for (const level of ['medium', 'hard'] as const) expect(chooseMove(h, level, { random: seeded(1) })).toBe(2);
  });

  it('never loses on hard, whatever the other player does', () => {
    // Every game against every possible opponent, with the computer as X and as O.
    let games = 0;
    const explore = (g: Game, computer: Mark) => {
      if (g.result) {
        games++;
        expect(g.result.winner === 'draw' || g.result.winner === computer).toBe(true);
        return;
      }
      if (g.turn === computer) explore(play(g, chooseMove(g, 'hard', { random: () => 0 })!), computer);
      else for (const m of legalMoves(g)) explore(play(g, m), computer);
    };
    explore(newGame('classic'), 'X');
    explore(newGame('classic'), 'O');
    expect(games).toBeGreaterThan(100);
  });

  it('can be beaten on medium with a fork', () => {
    // X corner, O takes the middle... medium answers the corner with the middle, then
    // X's opposite corner and a second corner make two threats at once.
    let g = classic(0);
    g = play(g, chooseMove(g, 'medium', { random: () => 0 })!);
    expect(g.cells[4]).toBe('O');
    // Medium is beatable: some line of play wins for X.
    const xCanWin = (game: Game): boolean => {
      if (game.result) return game.result.winner === 'X';
      if (game.turn === 'O') {
        // Medium's corner pick is random: X must win against every pick it could make.
        return [0, 0.3, 0.6, 0.99].every((r) => xCanWin(play(game, chooseMove(game, 'medium', { random: () => r })!)));
      }
      return legalMoves(game).some((m) => xCanWin(play(game, m)));
    };
    expect(xCanWin(newGame('classic'))).toBe(true);
  });

  it('plays only legal moves on easy, and nothing once the game is over', () => {
    const r = seeded(7);
    for (let i = 0; i < 50; i++) {
      let g = newGame('classic');
      while (!g.result) {
        const m = chooseMove(g, 'easy', { random: r })!;
        expect(legalMoves(g)).toContain(m);
        g = play(g, m);
      }
      expect(chooseMove(g, 'easy')).toBe(null);
    }
  });
});

describe('ultimate', () => {
  it('plays a legal move in the board it was sent to', () => {
    let g = newGame('ultimate');
    g = play(g, 4 * 9 + 2); // sends O to board 2
    const m = chooseMove(g, 'medium', { random: seeded(3), iterations: 300 })!;
    expect(Math.floor(m / 9)).toBe(2);
    expect(legalMoves(g)).toContain(m);
  });

  it('gives the same move for the same random numbers', () => {
    const g = play(newGame('ultimate'), 40);
    const a = chooseMove(g, 'hard', { random: seeded(9), iterations: 2000 });
    const b = chooseMove(g, 'hard', { random: seeded(9), iterations: 2000 });
    expect(a).toBe(b);
  });

  it('takes a move that wins the game', () => {
    // X has won boards 0 and 1 and needs one more square in board 2, where it's sent.
    const g = newGame('ultimate');
    const xs = [0, 1, 2, 12, 13, 14, 18, 22];
    const os = [27, 28, 47, 54, 65, 80, 40];
    for (const c of xs) g.cells[c] = 'X';
    for (const c of os) g.cells[c] = 'O';
    const ready: Game = { ...g, boards: ['X', 'X', null, null, null, null, null, null, null], boardLines: [[0, 1, 2], [3, 4, 5], null, null, null, null, null, null, null], active: 2, turn: 'X' };
    expect(chooseMove(ready, 'easy', { random: () => 0.99, iterations: 1 })).toBe(26);
  });

  it('stops thinking when its time is up', () => {
    let t = 0;
    const now = () => (t += 10); // each look at the clock is 10 ms later
    const started = t;
    const m = chooseMove(newGame('ultimate'), 'hard', { random: seeded(2), timeMs: 100, now });
    expect(m).not.toBe(null);
    expect(t - started).toBeLessThan(200);
  });

  it('beats a player who moves at random', () => {
    const r = seeded(11);
    let wins = 0;
    for (let i = 0; i < 6; i++) {
      let g = newGame('ultimate');
      const computer: Mark = i % 2 ? 'O' : 'X';
      while (!g.result) {
        const moves = legalMoves(g);
        g = play(g, g.turn === computer ? chooseMove(g, 'medium', { random: r, iterations: 800 })! : moves[Math.floor(r() * moves.length)]!);
      }
      if (g.result.winner === computer) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  });
});
