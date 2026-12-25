/** Gambit Grove's puzzles, loaded only when a puzzle page needs them. */
import { fromRow, type Puzzle, type PuzzleRow } from '../../../shared/gambit/puzzles';

let cache: Promise<Puzzle[]> | null = null;

export function loadPuzzles(): Promise<Puzzle[]> {
  cache ??= import('../../../shared/gambit/puzzles.json').then((m) => (m.default as unknown as PuzzleRow[]).map(fromRow));
  return cache;
}
