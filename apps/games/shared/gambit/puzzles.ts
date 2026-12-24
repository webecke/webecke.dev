/**
 * Gambit Grove's puzzles: positions where one side has a single clear way to win. Each
 * starts with the other side's slip (shown as it's played), then the solver's moves and
 * the replies, in UCI. Our own engine made every one (tools/make-gambit-puzzles.ts) from
 * games it played against itself. No React.
 */
import { Position } from './engine';

export type { Theme } from './names';
import type { Theme } from './names';

export const THEMES: Record<Theme, { name: string; about: string }> = {
  mate1: { name: 'Mate in 1', about: 'One move ends the game.' },
  mate2: { name: 'Mate in 2', about: 'Force checkmate in two moves.' },
  mate3: { name: 'Mate in 3+', about: 'A longer forced checkmate.' },
  backrank: { name: 'Back rank', about: 'The king is stuck behind its own pawns.' },
  fork: { name: 'Fork', about: 'One piece attacks two at once.' },
  pin: { name: 'Pin', about: 'A piece can’t move without exposing a bigger one.' },
  skewer: { name: 'Skewer', about: 'Attack a big piece and win what’s behind it.' },
  discovered: { name: 'Discovered attack', about: 'Move one piece to unleash another.' },
  hanging: { name: 'Loose pieces', about: 'Something is left unprotected.' },
  promotion: { name: 'Promotion', about: 'Turn a pawn into a queen.' },
  sacrifice: { name: 'Sacrifice', about: 'Give something up to win more.' },
  endgame: { name: 'Endgame', about: 'Few pieces left: precision counts.' },
  advantage: { name: 'Win material', about: 'Find the move that comes out ahead.' },
};

export { THEME_IDS } from './names';

export interface Puzzle {
  id: string;
  /** The position before the other side's slip. */
  fen: string;
  /** The slip, then the solver's move, the reply, the solver's next… (UCI). */
  moves: string[];
  /** About how hard, like a player rating (600–2400). */
  rating: number;
  themes: Theme[];
}

/** The file's compact rows: [id, fen, moves, rating, themes]. */
export type PuzzleRow = [string, string, string, number, string];

export function fromRow(row: PuzzleRow): Puzzle {
  return { id: row[0], fen: row[1], moves: row[2].split(' '), rating: row[3], themes: row[4].split(' ') as Theme[] };
}

/** How hard a puzzle is: longer lines, quiet first moves and sacrifices are harder. */
export function ratePuzzle(p: Puzzle, how: { quiet: boolean; sacrifice: boolean; noise?: number }): number {
  const solverMoves = p.moves.length >> 1;
  let r = 950 + (solverMoves - 1) * 260;
  if (p.themes.includes('mate1')) r -= 250;
  if (how.quiet) r += 220;
  if (how.sacrifice) r += 200;
  if (p.themes.includes('advantage')) r += 60;
  r += how.noise ?? 0;
  return Math.max(600, Math.min(2400, Math.round(r / 10) * 10));
}

/** Days since the first daily puzzle, for a day like 2026-12-24. */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 24)) / 86_400_000);
}

/** Puzzles that suit a daily puzzle: not too easy, not too hard. */
export const isDailyRating = (r: number) => r >= 900 && r <= 1900;

/** The puzzle for a day: everyone gets the same one. It starts over after the last. */
export function dailyFor(day: string, all: readonly Puzzle[]): Puzzle {
  const pool = all.filter((p) => isDailyRating(p.rating));
  const list = pool.length ? pool : all;
  const n = list.length;
  return list[((dayNumber(day) % n) + n) % n]!;
}

/**
 * The next puzzle to try: near the player's rating, not seen lately, in a theme if
 * given.
 */
export function pickPuzzle(all: readonly Puzzle[], rating: number, seen: ReadonlySet<string>, theme: Theme | null, rand: () => number): Puzzle | null {
  const pool = all.filter((p) => !theme || p.themes.includes(theme));
  if (!pool.length) return null;
  const fresh = pool.filter((p) => !seen.has(p.id));
  const from = fresh.length ? fresh : pool;
  for (const width of [150, 300, 600, 3000]) {
    const near = from.filter((p) => Math.abs(p.rating - rating) <= width);
    if (near.length) return near[Math.floor(rand() * near.length)]!;
  }
  return from[0]!;
}

/** Whose move solves the puzzle: the side to move after the slip. */
export function solverSide(p: Puzzle): 'w' | 'b' {
  return p.fen.split(' ')[1] === 'w' ? 'b' : 'w';
}

/**
 * Is `uci` right at step `i` (an index into `moves`, always the solver's)? The line's
 * own move is right, and so is any move that mates at once.
 */
export function isRight(p: Puzzle, i: number, uci: string): boolean {
  if (p.moves[i] === uci) return true;
  const pos = new Position(p.fen);
  for (let k = 0; k < i; k++) pos.play(p.moves[k]!);
  const m = pos.findMove(uci);
  if (!m) return false;
  pos.make(m);
  return pos.status() === 'checkmate';
}

/** Elo-style: the player's new puzzle rating after a try. */
export function newRating(rating: number, puzzle: number, solved: boolean, tries: number): number {
  const expected = 1 / (1 + 10 ** ((puzzle - rating) / 400));
  const k = tries < 20 ? 40 : 20;
  return Math.round(Math.max(400, Math.min(3000, rating + k * ((solved ? 1 : 0) - expected))));
}
