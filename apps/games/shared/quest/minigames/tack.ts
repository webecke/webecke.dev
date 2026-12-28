/**
 * Tack as a speed duel (docs/quest.md, "Minigames"): classic tic-tac-toe, 3 seconds a move.
 *
 * Tack isn't a table game, so this fits its classic rules (shared/tack/rules.ts) and its
 * computer player (shared/tack/ai.ts) to the table's shape here, in Quest; Tack doesn't know.
 *
 * Tic-tac-toe ties a lot, so a tied board is wiped and played again, the other player
 * starting (X always starts, so the marks swap too). Three ties in a row is a draw.
 * Classic and not ultimate: a classic board is 9 big squares to tap and a few seconds to
 * read, where ultimate's 81 squares are too small to tap on a phone and too much to read in
 * 3 seconds a move, and a game takes 40 moves or more.
 */
import { chooseMove } from '../../tack/ai';
import { isLegal, legalMoves, newGame, play, type Game, type Mark } from '../../tack/rules';
import type { TableRules } from '../../table/rules';
import { speedDuel } from '../kits/duel';

/** Boards at most: a tie starts another, and this many ties is a draw. */
export const TACK_BOARDS = 3;

export interface TackState {
  /** The board in play (the last one, once it's over). */
  game: Game;
  /** The seat playing X on this board, who moved first. */
  x: 0 | 1;
  /** The boards before this one: ties, each. */
  tied: Game[];
  places: number[] | null;
}

export interface TackMove {
  cell: number;
}

/** Nothing is hidden: everyone sees the state. */
export type TackView = TackState;

export const markOf = (s: Pick<TackState, 'x'>, seat: number): Mark => (seat === s.x ? 'X' : 'O');
const seatOf = (s: Pick<TackState, 'x'>, mark: Mark) => (mark === 'X' ? s.x : 1 - s.x);

function toAct(s: TackState): number[] {
  return s.places ? [] : [seatOf(s, s.game.turn)];
}

function move(s: TackState, seat: number, m: TackMove): TackState | { error: string } {
  if (s.places) return { error: 'The game is over.' };
  if (!toAct(s).includes(seat)) return { error: 'It’s not your move.' };
  if (!isLegal(s.game, m.cell)) return { error: 'That square is taken.' };
  const game = play(s.game, m.cell);
  const r = game.result;
  if (!r) return { ...s, game };
  if (r.winner !== 'draw') return { ...s, game, places: seatOf(s, r.winner) === 0 ? [1, 2] : [2, 1] };
  // A tie: the last one ends it as a draw; otherwise a fresh board, the other player first.
  if (s.tied.length + 1 >= TACK_BOARDS) return { ...s, game, places: [1, 1] };
  return { game: newGame('classic'), x: (1 - s.x) as 0 | 1, tied: [...s.tied, game], places: null };
}

/** Tack's classic rules as a table game, for the speed duel kit. */
export const tackRules: TableRules<TackState, TackMove, TackView, null> = {
  id: 'tack',
  minSeats: 2,
  maxSeats: 2,
  defaultOptions: null,
  parseOptions: () => null,
  parseMove(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const { cell } = raw as Record<string, unknown>;
    return Number.isInteger(cell) && (cell as number) >= 0 && (cell as number) < 9 ? { cell: cell as number } : null;
  },
  start: () => ({ game: newGame('classic'), x: 0, tied: [], places: null }),
  move: (s, seat, m) => move(s, seat, m),
  view: (s) => s,
  toAct,
  result: (s) => s.places,
  // Its classic computer player thinks in no time: a whole board is a few thousand positions.
  bot: (s, _seat, level, rand) => ({ cell: chooseMove(s.game, level, { random: rand }) ?? legalMoves(s.game)[0] ?? 0 }),
};

export const tack = speedDuel({
  id: 'tack',
  name: 'Speed Tack',
  how: 'Three in a row wins. A tie wipes the board, up to 3 boards. 3 seconds a move!',
  controls: 'Tap a square',
  tips: [
    'Run out of time and a careless move is played for you.',
    'A tied board starts again, the other one going first. Three ties is a draw.',
    'Take the middle if you can. Corners come next.',
    'Block any two in a row before you make your own.',
  ],
  halves: {
    how: 'You play someone on the other side: three in a row wins, 3 seconds a move. The side that wins the most boards wins.',
    tips: [
      'Run out of time and a careless move is played for you.',
      'A tied board starts again, the other one going first. Three ties is a draw.',
      'With uneven sides, the computer plays for anyone the smaller side is missing.',
      'Level on boards? The side that got there first wins. A drawn board counts for neither.',
    ],
  },
  rules: tackRules,
  options: null,
  // 3 boards of 9 moves at 3 seconds each, and a little over.
  maxMs: 90_000,
});
