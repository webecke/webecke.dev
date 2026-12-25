/**
 * Quest's speed duels beyond Connect 4 (shared/quest/minigames/): Speed Tack's adapter, which
 * fits Tack's classic rules to the table's shape, Speed Filler's small board and Speed Dots'
 * going again. tests/quest-minigames.test.ts plays each to the end; these check the rules.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat, Looking } from '../shared/party/activity';
import { corner, neighbors, scoreOf, type State as FillerState } from '../shared/filler';
import { dots as dotsRules, type State as DotsState } from '../shared/dots';
import type { DuelData, DuelView } from '../shared/quest/kits/duel';
import { dots } from '../shared/quest/minigames/dots';
import { FILLER_SIZE, fillerSmall } from '../shared/quest/minigames/filler';
import { TACK_BOARDS, markOf, tack, tackRules, type TackState } from '../shared/quest/minigames/tack';
import { BOT_LEVELS } from '../shared/table/rules';

let t = Date.parse('2026-12-25T19:00:00Z');
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ctx = (): ActivityCtx => ({ now: new Date(t), rand });
const tctx = () => ({ now: t, rand });
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null, accountId: null }) as ActivitySeat);
const looking = (seat: string | null): Looking => ({ seat, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: seat === null, runner: false, now: t });

/** Plays cells in turn, whoever's to move, and returns the state after. */
function playCells(s: TackState, cells: number[]): TackState {
  for (const cell of cells) {
    const seat = tackRules.toAct(s)[0]!;
    const next = tackRules.move(s, seat, { cell }, tctx());
    if ('error' in next) throw new Error(next.error);
    s = next;
  }
  return s;
}

// X takes the top row: 0, 1, 2 with O on 3 and 4.
const X_WINS = [0, 3, 1, 4, 2];
// A full board with no three in a row: X O X / X O O / O X X.
const TIE = [0, 1, 2, 4, 3, 5, 7, 6, 8];

