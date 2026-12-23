// Maki Loop's rules (shared/maki.ts) and its levels (src/games/maki/levels.ts).
import { describe, expect, it } from 'vitest';
import {
  BOX_SIZE,
  KINDS,
  TICK_MS,
  SHAPES,
  trackFor,
  botPlay,
  cantTap,
  clearable,
  deal,
  makeLevel,
  pieceCount,
  replay,
  riding,
  seatCell,
  start,
  step,
  tap,
  type Level,
  type State,
} from '../shared/maki';
import { seededRandom, seedFrom } from '../shared/waddle';
import { dailyRecipe, levelFor, levelRound, recipeFor } from '../src/games/maki/levels';
import { NORMAL_TICK_MS, tickMs } from '../src/games/maki/speed';
import { LEVELS_AHEAD, LEVELS_SHOWN, levelsListed, loadSpeed, saveSpeed } from '../src/games/maki/storage';
import { BELT_W, BIGGEST_BOARD, MOST_BOXES, fitStyle, fittedWidthPx, geometry, spreadFor, tableSize, unitPx, type Rect } from '../src/games/maki/track';

/** Run the belt `n` ticks. */
function run(state: State, level: Level, n: number) {
  for (let i = 0; i < n; i++) step(state, level);
}

/** Where piece `id` is: `box:<i>` or `seat:<k>`. */
function where(state: State, id: number): string {
  const b = state.boxes.findIndex((box) => box.pieces.some((p) => p.id === id));
  if (b >= 0) return `box:${b}`;
  return `seat:${state.belt.findIndex((p) => p?.id === id)}`;
}

/** Long enough for any tap to be lifted and its piece to go all the way round. */
function lap(level: Level): number {
  return trackFor(level.shape ?? 'oval', level.boxes.length).length * 2;
}

/** How far two rectangles are apart (0 or less: they touch or overlap). */
function apart(a: Rect, b: Rect): number {
  const dx = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.max(dx, dy);
}

describe('the belt', () => {
  it('keeps the oval the way it was: the top row left to right, the bottom right to left', () => {
    for (let boxes = 2; boxes <= 12; boxes++) {
      const { length, stops } = trackFor('oval', boxes);
      const top = Math.ceil(boxes / 2);
      expect(length).toBe((top * 2 + 1) * 2 + 4);
      for (let j = 1; j < top; j++) expect(stops[j]!).toBeGreaterThan(stops[j - 1]!);
      for (let j = top + 1; j < boxes; j++) expect(stops[j]!).toBeLessThan(stops[j - 1]!);
    }
  });

  it('gives every box its own cell on a straight, in every shape', () => {
    for (const shape of SHAPES) {
      for (let boxes = 2; boxes <= 12; boxes++) {
        const t = trackFor(shape, boxes);
        expect(t.stops).toHaveLength(boxes);
        expect(t.sides).toHaveLength(boxes);
        expect(new Set(t.stops).size).toBe(boxes);
        // The straights and a one-cell turn after each make up the ring.
        expect(t.legs.reduce((n, l) => n + l.cells + 1, 0)).toBe(t.length);
        for (const s of t.stops) expect(t.legs.some((l) => s >= l.start && s < l.start + l.cells)).toBe(true);
      }
    }
  });

  it('runs a smooth path through every cell, round the turns, for the seats to glide along', () => {
    for (const shape of SHAPES) {
      for (const boxes of [2, 5, 9]) {
        const t = trackFor(shape, boxes);
        const g = geometry(t);
        const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
        for (let c = 0; c < t.length; c++) {
          expect(near(g.along(c), g.cell(c))).toBeLessThan(0.01);
          // A tenth of a cell along is a tenth of a cell's length away, on straights and turns alike.
          for (let f = 0; f < 1; f += 0.1) expect(near(g.along(c + f), g.along(c + f + 0.1))).toBeCloseTo(3.6, 0);
        }
        // It wraps round.
        expect(near(g.along(t.length + 0.5), g.along(0.5))).toBeLessThan(0.01);
        // A piece waits in each box's opening: between the box and the belt.
        for (let i = 0; i < boxes; i++) {
          const m = g.mouth(i);
          const stop = g.cell(t.stops[i]!);
          expect(near(m, stop)).toBeGreaterThan(BELT_W / 2);
          expect(near(m, stop)).toBeLessThan(near(g.slot(i, BOX_SIZE - 1), stop));
        }
      }
    }
  });

  it('lays every shape out without boxes or tap areas overlapping each other or the belt', () => {
    for (const shape of SHAPES) {
      for (let boxes = 2; boxes <= 12; boxes++) {
        const t = trackFor(shape, boxes);
        const g = geometry(t);
        // The loop closes: the last turn ends where the first straight starts.
        const cells = Array.from({ length: t.length }, (_, c) => g.cell(c));
        const step = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
        for (let c = 0; c < t.length; c++) expect(step(cells[c]!, cells[(c + 1) % t.length]!)).toBeLessThan(40);
        for (let i = 0; i < boxes; i++) {
          const b = g.box(i);
          expect(b.x).toBeGreaterThan(0);
          expect(b.y).toBeGreaterThan(0);
          expect(b.x + b.w).toBeLessThan(g.width);
          expect(b.y + b.h).toBeLessThan(g.height);
          for (let j = i + 1; j < boxes; j++) {
            expect(apart(b, g.box(j)), `${shape} ${boxes}: boxes ${i} and ${j}`).toBeGreaterThan(4);
            expect(apart(g.hit(i), g.hit(j)), `${shape} ${boxes}: taps ${i} and ${j}`).toBeGreaterThan(0);
          }
          for (const p of cells) {
            const belt = { x: p.x - BELT_W / 2, y: p.y - BELT_W / 2, w: BELT_W, h: BELT_W };
            expect(apart(b, belt), `${shape} ${boxes}: box ${i} and the belt`).toBeGreaterThan(4);
          }
        }
      }
    }
  });
});

