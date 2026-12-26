/**
 * The puzzle races' phones (src/games/quest/minigames/, kits/saved.ts): Waddles Race's
 * board plays as Waddles does by default (lives, a fresh board after the last, super
 * penguin, Undo and Clear), a go is kept on the phone for a reload, and Maki Race rebuilt
 * from its taps after a reload still gives an answer the race takes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIVES, MARK, PENGUIN, answerCells, emptyBoard, isSolved, seededRandom, type Square } from '../shared/waddle';
import { botPlay, replay, start, step, tap, type Tap } from '../shared/maki';
import { WADDLES_SIZE, waddlesPuzzle } from '../shared/quest/minigames/waddles';
import { makiRaceLevel } from '../shared/quest/minigames/maki';
import { clear, clearable, commit, freshGo, place, readGo, undo, type WaddlesGo } from '../src/games/quest/minigames/waddles-board';
import { loadPuzzle, savePuzzle } from '../src/games/quest/kits/saved';

/** The browser's sessionStorage, in memory. */
class MemoryStorage {
  private items = new Map<string, string>();
  getItem(k: string) {
    return this.items.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.items.set(k, String(v));
  }
  removeItem(k: string) {
    this.items.delete(k);
  }
}

afterEach(() => vi.unstubAllGlobals());

const puzzle = waddlesPuzzle(12345);
const right = [...answerCells(puzzle)];
const wrong = [...Array(WADDLES_SIZE * WADDLES_SIZE).keys()].filter((i) => !right.includes(i));

/** A penguin put down on a square (a double tap), and the tap finished. */
function penguin(go: WaddlesGo, cell: number) {
  const before = go.board;
  const next = [...go.board];
  next[cell] = PENGUIN;
  const r = place(puzzle, go, next);
  return { ...r, go: r.reset ? r.go : commit(r.go, before) };
}

function mark(go: WaddlesGo, cell: number): WaddlesGo {
  const before = go.board;
  const next = [...go.board];
  next[cell] = MARK;
  return commit(place(puzzle, go, next).go, before);
}

describe('Waddles Race on a phone', () => {
  it('takes a life for a wrong penguin, and leaves a × where it slipped off', () => {
    const r = penguin(freshGo(WADDLES_SIZE), wrong[0]!);
    expect(r.wrong).toEqual([wrong[0]]);
    expect(r.reset).toBe(false);
    expect(r.go.lives).toBe(LIVES - 1);
    expect(r.go.board[wrong[0]!]).toBe(MARK);
  });

  it('starts the board over when the last life goes', () => {
    let go = penguin(freshGo(WADDLES_SIZE), right[0]!).go;
    const blanks = wrong.filter((i) => go.board[i] !== MARK);
    go = penguin(go, blanks[0]!).go;
    go = penguin(go, blanks[1]!).go;
    expect(go.lives).toBe(1);
    const last = penguin(go, blanks[2]!);
    expect(last.reset).toBe(true);
    expect(last.go).toEqual(freshGo(WADDLES_SIZE));
  });

  it('crosses off what a penguin rules out (super penguin), and solves with the answer', () => {
    let go = penguin(freshGo(WADDLES_SIZE), right[0]!).go;
    const row = Math.floor(right[0]! / WADDLES_SIZE);
    for (let c = 0; c < WADDLES_SIZE; c++) {
      const cell = row * WADDLES_SIZE + c;
      if (cell !== right[0]) expect(go.board[cell]).toBe(MARK);
    }
    for (const cell of right.slice(1)) go = penguin(go, cell).go;
    expect(go.lives).toBe(LIVES);
    expect(isSolved(puzzle, go.board)).toBe(true);
  });

  it('undoes marks but keeps right penguins, and a double tap is one step', () => {
    const blank = wrong.find((i) => i !== right[0])!;
    let go = mark(freshGo(WADDLES_SIZE), blank);
    expect(go.history).toHaveLength(1);
    // A double tap: the first tap marks, the second puts the penguin down.
    let before = go.board;
    go = mark(go, right[0]!);
    before = go.board;
    const next = [...go.board];
    next[right[0]!] = PENGUIN;
    go = commit(place(puzzle, go, next).go, before, true);
    expect(go.history).toHaveLength(2);
    go = undo(puzzle, go);
    expect(go.board[right[0]!]).toBe(PENGUIN);
    go = undo(puzzle, go);
    // Back before the first mark: only the penguin's own crosses are left.
    expect(go.board[blank]).toBe(isRuledOut(blank) ? MARK : 0);
    expect(go.board[right[0]!]).toBe(PENGUIN);
    expect(go.history).toHaveLength(0);
    expect(undo(puzzle, go)).toBe(go);
  });

  it('clears marks but not right penguins or their crosses', () => {
    let go = penguin(freshGo(WADDLES_SIZE), right[0]!).go;
    const free = wrong.find((i) => go.board[i] !== MARK)!;
    go = mark(go, free);
    expect(clearable(go)).toBe(true);
    const cleared = clear(puzzle, go);
    expect(cleared.board[right[0]!]).toBe(PENGUIN);
    expect(cleared.board[free]).toBe(0);
    expect(cleared.board.filter((s) => s === MARK).length).toBe(go.board.filter((s) => s === MARK).length - 1);
  });

  it('reads back only a whole saved board', () => {
    const board: Square[] = emptyBoard(WADDLES_SIZE);
    board[right[0]!] = PENGUIN;
    expect(readGo({ board, lives: 2 }, WADDLES_SIZE)).toEqual({ board, lives: 2, history: [] });
    for (const raw of [null, 'board', { board, lives: 0 }, { board, lives: 4 }, { board: board.slice(1), lives: 2 }, { board: board.map(() => 7), lives: 2 }])
      expect(readGo(raw, WADDLES_SIZE)).toBeNull();
  });
});

