/**
 * Waddles Race's board on a phone (waddles.tsx), as Waddles plays by default with super
 * penguin on (shared/waddle.ts, as in src/games/waddle/WaddlePlay.tsx): every penguin is
 * checked as it's placed, a wrong one slips off and costs one of 3 lives, losing all three
 * starts the board over, and each penguin crosses off the squares it rules out. Right
 * penguins stay put through Undo and Clear. No React.
 */
import { EMPTY, LIVES, MARK, PENGUIN, QUESTION, checkPlacement, emptyBoard, superMarks, type Puzzle, type Square } from '../../../../shared/waddle';

export interface WaddlesGo {
  board: Square[];
  lives: number;
  /** Boards to go back to, latest last. */
  history: Square[][];
}

export const freshGo = (size: number): WaddlesGo => ({ board: emptyBoard(size), lives: LIVES, history: [] });

/**
 * The board after a tap or drag changed it to `next`: the penguins checked and super
 * penguin's crosses added. `wrong` are squares where a penguin slipped off; `reset` when
 * that was the last life and the board started over.
 */
export function place(puzzle: Puzzle, go: WaddlesGo, next: Square[]): { go: WaddlesGo; wrong: number[]; reset: boolean } {
  const { board: placed, wrong } = checkPlacement(puzzle, go.board, next);
  const board = superMarks(puzzle, go.board, placed);
  const lives = Math.max(0, go.lives - wrong.length);
  if (wrong.length && lives === 0) return { go: freshGo(puzzle.size), wrong, reset: true };
  return { go: { ...go, board, lives }, wrong, reset: false };
}

/** Penguins on the board are all right ones, so going back keeps them (and their crosses). */
function keepPenguins(puzzle: Puzzle, board: Square[], next: Square[]): Square[] {
  const kept = next.map((s, i) => (board[i] === PENGUIN ? PENGUIN : s));
  return superMarks(puzzle, next, kept);
}

/**
 * A tap or drag finished, from `before`: an undo step if it changed the board. The second
 * tap of a double tap joins the first's step (any tap that lets a second change the board
 * changes it itself), so Undo takes the penguin and the × before it off together.
 */
export function commit(go: WaddlesGo, before: Square[], double = false): WaddlesGo {
  if (double) return go;
  const changed = go.board.some((s, i) => s !== before[i]);
  return changed ? { ...go, history: [...go.history.slice(-199), before] } : go;
}

export function undo(puzzle: Puzzle, go: WaddlesGo): WaddlesGo {
  const last = go.history.at(-1);
  if (!last) return go;
  return { ...go, board: keepPenguins(puzzle, go.board, last), history: go.history.slice(0, -1) };
}

export const clearable = (go: WaddlesGo) => go.board.some((s) => s === MARK || s === QUESTION);

export function clear(puzzle: Puzzle, go: WaddlesGo): WaddlesGo {
  if (!clearable(go)) return go;
  return { ...go, board: keepPenguins(puzzle, go.board, emptyBoard(puzzle.size)), history: [...go.history, go.board] };
}

/** A saved go read back (sessionStorage), if it's a whole one for this board. */
export function readGo(raw: unknown, size: number): WaddlesGo | null {
  const g = raw as Partial<WaddlesGo> | null;
  const isBoard = (b: unknown): b is Square[] => Array.isArray(b) && b.length === size * size && b.every((s) => s === EMPTY || s === MARK || s === PENGUIN || s === QUESTION);
  if (!g || !isBoard(g.board) || !Number.isInteger(g.lives) || g.lives! < 1 || g.lives! > LIVES) return null;
  return { board: g.board, lives: g.lives!, history: [] };
}