describe('one size on every shape', () => {
  // A sample of the column the board sits in: a phone's width with px-2 either side, and the height left under the play screen's chrome.
  const phone = { width: 390 - 16, height: 844 - 16 * 16 };

  it('sizes the scale to the widest and tallest belt, and draws every level at it', () => {
    let width = 0;
    let height = 0;
    for (const shape of SHAPES) {
      for (let boxes = 2; boxes <= MOST_BOXES; boxes++) {
        const g = geometry(trackFor(shape, boxes));
        width = Math.max(width, g.width);
        height = Math.max(height, g.height);
      }
    }
    expect(BIGGEST_BOARD).toEqual({ width, height });

    const scale = unitPx(phone);
    // The biggest belt fills the tighter side of the room and stays inside the other.
    expect(BIGGEST_BOARD.width * scale).toBeLessThanOrEqual(phone.width + 1e-6);
    expect(BIGGEST_BOARD.height * scale).toBeLessThanOrEqual(phone.height + 1e-6);
    const snug =
      Math.abs(BIGGEST_BOARD.width * scale - phone.width) < 1e-6 || Math.abs(BIGGEST_BOARD.height * scale - phone.height) < 1e-6;
    expect(snug).toBe(true);

    // Level 1's oval, then the first sides, shelves and island, then a full late belt of each.
    const belts = [
      geometry(trackFor('oval', 4)),
      geometry(trackFor('sides', 5)),
      geometry(trackFor('shelves', 5)),
      geometry(trackFor('island', 6)),
      ...SHAPES.map((shape) => geometry(trackFor(shape, MOST_BOXES))),
    ];
    for (const g of belts) {
      const drawn = fittedWidthPx(g, phone);
      const across = Number(((g.width / BIGGEST_BOARD.width) * 100).toFixed(4));
      const down = Number((g.width / BIGGEST_BOARD.height).toFixed(4));
      // Container query units: cqw is 1% of the column's width, cqh 1% of its height.
      // That is the same width fittedWidthPx draws, so every shape shares `scale`.
      expect(fitStyle(g)).toEqual({
        width: `min(${across.toFixed(4)}cqw, ${(down * 100).toFixed(4)}cqh)`,
        aspectRatio: `${g.width} / ${g.height}`,
      });
      const fromUnits = Math.min((across / 100) * phone.width, down * phone.height);
      expect(fromUnits).toBeCloseTo(drawn, 5);
      // Same pixels per board unit, and the board keeps its own shape.
      expect(drawn / g.width).toBeCloseTo(scale, 3);
      expect(drawn).toBeLessThanOrEqual(phone.width + 0.05);
      expect(drawn * (g.height / g.width)).toBeLessThanOrEqual(phone.height + 0.05);
    }
  });

  it('follows the shorter side of the screen when that limits the biggest belt', () => {
    const wide = { width: 800, height: 400 };
    const scale = unitPx(wide);
    expect(BIGGEST_BOARD.width * scale).toBeLessThanOrEqual(wide.width + 1e-6);
    expect(BIGGEST_BOARD.height * scale).toBeLessThanOrEqual(wide.height + 1e-6);
    const oval = geometry(trackFor('oval', 4));
    const sides = geometry(trackFor('sides', MOST_BOXES));
    expect(fittedWidthPx(oval, wide) / oval.width).toBeCloseTo(scale, 3);
    expect(fittedWidthPx(sides, wide) / sides.width).toBeCloseTo(scale, 3);
  });

  it('still fits one extra spare box, which does not grow the long side', () => {
    for (const shape of SHAPES) {
      const g = geometry(trackFor(shape, MOST_BOXES + 1));
      expect(g.width).toBeLessThanOrEqual(BIGGEST_BOARD.width + 1e-6);
      expect(g.height).toBeLessThanOrEqual(BIGGEST_BOARD.height + 1e-6);
    }
  });

  it('covers every belt the recipes deal, spare included', () => {
    for (let n = 1; n <= 200; n++) {
      const r = recipeFor(n);
      expect(r.kinds + r.spare).toBeLessThanOrEqual(MOST_BOXES);
    }
  });

  it('spreads columns and rows out across a bigger table without overlaps or changing box size', () => {
    const tallPhone = { width: 390 - 16, height: 844 - 130 };
    const table = tableSize(tallPhone);
    expect(table.width).toBeGreaterThanOrEqual(BIGGEST_BOARD.width - 1e-6);
    expect(table.height).toBeGreaterThanOrEqual(BIGGEST_BOARD.height - 1e-6);

    for (const shape of SHAPES) {
      for (let boxes = 4; boxes <= MOST_BOXES; boxes++) {
        const t = trackFor(shape, boxes);
        const base = geometry(t);
        const spread = spreadFor(t, table);
        const g = geometry(t, spread);
        expect(g.width).toBeLessThanOrEqual(table.width + 1e-6);
        expect(g.height).toBeLessThanOrEqual(table.height + 1e-6);
        // Fewer columns spread wider on horizontal shapes; sides spreads taller.
        if (boxes <= 6 && shape !== 'sides') expect(g.width).toBeGreaterThan(base.width);
        if (boxes <= 6 && shape === 'sides') expect(g.height).toBeGreaterThan(base.height);
        // Boxes keep the exact same size, and nothing overlaps.
        for (let i = 0; i < boxes; i++) {
          const b = g.box(i);
          const bb = base.box(i);
          expect(b.w).toBeCloseTo(bb.w, 5);
          expect(b.h).toBeCloseTo(bb.h, 5);
          expect(b.x).toBeGreaterThan(0);
          expect(b.y).toBeGreaterThan(0);
          expect(b.x + b.w).toBeLessThan(g.width);
          expect(b.y + b.h).toBeLessThan(g.height);
          for (let j = i + 1; j < boxes; j++) {
            expect(apart(b, g.box(j)), `${shape} ${boxes} spread: boxes ${i} and ${j}`).toBeGreaterThan(4);
            expect(apart(g.hit(i), g.hit(j)), `${shape} ${boxes} spread: taps ${i} and ${j}`).toBeGreaterThan(0);
          }
        }
        // along() still hits every cell center and wraps smoothly.
        for (let c = 0; c < t.length; c++) {
          const a = g.along(c);
          const cell = g.cell(c);
          expect(Math.hypot(a.x - cell.x, a.y - cell.y)).toBeLessThan(0.01);
        }
      }
    }
  });
});

