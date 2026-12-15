// Maki Loop's rules (shared/maki.ts) and its levels (src/games/maki/levels.ts).
import { describe, expect, it } from 'vitest';
import {
  BOX_SIZE,
  KINDS,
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
import { BELT_W, geometry, type Rect } from '../src/games/maki/track';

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
    const k = s.belt.findIndex((p) => p?.id === id);
    expect(seatCell(length, 3, k, s.tick)).toBe(stops[0]! + 1);
    expect(s.boxes[0]!.pieces.map((p) => p.kind)).toEqual([0]);
    step(s, level);
    expect(seatCell(length, 3, k, s.tick)).toBe(stops[0]! + 2);
    expect(where(s, id)).toBe(`seat:${k}`);
  });

  it('waits for an empty seat: a full seat at the box goes by', () => {
    // A 7 rides in seat 0 with nowhere to go; box 0's tap must wait for seat 1.
    const l: Level = { boxes: [[0, 1], [2]], capacity: 2, riding: [7] };
    const { length, stops } = trackFor('oval', 2);
    const s = start(l);
    while (seatCell(length, 2, 0, s.tick) !== stops[0]) step(s, l);
    tap(s, l, 0);
    step(s, l);
    expect(s.boxes[0]!.pieces).toHaveLength(2);
    run(s, l, length);
    expect(s.boxes[0]!.pieces).toHaveLength(1);
    expect(s.belt[1]?.kind).toBe(1);
  });

  it('starts with pieces already riding, spread over the seats, and they land like any other', () => {
    const l: Level = { boxes: [[2, 2, 2], [], [0, 1]], capacity: 4, riding: [2, 5] };
    const s = start(l);
    expect(riding(s)).toBe(2);
    expect(s.belt.map((p) => p?.kind ?? null)).toEqual([2, null, 5, null]);
    expect(pieceCount(s)).toBe(7);
    run(s, l, lap(l));
    // The 2 closed box 0; the 5 took the empty box 1.
    expect(s.boxes[0]!.closed).toBe(true);
    expect(s.boxes[1]!.pieces.map((p) => p.kind)).toEqual([5]);
    expect(riding(s)).toBe(0);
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
    // A piece already riding takes a seat too.
    const r: Level = { ...l, riding: [5] };
    const t = start(r);
    expect(tap(t, r, 0)).toBe(true);
    expect(cantTap(t, r, 1)).toBe('full');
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
      for (const ride of [0, 2]) {
        for (let seed = 1; seed < 40; seed++) {
          const l = deal({ kinds: 6, spare: 1, capacity: 5, spread, riding: ride }, seed);
          expect(l.boxes).toHaveLength(7);
          expect(l.riding ?? []).toHaveLength(ride);
          const all = [...l.boxes.flat(), ...(l.riding ?? [])];
          expect(all).toHaveLength(6 * BOX_SIZE);
          const count = new Map<number, number>();
          for (const k of all) count.set(k, (count.get(k) ?? 0) + 1);
          expect([...count.values()].every((n) => n === BOX_SIZE)).toBe(true);
          for (const k of count.keys()) expect(k >= 0 && k < KINDS).toBe(true);
          for (const b of l.boxes) {
            expect(b.length).toBeLessThanOrEqual(BOX_SIZE);
            expect(b.length === BOX_SIZE && b.every((k) => k === b[0])).toBe(false);
          }
          if (spread === 'full' && ride === 0) expect(l.boxes.filter((b) => b.length === 0)).toHaveLength(1);
          if (spread === 'full') expect(l.boxes.filter((b) => b.length === BOX_SIZE).length).toBeGreaterThanOrEqual(5);
          if (spread === 'spread') expect(l.boxes.every((b) => b.length > 0)).toBe(true);
        }
      }
    }
  });

  it('keeps at least two cells between seats, however short the belt', () => {
    for (const shape of SHAPES) {
      for (let kinds = 3; kinds <= 8; kinds++) {
        const l = deal({ kinds, spare: 1, capacity: 8, spread: 'full', shape }, 7);
        const { length } = trackFor(shape, l.boxes.length);
        expect(l.capacity).toBeLessThanOrEqual(Math.floor(length / 2));
        expect(l.capacity).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('makes the same level from the same name', () => {
    const r = recipeFor(20);
    expect(makeLevel(r, 'level:20')).toEqual(makeLevel(r, 'level:20'));
    expect(makeLevel(r, 'level:20')).not.toEqual(makeLevel(r, 'level:21'));
  });

  it('grows as the levels go on', () => {
    expect(recipeFor(1)).toMatchObject({ kinds: 3, spare: 1, capacity: 8, spread: 'spread', shape: 'oval', riding: 0 });
    // Level 1 has no empty box to start: every box has some, and room for more.
    for (const box of levelFor(levelRound(1)).boxes) expect(box.length > 0 && box.length < BOX_SIZE).toBe(true);
    expect(recipeFor(2)).toMatchObject({ spread: 'full', riding: 2 });
    // Each shape has its own level to start with, then they come any way.
    expect([4, 5, 6].map((n) => recipeFor(n).shape)).toEqual(['sides', 'shelves', 'island']);
    expect(new Set(Array.from({ length: 40 }, (_, i) => recipeFor(i + 7).shape)).size).toBe(SHAPES.length);
    expect(recipeFor(40).kinds).toBe(KINDS);
    expect(recipeFor(40).capacity).toBeLessThanOrEqual(5);
    for (let n = 1; n < 200; n++) {
      const r = recipeFor(n);
      expect(r.spare).toBe(1);
      // Loop Master's belts have 4 to 9 seats.
      expect(r.capacity >= 4 && r.capacity <= 8).toBe(true);
      expect(r.riding ?? 0).toBeLessThan(r.capacity);
    }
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
      expect(pieceCount(again)).toBe(level.boxes.flat().length + (level.riding?.length ?? 0));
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
