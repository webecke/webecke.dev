import { describe, expect, it } from 'vitest';
import {
  EMPTY,
  MARK,
  PENGUIN,
  LIVES,
  checkPlacement,
  clashes,
  emptyBoard,
  hint,
  isSolved,
  makePuzzle,
  nextSquare,
  seedFrom,
  solve,
  type Puzzle,
  type Square,
} from '../shared/floes';

const solvedBoard = (p: Puzzle): Square[] => {
  const b = emptyBoard(p.size);
  p.solution.forEach((col, row) => (b[row * p.size + col] = PENGUIN));
  return b;
};

describe('making puzzles', () => {
  it('gives every board exactly one answer, the one it was made from', () => {
    for (const size of [5, 6, 7, 8, 9]) {
      for (let i = 0; i < 15; i++) {
        const p = makePuzzle(size, seedFrom(`test:${size}:${i}`));
        expect(solve(size, p.regions, 5)).toEqual([p.solution]);
      }
    }
  });

  it('has one floe per row, each in one piece', () => {
    for (const size of [5, 7, 9]) {
      const p = makePuzzle(size, seedFrom(`pieces:${size}`));
      expect(p.regions).toHaveLength(size * size);
      for (let region = 0; region < size; region++) {
        const cells = p.regions.flatMap((r, i) => (r === region ? [i] : []));
        expect(cells.length).toBeGreaterThan(0);
        const seen = new Set([cells[0]!]);
        const queue = [cells[0]!];
        while (queue.length) {
          const c = queue.pop()!;
          const near = [c - size, c + size, c % size > 0 ? c - 1 : -1, c % size < size - 1 ? c + 1 : -1];
          for (const n of near) if (n >= 0 && p.regions[n] === region && !seen.has(n)) seen.add(n), queue.push(n);
        }
        expect(seen.size).toBe(cells.length);
      }
    }
  });

  it('makes the same board from the same seed, and different ones from others', () => {
    expect(makePuzzle(7, 42)).toEqual(makePuzzle(7, 42));
    expect(makePuzzle(7, 42).regions).not.toEqual(makePuzzle(7, 43).regions);
  });

  it('refuses sizes it can’t make', () => {
    expect(() => makePuzzle(3, 1)).toThrow();
    expect(() => makePuzzle(11, 1)).toThrow();
    expect(() => makePuzzle(6.5, 1)).toThrow();
  });
});

describe('the rules', () => {
  const p = makePuzzle(6, seedFrom('rules'));

  it('cycles a square: empty, mark, penguin, empty', () => {
    expect(nextSquare(EMPTY)).toBe(MARK);
    expect(nextSquare(MARK)).toBe(PENGUIN);
    expect(nextSquare(PENGUIN)).toBe(EMPTY);
  });

  it('knows the answer is solved, and a partial board isn’t', () => {
    const b = solvedBoard(p);
    expect(isSolved(p, b)).toBe(true);
    expect(clashes(p, b).size).toBe(0);
    b[p.solution[0]!] = EMPTY;
    expect(isSolved(p, b)).toBe(false);
  });

  it('ignores marks', () => {
    const b = solvedBoard(p).map((s) => (s === EMPTY ? MARK : s));
    expect(isSolved(p, b)).toBe(true);
  });

  it('flags two penguins in a row, a column, or touching at a corner', () => {
    const row = emptyBoard(6);
    row[0] = PENGUIN;
    row[5] = PENGUIN;
    expect([0, 1, 2, 3, 4, 5].every((c) => clashes(p, row).has(c))).toBe(true);

    const col = emptyBoard(6);
    col[1] = PENGUIN;
    col[1 + 6 * 4] = PENGUIN;
    expect(clashes(p, col).has(1 + 6 * 2)).toBe(true);

    const corner = emptyBoard(6);
    corner[0] = PENGUIN;
    corner[7] = PENGUIN;
    expect(clashes(p, corner).has(0)).toBe(true);
    expect(clashes(p, corner).has(7)).toBe(true);

    const apart = emptyBoard(6);
    apart[0] = PENGUIN;
    apart[8] = PENGUIN;
    const sameFloe = p.regions[0] === p.regions[8];
    expect(clashes(p, apart).size > 0).toBe(sameFloe);
  });

  it('flags two penguins on one floe', () => {
    const region = p.regions[0]!;
    const other = p.regions.findIndex((r, i) => r === region && i >= 2 * 6 && i % 6 !== 0);
    if (other < 0) return; // this floe doesn't reach that far
    const b = emptyBoard(6);
    b[0] = PENGUIN;
    b[other] = PENGUIN;
    expect(clashes(p, b).has(0)).toBe(true);
    expect(p.regions.every((r, i) => r !== region || clashes(p, b).has(i))).toBe(true);
  });
});

describe('hints', () => {
  const p = makePuzzle(6, seedFrom('hints'));
  const answer = p.solution.map((col, row) => row * 6 + col);

  it('points at a wrong penguin first', () => {
    const wrong = [...Array(36).keys()].find((i) => !answer.includes(i))!;
    const b = emptyBoard(6);
    b[wrong] = PENGUIN;
    b[answer[0]!] = MARK;
    expect(hint(p, b)).toEqual({ kind: 'wrong-penguin', cell: wrong });
  });

  it('then at a mark where a penguin belongs', () => {
    const b = emptyBoard(6);
    b[answer[3]!] = MARK;
    expect(hint(p, b)).toEqual({ kind: 'wrong-mark', cell: answer[3] });
  });

  it('then at the next missing penguin, and nothing once solved', () => {
    expect(hint(p, emptyBoard(6))).toEqual({ kind: 'penguin-here', cell: answer[0] });
    expect(hint(p, solvedBoard(p))).toBeNull();
  });
});

describe('lives mode', () => {
  const p = makePuzzle(6, seedFrom('lives'));
  const answer = p.solution.map((col, row) => row * 6 + col);
  const wrongCell = [...Array(36).keys()].find((i) => !answer.includes(i))!;

  it('takes a wrong penguin straight off, marks the square, and reports it', () => {
    const before = emptyBoard(6);
    const next = [...before];
    next[wrongCell] = PENGUIN;
    const { board, wrong } = checkPlacement(p, before, next);
    expect(wrong).toEqual([wrongCell]);
    expect(board[wrongCell]).toBe(MARK);
  });

  it('keeps a right penguin, and locks it in', () => {
    const before = emptyBoard(6);
    const placed = [...before];
    placed[answer[0]!] = PENGUIN;
    const once = checkPlacement(p, before, placed);
    expect(once).toEqual({ board: placed, wrong: [] });

    const tappedOff = [...placed];
    tappedOff[answer[0]!] = EMPTY;
    expect(checkPlacement(p, placed, tappedOff).board[answer[0]!]).toBe(PENGUIN);
  });

  it('lets marks come and go freely, and doesn’t count penguins already there', () => {
    const before = emptyBoard(6);
    before[wrongCell] = PENGUIN; // from relaxed play, say
    const next = [...before];
    next[answer[1]!] = MARK;
    expect(checkPlacement(p, before, next)).toEqual({ board: next, wrong: [] });
  });

  it('starts with three lives', () => {
    expect(LIVES).toBe(3);
  });
});