describe('playing', () => {
  // Box 0 and 1 along the top, 2 and 3 along the bottom (the belt meets box 3 before box 2).
  const level: Level = { boxes: [[0, 1], [1, 0], [], [2, 2, 2]], capacity: 3 };

  it('spreads the seats evenly round the belt and moves them a cell a tick', () => {
    const { length } = trackFor('oval', 4);
    const cells = [0, 1, 2].map((k) => seatCell(length, 3, k, 0));
    expect(cells).toEqual([0, Math.floor(length / 3), Math.floor((2 * length) / 3)]);
    expect(seatCell(length, 3, 1, 5)).toBe(cells[1]! + 5);
    expect(seatCell(length, 3, 0, length)).toBe(0);
    expect(start(level).belt).toHaveLength(3);
  });

  it('lifts the last piece into the next empty seat at the box, and the seat carries it', () => {
    const { length, stops } = trackFor('oval', 4);
    const s = start(level);
    expect(tap(s, level, 0)).toBe(true);
    const id = s.boxes[0]!.pieces.at(-1)!.id;
    let waited = 0;
    while (where(s, id) === 'box:0') {
      step(s, level);
      waited++;
    }
    // It waited no longer than the gap between seats.
    expect(waited).toBeLessThanOrEqual(Math.ceil(length / 3));
    // The seat had just reached the box.
    const k = s.belt.findIndex((p) => p?.id === id);
    expect(seatCell(length, 3, k, s.tick)).toBe(stops[0]!);
    expect(s.boxes[0]!.pieces.map((p) => p.kind)).toEqual([0]);
    step(s, level);
    expect(seatCell(length, 3, k, s.tick)).toBe(stops[0]! + 1);
    expect(where(s, id)).toBe(`seat:${k}`);
  });

  it('waits for an empty seat: a full seat at the box goes by', () => {
    // Box 1's 3 has nowhere to go, so it rides round in its seat.
    const l: Level = { boxes: [[0, 1], [2, 3]], capacity: 2 };
    const { length, stops } = trackFor('oval', 2);
    const s = start(l);
    tap(s, l, 1);
    while (riding(s) === 0) step(s, l);
    const full = s.belt.findIndex((p) => p !== null);
    // Tap box 0 just as the full seat is about to reach it.
    while (seatCell(length, 2, full, s.tick + 1) !== stops[0]) step(s, l);
    tap(s, l, 0);
    step(s, l);
    expect(s.boxes[0]!.pieces).toHaveLength(2);
    run(s, l, length);
    // The other seat took it.
    expect(s.boxes[0]!.pieces).toHaveLength(1);
    expect(s.belt[1 - full]?.kind).toBe(1);
  });

  it('drops a piece onto the same kind, and the first empty box takes whatever reaches it', () => {
    const s = start(level);
    tap(s, level, 0); // A 1 rides past box 1 (top 0: no) and box 3 (2s: no) to the empty box 2.
    const id = s.boxes[0]!.pieces.at(-1)!.id;
    run(s, level, lap(level));
    expect(where(s, id)).toBe('box:2');
    // Now a 0 from box 1 lands on box 0's 0 (box 2's top is a 1).
    tap(s, level, 1);
    const zero = s.boxes[1]!.pieces.at(-1)!.id;
    run(s, level, lap(level));
    expect(where(s, zero)).toBe('box:0');
  });

  it('never drops a piece onto a different kind, and back in its own box only after a lap', () => {
    const l: Level = { boxes: [[0], [1]], capacity: 2 };
    const { length } = trackFor('oval', 2);
    const s = start(l);
    tap(s, l, 0);
    const id = s.boxes[0]!.pieces[0]!.id;
    while (where(s, id) === 'box:0') step(s, l);
    run(s, l, length - 2);
    // Box 0 is empty now, but the piece can't go back until it's been all the way round.
    expect(where(s, id).startsWith('seat')).toBe(true);
    run(s, l, 2);
    expect(where(s, id)).toBe('box:0');
  });

  it('closes a box with four of one kind, and a closed box can’t be tapped', () => {
    // The 2 reaches box 1 (three 2s) before the empty box 2.
    const l: Level = { boxes: [[2], [2, 2, 2], [], [0, 1]], capacity: 3 };
    const s = start(l);
    tap(s, l, 0);
    run(s, l, lap(l));
    expect(s.status).toBe('playing');
    expect(s.boxes[1]!.closed).toBe(true);
    expect(cantTap(s, l, 1)).toBe('closed');
    expect(tap(s, l, 1)).toBe(false);
  });

  it('lets whichever box a piece reaches first take it', () => {
    // Here the empty box 1 comes first, so it takes the 2, and box 2 waits.
    const l: Level = { boxes: [[2], [], [2, 2, 2]], capacity: 3 };
    const s = start(l);
    tap(s, l, 0);
    run(s, l, lap(l));
    expect(s.boxes[1]!.pieces.map((p) => p.kind)).toEqual([2]);
    expect(s.boxes[2]!.closed).toBe(false);
  });

  it('wins once every box is closed or empty and the belt is clear', () => {
    const l: Level = { boxes: [[2], [2, 2, 2], []], capacity: 3 };
    const s = start(l);
    tap(s, l, 0);
    run(s, l, lap(l));
    expect(s.status).toBe('won');
  });

  it('won’t lift more than there are empty seats', () => {
    const l: Level = { boxes: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 2, 3]], capacity: 2 };
    const s = start(l);
    expect(tap(s, l, 0)).toBe(true);
    expect(tap(s, l, 1)).toBe(true);
    expect(cantTap(s, l, 2)).toBe('full');
    expect(tap(s, l, 2)).toBe(false);
  });

  it('jams when every seat is full and nothing riding can land', () => {
    // Every box is full of other kinds: what's lifted has nowhere to go.
    const l: Level = { boxes: [[0, 1, 2, 3], [4, 5, 6, 7], [1, 2, 3, 0]], capacity: 2 };
    const s = start(l);
    tap(s, l, 0); // a 3: box 0 then has 0,1,2, top 2: no room for a 3 anywhere.
    tap(s, l, 1); // a 7, the same.
    run(s, l, lap(l));
    expect(riding(s)).toBe(2);
    expect(s.status).toBe('jammed');
  });

  it('keeps going while a piece still has somewhere to go', () => {
    const l: Level = { boxes: [[0, 1], [2, 3]], capacity: 1 };
    const s = start(l);
    tap(s, l, 0); // a 1: box 0's top is a 0, box 1's a 3. The one seat is full and the 1 fits nowhere.
    run(s, l, lap(l));
    expect(s.status).toBe('jammed');
    const m: Level = { boxes: [[0, 1], []], capacity: 1 };
    const t = start(m);
    tap(t, m, 0);
    run(t, m, lap(m));
    expect(t.status).toBe('playing');
    expect(t.boxes[1]!.pieces.map((p) => p.kind)).toEqual([1]);
  });
});