/** Squares a penguin on the answer's first square rules out (its × comes back with it). */
function isRuledOut(cell: number) {
  const [a] = right;
  const r = Math.floor(cell / WADDLES_SIZE);
  const c = cell % WADDLES_SIZE;
  const ar = Math.floor(a! / WADDLES_SIZE);
  const ac = a! % WADDLES_SIZE;
  return r === ar || c === ac || puzzle.regions[cell] === puzzle.regions[a!] || (Math.abs(r - ar) <= 1 && Math.abs(c - ac) <= 1);
}

describe('a puzzle race kept on the phone', () => {
  it('gives back only this race’s go', () => {
    vi.stubGlobal('sessionStorage', new MemoryStorage());
    expect(loadPuzzle('sudoku', 5)).toBeNull();
    savePuzzle('sudoku', 5, [1, 2, 3]);
    expect(loadPuzzle('sudoku', 5)).toEqual([1, 2, 3]);
    expect(loadPuzzle('sudoku', 6)).toBeNull();
    expect(loadPuzzle('wordwood', 5)).toBeNull();
    // The next race's replaces it.
    savePuzzle('wordwood', 9, ['BUG']);
    expect(loadPuzzle('sudoku', 5)).toBeNull();
    expect(loadPuzzle('wordwood', 9)).toEqual(['BUG']);
  });

  it('shrugs off storage that’s off or junk', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(loadPuzzle('maki', 1)).toBeNull();
    expect(() => savePuzzle('maki', 1, [])).not.toThrow();
  });

  it('rebuilds Maki Race from its taps at the saved tick, and carrying on clears it as the race checks', () => {
    for (const seed of [3, 17, 42]) {
      const level = makiRaceLevel(seed);
      const rand = seededRandom(seed);
      let clearing: Tap[] = [];
      for (;;) {
        const b = botPlay(level, rand);
        if (b.state.status === 'won') {
          clearing = b.taps;
          break;
        }
      }
      // Played as the phone plays: tap at a tick, then the belt steps on. Reload halfway.
      const half = clearing[Math.floor(clearing.length / 2)]![0] + 3;
      const before = clearing.filter(([t]) => t <= half);
      const state = replay(level, before, half);
      expect(state.tick).toBe(half);
      const taps = before.slice();
      for (const [t, box] of clearing.slice(before.length)) {
        while (state.tick < t) step(state, level);
        expect(tap(state, level, box)).toBe(true);
        taps.push([state.tick, box]);
      }
      while (state.status === 'playing' && state.tick < 20_000) step(state, level);
      expect(state.status).toBe('won');
      expect(replay(level, taps).status).toBe('won');
      // And the straight-through phone agrees.
      expect(taps).toEqual(clearing);
      expect(start(level).status).toBe('playing');
    }
  });
});
