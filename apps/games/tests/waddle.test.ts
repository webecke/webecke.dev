import { describe, expect, it } from 'vitest';
import {
  EMPTY,
  MARK,
  PENGUIN,
  LIVES,
  DOUBLE_TAP_MS,
  checkPlacement,
  clashes,
  emptyBoard,
  hint,
  isSolved,
  makePuzzle,
  seedFrom,
  seededRandom,
  QUESTION,
  TURNS,
  holdSquare,
  ruledOut,
  smallestFloe,
  solve,
  superMarks,
  tapSquare,
  turnPuzzle,
  turnSquare,
  type Puzzle,
  type Square,
} from '../shared/waddle';

const solvedBoard = (p: Puzzle): Square[] => {
  const b = emptyBoard(p.size);
  p.solution.forEach((col, row) => (b[row * p.size + col] = PENGUIN));
  return b;
};

/** Whether every floe is in one piece. */
const floesWhole = (p: Puzzle): boolean => {
  const { size } = p;
  for (let region = 0; region < size; region++) {
    const cells = p.regions.flatMap((r, i) => (r === region ? [i] : []));
    if (!cells.length) return false;
    const seen = new Set([cells[0]!]);
    const queue = [cells[0]!];
    while (queue.length) {
      const c = queue.pop()!;
      const near = [c - size, c + size, c % size > 0 ? c - 1 : -1, c % size < size - 1 ? c + 1 : -1];
      for (const n of near) if (n >= 0 && n < size * size && p.regions[n] === region && !seen.has(n)) seen.add(n), queue.push(n);
    }
    if (seen.size !== cells.length) return false;
  }
  return true;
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

  it('makes boards up to 11×11 the newer way: one answer, every floe in one piece, none under 3 squares when hard', () => {
    for (const size of [8, 9, 10, 11]) {
      for (let i = 0; i < 6; i++) {
        for (const hard of [false, true]) {
          const p = makePuzzle(size, seedFrom(`carve:${size}:${i}`), { carving: true, hard });
          expect(solve(size, p.regions, 5)).toEqual([p.solution]);
          expect(floesWhole(p)).toBe(true);
          if (hard) expect(smallestFloe(p)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('keeps only a board accept says yes to, the same one every time', () => {
    const seen: number[] = [];
    const accept = (p: Puzzle) => {
      seen.push(p.regions[0]!);
      return seen.length >= 3;
    };
    const p = makePuzzle(8, 5, { carving: true, accept });
    expect(seen).toHaveLength(3);
    seen.length = 0;
    expect(makePuzzle(8, 5, { carving: true, accept })).toEqual(p);
  });

  it('refuses sizes it can’t make', () => {
    expect(() => makePuzzle(3, 1)).toThrow();
    expect(() => makePuzzle(12, 1)).toThrow();
    expect(() => makePuzzle(6.5, 1)).toThrow();
  });
});

describe('the rules', () => {
  const p = makePuzzle(6, seedFrom('rules'));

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

describe('tapping a square', () => {
  const soon = DOUBLE_TAP_MS - 100;
  const later = DOUBLE_TAP_MS + 500;

  it('marks an empty square with one tap, and clears a mark or a penguin', () => {
    expect(tapSquare(EMPTY, null, 3, 1000)).toEqual({ square: MARK, tap: { cell: 3, at: 1000 }, double: false });
    expect(tapSquare(MARK, null, 3, 1000).square).toBe(EMPTY);
    expect(tapSquare(PENGUIN, null, 3, 1000).square).toBe(EMPTY);
  });

  it('makes a penguin from a fast double tap on an empty square', () => {
    const first = tapSquare(EMPTY, null, 7, 1000);
    expect(first.square).toBe(MARK);
    const second = tapSquare(first.square, first.tap, 7, 1000 + soon);
    expect(second).toEqual({ square: PENGUIN, tap: null, double: true });
  });

  it('clears the × when the second tap comes later', () => {
    const first = tapSquare(EMPTY, null, 7, 1000);
    const second = tapSquare(first.square, first.tap, 7, 1000 + later);
    expect(second.square).toBe(EMPTY);
    expect(second.double).toBe(false);
    expect(second.tap).toEqual({ cell: 7, at: 1000 + later });
  });

  it('counts the window from the first tap, and stops at DOUBLE_TAP_MS', () => {
    const first = tapSquare(EMPTY, null, 7, 1000);
    expect(tapSquare(MARK, first.tap, 7, 1000 + DOUBLE_TAP_MS - 1).double).toBe(true);
    expect(tapSquare(MARK, first.tap, 7, 1000 + DOUBLE_TAP_MS).double).toBe(false);
  });

  it('makes a penguin from a double tap on an old ×', () => {
    const first = tapSquare(MARK, { cell: 7, at: 0 }, 7, 5000);
    expect(first.square).toBe(EMPTY);
    expect(tapSquare(first.square, first.tap, 7, 5000 + soon).square).toBe(PENGUIN);
  });

  it('starts afresh when the next tap is on a different square', () => {
    const first = tapSquare(EMPTY, null, 7, 1000);
    const other = tapSquare(MARK, first.tap, 8, 1000 + soon);
    expect(other).toEqual({ square: EMPTY, tap: { cell: 8, at: 1000 + soon }, double: false });
    // Back on the first square: the tap on 8 came between, so it's a single tap again.
    expect(tapSquare(MARK, other.tap, 7, 1000 + soon + 50).square).toBe(EMPTY);
  });

  it('takes a penguin off with one tap, and a third quick tap starts afresh', () => {
    const off = tapSquare(PENGUIN, null, 2, 1000);
    expect(off.square).toBe(EMPTY);
    const on = tapSquare(off.square, off.tap, 2, 1000 + soon);
    expect(on.square).toBe(PENGUIN);
    expect(tapSquare(on.square, on.tap, 2, 1000 + soon + 50)).toMatchObject({ square: EMPTY, double: false });
  });

  it('ignores a previous tap from a clock that went backwards', () => {
    expect(tapSquare(MARK, { cell: 7, at: 2000 }, 7, 1000).double).toBe(false);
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

  it('keeps a right penguin when a single tap would clear it', () => {
    const placed = emptyBoard(6);
    placed[answer[0]!] = PENGUIN;
    const tapped = [...placed];
    tapped[answer[0]!] = tapSquare(PENGUIN, null, answer[0]!, 1000).square;
    expect(checkPlacement(p, placed, tapped)).toEqual({ board: placed, wrong: [] });
  });

  it('charges a double tap on a wrong square once, for the penguin, not the × before it', () => {
    const start = emptyBoard(6);
    const first = tapSquare(EMPTY, null, wrongCell, 1000);
    const afterFirst = [...start];
    afterFirst[wrongCell] = first.square;
    const one = checkPlacement(p, start, afterFirst);
    expect(one.wrong).toEqual([]);
    const afterSecond = [...one.board];
    afterSecond[wrongCell] = tapSquare(MARK, first.tap, wrongCell, 1200).square;
    const two = checkPlacement(p, one.board, afterSecond);
    expect(two.wrong).toEqual([wrongCell]);
    expect(two.board[wrongCell]).toBe(MARK);
  });

  it('starts with three lives', () => {
    expect(LIVES).toBe(3);
  });
});

describe('super penguin', () => {
  const p = makePuzzle(6, seedFrom('super'));
  const answer = p.solution.map((col, row) => row * 6 + col);
  const cell = answer[2]!; // row 2: has squares on every side
  const row = 2;
  const col = cell % 6;

  it('rules out the rest of the row, the column, the floe and the squares around', () => {
    const out = new Set(ruledOut(p, cell));
    expect(out.has(cell)).toBe(false);
    for (let i = 0; i < 36; i++) {
      if (i === cell) continue;
      const r = Math.floor(i / 6);
      const c = i % 6;
      const expected = r === row || c === col || p.regions[i] === p.regions[cell] || (Math.abs(r - row) <= 1 && Math.abs(c - col) <= 1);
      expect(out.has(i), `square ${i}`).toBe(expected);
    }
  });

  it('never rules out a square of the answer', () => {
    for (const a of answer) for (const i of ruledOut(p, a)) expect(answer).not.toContain(i);
  });

  it('marks what a new penguin rules out, and leaves penguins and other squares alone', () => {
    const before = emptyBoard(6);
    before[answer[0]!] = PENGUIN;
    const after = [...before];
    after[cell] = PENGUIN;
    const marked = superMarks(p, before, after);
    const out = new Set(ruledOut(p, cell));
    marked.forEach((s, i) => {
      if (i === cell || i === answer[0]) expect(s).toBe(PENGUIN);
      else expect(s).toBe(out.has(i) ? MARK : EMPTY);
    });
  });

  it('does nothing for a penguin that was already there, or for marks', () => {
    const before = emptyBoard(6);
    before[cell] = PENGUIN;
    const after = [...before];
    after[answer[0]!] = MARK;
    expect(superMarks(p, before, after)).toEqual(after);
  });
});

describe('question marks', () => {
  it('go on empty and marked squares when held, and leave penguins alone', () => {
    expect(holdSquare(EMPTY)).toBe(QUESTION);
    expect(holdSquare(MARK)).toBe(QUESTION);
    expect(holdSquare(PENGUIN)).toBe(PENGUIN);
    expect(holdSquare(QUESTION)).toBe(QUESTION);
  });

  it('clear with a tap, and a double tap still makes a penguin', () => {
    const first = tapSquare(QUESTION, null, 3, 1000);
    expect(first.square).toBe(EMPTY);
    expect(tapSquare(EMPTY, first.tap, 3, 1200).square).toBe(PENGUIN);
  });

  it('mean nothing to the rules', () => {
    const p = makePuzzle(5, seedFrom('questions'));
    const board = solvedBoard(p).map((s) => (s === EMPTY ? QUESTION : s));
    expect(isSolved(p, board)).toBe(true);
    expect(clashes(p, board).size).toBe(0);
    const answer = p.solution[0]!;
    const before = emptyBoard(5);
    before[answer] = QUESTION;
    const next = [...before];
    next[answer] = PENGUIN;
    expect(checkPlacement(p, before, next).wrong).toEqual([]);
  });
});

describe('turning the board', () => {
  const p = makePuzzle(6, seedFrom('turns'));

  it('gives eight different layouts of the same puzzle, each with exactly one answer', () => {
    const seen = new Set<string>();
    for (let turn = 0; turn < TURNS; turn++) {
      const t = turnPuzzle(p, turn);
      seen.add(t.regions.join(','));
      expect(solve(t.size, t.regions)).toEqual([t.solution]);
      expect(isSolved(t, solvedBoard(t))).toBe(true);
      // The same floes: each keeps its size.
      const sizes = (q: Puzzle) => [...Array(6).keys()].map((f) => q.regions.filter((r) => r === f).length);
      expect(sizes(t)).toEqual(sizes(p));
    }
    expect(seen.size).toBe(TURNS);
  });

  it('leaves the board as it is for turn 0, and four quarter turns come back round', () => {
    expect(turnPuzzle(p, 0)).toEqual(p);
    let q = p;
    for (let i = 0; i < 4; i++) q = turnPuzzle(q, 1);
    expect(q).toEqual(p);
    expect(turnSquare(6, 1, 0, 0)).toEqual([0, 5]); // a quarter turn clockwise: top left to top right
  });
});

describe('super penguin, playing whole boards', () => {
  // Plays boards the way the page does: a double tap on each penguin, in a shuffled
  // order, checked in lives mode, then super penguin's marks. Every size, every turn.
  const rand = seededRandom(1);
  const sizes = [5, 6, 7, 8, 9];

  it('marks everything each penguin rules out, never an answer, and ends solved', () => {
    let singles = 0;
    for (const size of sizes) {
      for (let seed = 0; seed < 4; seed++) {
        const base = makePuzzle(size, seedFrom(`super:${size}:${seed}`));
        for (let turn = 0; turn < TURNS; turn++) {
          for (const lives of [true, false]) {
            const p = turnPuzzle(base, turn);
            const answer = p.solution.map((col, row) => row * size + col);
            let board = emptyBoard(size);
            for (const cell of [...answer].sort(() => rand() - 0.5)) {
              for (const [tap, now] of [[null, 1000], [{ cell, at: 1000 }, 1200]] as const) {
                const before = board;
                const next = [...before];
                next[cell] = tapSquare(before[cell]!, tap, cell, now).square;
                board = superMarks(p, before, lives ? checkPlacement(p, before, next).board : next);
              }
              expect(board[cell]).toBe(PENGUIN);
              for (const i of ruledOut(p, cell)) expect(board[i]).toBe(MARK);
              if (p.regions.filter((r) => r === p.regions[cell]).length === 1) singles++;
            }
            expect(isSolved(p, board)).toBe(true);
            board.forEach((s, i) => expect(s).toBe(answer.includes(i) ? PENGUIN : MARK));
          }
        }
      }
    }
    // One-square floes came up, and were handled like any other.
    expect(singles).toBeGreaterThan(0);
  });
});