describe('dealing and levels', () => {
  it('deals four of each kind, never more than a box holds, and no box done at the start', () => {
    for (const spread of ['full', 'mixed', 'spread'] as const) {
      for (let seed = 1; seed < 40; seed++) {
        const l = deal({ kinds: 6, spare: 1, capacity: 3, spread }, seed);
        expect(l.boxes).toHaveLength(7);
        expect(l.capacity).toBe(3);
        const all = l.boxes.flat();
        expect(all).toHaveLength(6 * BOX_SIZE);
        const count = new Map<number, number>();
        for (const k of all) count.set(k, (count.get(k) ?? 0) + 1);
        expect([...count.values()].every((n) => n === BOX_SIZE)).toBe(true);
        for (const k of count.keys()) expect(k >= 0 && k < KINDS).toBe(true);
        for (const b of l.boxes) {
          expect(b.length).toBeLessThanOrEqual(BOX_SIZE);
          expect(b.length === BOX_SIZE && b.every((k) => k === b[0])).toBe(false);
        }
        if (spread === 'full') expect(l.boxes.filter((b) => b.length === 0)).toHaveLength(1);
        if (spread === 'spread') expect(l.boxes.every((b) => b.length > 0)).toBe(true);
      }
    }
  });

  it('starts every round with the belt empty', () => {
    for (let n = 1; n <= 30; n++) expect(riding(start(levelFor(levelRound(n))))).toBe(0);
  });

  it('makes the same level from the same name', () => {
    const r = recipeFor(20);
    expect(makeLevel(r, 'level:20')).toEqual(makeLevel(r, 'level:20'));
    expect(makeLevel(r, 'level:20')).not.toEqual(makeLevel(r, 'level:21'));
  });

  it('grows as the levels go on', () => {
    expect(recipeFor(1)).toEqual({ kinds: 3, spare: 1, capacity: 4, spread: 'spread', shape: 'oval' });
    // Level 1 has no empty box to start: every box has some, and room for more.
    for (const box of levelFor(levelRound(1)).boxes) expect(box.length > 0 && box.length < BOX_SIZE).toBe(true);
    expect(recipeFor(2).spread).toBe('full');
    // Each shape has its own level to start with, then they come any way.
    expect([4, 5, 6].map((n) => recipeFor(n).shape)).toEqual(['sides', 'shelves', 'island']);
    expect(new Set(Array.from({ length: 40 }, (_, i) => recipeFor(i + 7).shape)).size).toBe(SHAPES.length);
    expect(recipeFor(40).kinds).toBe(KINDS);
    // Few seats: little room to work with. The island's long loop gets one more.
    const seats = Array.from({ length: 200 }, (_, i) => recipeFor(i + 1));
    for (const r of seats) {
      expect(r.spare).toBe(1);
      const extra = r.shape === 'island' ? 1 : 0;
      expect(r.capacity - extra >= 2 && r.capacity - extra <= 4).toBe(true);
    }
    expect(seats.slice(4).every((r) => r.capacity - (r.shape === 'island' ? 1 : 0) <= 3)).toBe(true);
    expect(seats.some((r) => r.capacity === 2)).toBe(true);
    expect(dailyRecipe('2026-12-15').kinds).toBe(7);
    expect(SHAPES).toContain(dailyRecipe('2026-12-15').shape);
  });

  it('only gives levels the computer can clear', () => {
    for (let n = 1; n <= 60; n++) {
      const round = levelRound(n);
      const level = levelFor(round);
      expect(clearable(level, seedFrom(round.key)), round.key).toBe(true);
    }
  });
});