describe('Speed Tack’s adapter', () => {
  it('starts with seat 0 as X, to move, on an empty classic board', () => {
    const s = tackRules.start(2, null, tctx());
    expect(s.game.variant).toBe('classic');
    expect(s.game.cells.every((c) => c === null)).toBe(true);
    expect(markOf(s, 0)).toBe('X');
    expect(tackRules.toAct(s)).toEqual([0]);
    expect(tackRules.result(s)).toBeNull();
  });

  it('lets only the one to move play, and only on an empty square', () => {
    let s = tackRules.start(2, null, tctx());
    expect(tackRules.move(s, 1, { cell: 4 }, tctx())).toEqual({ error: 'It’s not your move.' });
    s = playCells(s, [4]);
    expect(tackRules.toAct(s)).toEqual([1]);
    expect(tackRules.move(s, 1, { cell: 4 }, tctx())).toEqual({ error: 'That square is taken.' });
    expect(tackRules.move(s, 0, { cell: 0 }, tctx())).toEqual({ error: 'It’s not your move.' });
  });

  it('turns down moves that aren’t a square', () => {
    for (const raw of [null, {}, { cell: -1 }, { cell: 9 }, { cell: 1.5 }, { cell: '3' }]) expect(tackRules.parseMove(raw)).toBeNull();
    expect(tackRules.parseMove({ cell: 8 })).toEqual({ cell: 8 });
  });

  it('three in a row wins, for whichever seat has that mark', () => {
    const s = playCells(tackRules.start(2, null, tctx()), X_WINS);
    expect(tackRules.result(s)).toEqual([1, 2]);
    expect(tackRules.toAct(s)).toEqual([]);
    expect(tackRules.move(s, 1, { cell: 8 }, tctx())).toEqual({ error: 'The game is over.' });
  });

  it('a tie wipes the board and the other seat starts, as X', () => {
    const s = playCells(tackRules.start(2, null, tctx()), TIE);
    expect(tackRules.result(s)).toBeNull();
    expect(s.tied).toHaveLength(1);
    expect(s.tied[0]!.result).toEqual({ winner: 'draw' });
    expect(s.game.cells.every((c) => c === null)).toBe(true);
    expect(markOf(s, 1)).toBe('X');
    expect(tackRules.toAct(s)).toEqual([1]);
    // Now seat 1 is X, so X's three in a row is seat 1's win.
    expect(tackRules.result(playCells(s, X_WINS))).toEqual([2, 1]);
  });

  it(`${TACK_BOARDS} ties in a row is a draw, and the last board stays to be seen`, () => {
    let s = tackRules.start(2, null, tctx());
    for (let i = 0; i < TACK_BOARDS; i++) s = playCells(s, TIE);
    expect(tackRules.result(s)).toEqual([1, 1]);
    expect(s.tied).toHaveLength(TACK_BOARDS - 1);
    expect(s.game.result).toEqual({ winner: 'draw' });
  });

  it('its computer player always plays a legal move, at every level, to the end', () => {
    for (const level of BOT_LEVELS)
      for (let g = 0; g < 20; g++) {
        let s = tackRules.start(2, null, tctx());
        for (let i = 0; i < 40 && !tackRules.result(s); i++) {
          const seat = tackRules.toAct(s)[0]!;
          const next = tackRules.move(s, seat, tackRules.bot(s, seat, level, rand), tctx());
          if ('error' in next) throw new Error(`${level}: ${next.error}`);
          s = next;
        }
        expect(tackRules.result(s), level).not.toBeNull();
      }
  });

  it('takes a win it has on medium, and blocks one', () => {
    // X on 0 and 1, O on 3 and 4: X to move wins at 2.
    const s = playCells(tackRules.start(2, null, tctx()), [0, 3, 1, 4]);
    expect(tackRules.bot(s, 0, 'medium', rand)).toEqual({ cell: 2 });
    // X on 0 and 1, O on 4: O must block at 2.
    const o = playCells(tackRules.start(2, null, tctx()), [0, 4, 1]);
    expect(tackRules.bot(o, 1, 'medium', rand)).toEqual({ cell: 2 });
  });

  it('plays as a duel through the kit: moves, the clock, and the places', () => {
    let d = tack.start(seats('Ann', 'Ben'), ctx()) as DuelData;
    const table = d.tables[0]!;
    const first = table.seats[0]!;
    const second = table.seats[1]!;
    for (const [i, cell] of X_WINS.entries()) {
      const c = tack.apply(d, i % 2 ? second : first, { cell }, ctx());
      if ('error' in c) throw new Error(c.error);
      d = c.data;
    }
    const v = tack.view(d, looking(first)) as DuelView;
    expect(v.tables[0]!.places).toEqual([1, 2]);
    for (let i = 0; i < 10 && !tack.result(d); i++) {
      t = Math.max(t, tack.deadline(d)!);
      d = tack.timeout(d, ctx()) ?? d;
    }
    expect(tack.result(d)).toEqual({ winners: [first], places: [[first], [second]] });
  });
});

describe('Speed Filler', () => {
  it('deals the small board with Filler’s own rules: corners apart, no two touching tiles alike', () => {
    for (let g = 0; g < 20; g++) {
      const s = fillerSmall.start(2, fillerSmall.defaultOptions, tctx()) as FillerState;
      expect([s.cols, s.rows]).toEqual([FILLER_SIZE.cols, FILLER_SIZE.rows]);
      expect(s.cells).toHaveLength(49);
      expect(s.dealt).toEqual(s.cells);
      expect(scoreOf(s)).toEqual([1, 1]);
      expect(s.owner[corner(s, 0)]).toBe(0);
      expect(s.owner[corner(s, 1)]).toBe(1);
      expect(s.cells[corner(s, 0)]).not.toBe(s.cells[corner(s, 1)]);
      neighbors(s).forEach((near, i) => near.forEach((n) => expect(s.cells[n]).not.toBe(s.cells[i])));
      expect(s.deadline).toBeNull();
    }
  });
});

describe('Speed Dots', () => {
  const draw = (s: DotsState, edge: number): DotsState => {
    const r = dotsRules.move(s, s.turn, { edge }, tctx());
    if ('error' in r) throw new Error(r.error);
    return r;
  };

  it('plays a 3×3 board, and closing a box keeps the move', () => {
    const d = dots.start(seats('Ann', 'Ben'), ctx()) as DuelData;
    let s = d.tables[0]!.state as DotsState;
    expect(s.size).toBe(3);
    expect(s.lines).toHaveLength(24);
    // The top left box's sides: top 0, bottom 3, left 12 and right 13.
    for (const edge of [0, 3, 12]) s = draw(s, edge);
    const closer = s.turn;
    s = draw(s, 13);
    expect(s.boxes[0]).toBe(closer);
    expect(dotsRules.toAct(s)).toEqual([closer]);
  });
});