describe('replaying a round', () => {
  it('ends the same way at the same tick, and loses no pieces on the way', () => {
    for (let n = 1; n <= 30; n += 3) {
      const level = levelFor(levelRound(n));
      const { state, taps } = botPlay(level, seededRandom(n));
      const again = replay(level, taps);
      expect(again.status).toBe(state.status);
      if (state.status !== 'playing') expect(again.tick).toBe(state.tick);
      expect(pieceCount(again)).toBe(level.boxes.flat().length);
    }
  });

  it('picks up where a saved round left off, even saved straight after a tap, and ends as the whole round does', () => {
    // The page saves a round right after each tap, at that tap's tick: resuming there must
    // still count the tap, or the round played on the phone isn't the one its taps say
    // (and the leaderboard, which replays them, would time a different round).
    for (const n of [1, 6, 12]) {
      const level = levelFor(levelRound(n));
      const { state: whole, taps } = botPlay(level, seededRandom(n));
      expect(whole.status).toBe('won');
      for (const [at] of taps) {
        const resumed = replay(level, taps, at);
        // Carry on as the page does: taps at a tick, then the belt moves.
        const rest = taps.filter(([t]) => t > at);
        let i = 0;
        while (resumed.status === 'playing' && resumed.tick <= whole.tick) {
          while (i < rest.length && rest[i]![0] === resumed.tick) tap(resumed, level, rest[i++]![1]);
          step(resumed, level);
        }
        expect({ status: resumed.status, tick: resumed.tick }, `level ${n}, saved at ${at}`).toEqual({ status: whole.status, tick: whole.tick });
      }
    }
  });

  it('stops at a tick for a round still going', () => {
    const level = levelFor(levelRound(10));
    const { taps } = botPlay(level, seededRandom(3));
    const partway = replay(level, taps, 20);
    expect(partway.tick).toBe(20);
    expect(partway.status).toBe('playing');
  });

  it('skips taps that did nothing, the same way each time', () => {
    const level: Level = { boxes: [[0, 1, 2, 3], [4, 5, 6, 7], [1, 2, 3, 0]], capacity: 1 };
    const a = replay(level, [[0, 0], [0, 1], [5, 2]], 30);
    const b = replay(level, [[0, 0], [5, 2]], 30);
    expect(a).toEqual(b);
  });
});

describe('pace and speed', () => {
  it('runs the normal pace slower than the old 150 ms tick, and 2x twice as fast as normal', () => {
    expect(NORMAL_TICK_MS).toBeGreaterThan(TICK_MS);
    expect(tickMs(1)).toBe(NORMAL_TICK_MS);
    expect(tickMs(2)).toBe(NORMAL_TICK_MS / 2);
  });

  it('remembers the speed on the phone, and starts at normal', () => {
    const store = new Map<string, string>();
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as unknown as Storage;
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
    try {
      expect(loadSpeed()).toBe(1);
      saveSpeed(2);
      expect(loadSpeed()).toBe(2);
      saveSpeed(1);
      expect(loadSpeed()).toBe(1);
      store.set('games:maki:v4:speed', '"fast"');
      expect(loadSpeed()).toBe(1);
    } finally {
      Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('shows at least 24 levels in the list', () => {
    expect(LEVELS_SHOWN).toBeGreaterThanOrEqual(24);
  });

  it('always lists locked levels ahead, past 24, however far you get', () => {
    expect(LEVELS_AHEAD).toBeGreaterThan(1);
    expect(levelsListed(1)).toBeGreaterThanOrEqual(24);
    for (const level of [1, 12, 20, 24, 25, 60, 300]) expect(levelsListed(level), String(level)).toBeGreaterThanOrEqual(level + LEVELS_AHEAD);
  });
});
