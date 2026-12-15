// Maki Loop's rules (shared/maki.ts) and its levels (src/games/maki/levels.ts).
import { describe, expect, it } from 'vitest';
import {
  BOX_SIZE,
  KINDS,
  beltFor,
  botPlay,
  cantTap,
  clearable,
  deal,
  makeLevel,
  pieceCount,
  replay,
  riding,
  start,
  step,
  tap,
  type Level,
  type State,
} from '../shared/maki';
import { seededRandom, seedFrom } from '../shared/waddle';
import { dailyRecipe, levelFor, levelRound, recipeFor } from '../src/games/maki/levels';

/** Run the belt `n` ticks. */
function run(state: State, level: Level, n: number) {
  for (let i = 0; i < n; i++) step(state, level);
}

/** Where piece `id` is: `box:<i>` or `belt:<cell>`. */
function where(state: State, id: number): string {
  const b = state.boxes.findIndex((box) => box.pieces.some((p) => p.id === id));
  if (b >= 0) return `box:${b}`;
  return `belt:${state.belt.findIndex((p) => p?.id === id)}`;
}

describe('the belt', () => {
  it('gives every box its own cell, the top row left to right and the bottom right to left', () => {
    for (let boxes = 2; boxes <= 12; boxes++) {
      const { length, stops } = beltFor(boxes);
      expect(stops).toHaveLength(boxes);
      expect(new Set(stops).size).toBe(boxes);
      for (const s of stops) expect(s >= 0 && s < length).toBe(true);
      const top = Math.ceil(boxes / 2);
      for (let j = 1; j < top; j++) expect(stops[j]!).toBeGreaterThan(stops[j - 1]!);
      for (let j = top + 1; j < boxes; j++) expect(stops[j]!).toBeLessThan(stops[j - 1]!);
    }
  });
});

describe('playing', () => {
  // Box 0 and 1 along the top, 2 and 3 along the bottom.
  const level: Level = { boxes: [[0, 1], [1, 0], [], [2, 2, 2]], capacity: 3 };

  it('lifts the last piece in onto the belt, and the belt carries it', () => {
    const s = start(level);
    expect(tap(s, level, 0)).toBe(true);
    const id = s.boxes[0]!.pieces.at(-1)!.id;
    step(s, level);
    const { stops } = beltFor(4);
    expect(where(s, id)).toBe(`belt:${stops[0]! + 1}`);
    expect(s.boxes[0]!.pieces.map((p) => p.kind)).toEqual([0]);
    step(s, level);
    expect(where(s, id)).toBe(`belt:${stops[0]! + 2}`);
  });

  it('drops a piece onto the same kind, and the first empty box takes whatever reaches it', () => {
    const s = start(level);
    tap(s, level, 0); // A 1 rides to box 1 (top 0: no), then box 3 (2s: no) and the empty box 2.
    const id = s.boxes[0]!.pieces.at(-1)!.id;
    run(s, level, beltFor(4).length);
    expect(where(s, id)).toBe('box:2');
    // Now a 0 from box 1 lands on box 0's 0 (box 2's top is a 1).
    tap(s, level, 1);
    const zero = s.boxes[1]!.pieces.at(-1)!.id;
    run(s, level, beltFor(4).length);
    expect(where(s, zero)).toBe('box:0');
  });

  it('never drops a piece onto a different kind', () => {
    const l: Level = { boxes: [[0], [1]], capacity: 2 };
    const s = start(l);
    tap(s, l, 0);
    const id = s.boxes[0]!.pieces[0]!.id;
    run(s, l, 3);
    // Box 0 is empty now but a piece can't go back until it's been all the way round.
    expect(where(s, id).startsWith('belt')).toBe(true);
    run(s, l, beltFor(2).length);
    expect(where(s, id)).toBe('box:0');
  });

  it('closes a box with four of one kind, and a closed box can’t be tapped', () => {
    // The 2 reaches box 1 (three 2s) before the empty box 2.
    const l: Level = { boxes: [[2], [2, 2, 2], [], [0, 1]], capacity: 3 };
    const s = start(l);
    tap(s, l, 0);
    run(s, l, beltFor(4).length);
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
    run(s, l, beltFor(3).length);
    expect(s.boxes[1]!.pieces.map((p) => p.kind)).toEqual([2]);
    expect(s.boxes[2]!.closed).toBe(false);
  });

  it('wins once every box is closed or empty and the belt is clear', () => {
    const l: Level = { boxes: [[2], [2, 2, 2], []], capacity: 3 };
    const s = start(l);
    tap(s, l, 0);
    run(s, l, beltFor(3).length);
    expect(s.status).toBe('won');
  });

  it('won’t lift more than the belt holds', () => {
    const l: Level = { boxes: [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 2, 3]], capacity: 2 };
    const s = start(l);
    expect(tap(s, l, 0)).toBe(true);
    expect(tap(s, l, 1)).toBe(true);
    expect(cantTap(s, l, 2)).toBe('full');
    expect(tap(s, l, 2)).toBe(false);
  });

  it('jams when the belt is full and nothing on it can land', () => {
    // Every box is full of other kinds: what's lifted has nowhere to go.
    const l: Level = { boxes: [[0, 1, 2, 3], [4, 5, 6, 7], [1, 2, 3, 0]], capacity: 2 };
    const s = start(l);
    tap(s, l, 0); // a 3: box 0 then has 0,1,2 on top 2 — no room for a 3 anywhere else.
    run(s, l, 1);
    tap(s, l, 1); // a 7
    run(s, l, 3);
    // Box 0 and box 1 each have room, but their tops (2 and 6) take neither a 3 nor a 7.
    expect(riding(s)).toBe(2);
    expect(s.status).toBe('jammed');
  });

  it('keeps circling while a piece still has somewhere to go', () => {
    const l: Level = { boxes: [[0, 1], [2, 3]], capacity: 1 };
    const s = start(l);
    tap(s, l, 0); // a 1, which can go back to box 0 (top 0? no) — box 0 has room but a 0 on top.
    run(s, l, 2);
    // The belt is full (1) and the 1 fits nowhere: jammed.
    expect(s.status).toBe('jammed');
    const m: Level = { boxes: [[0, 1], []], capacity: 1 };
    const t = start(m);
    tap(t, m, 0);
    run(t, m, 1);
    expect(t.status).toBe('playing');
  });
});

describe('dealing and levels', () => {
  it('deals four of each kind, never more than a box holds, and no box done at the start', () => {
    for (const spread of ['full', 'mixed', 'spread'] as const) {
      for (let seed = 1; seed < 40; seed++) {
        const l = deal({ kinds: 6, spare: 2, capacity: 4, spread }, seed);
        expect(l.boxes).toHaveLength(8);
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
        if (spread === 'full') expect(l.boxes.filter((b) => b.length === 0)).toHaveLength(2);
        if (spread === 'spread') expect(l.boxes.every((b) => b.length > 0 && b.length < BOX_SIZE)).toBe(true);
      }
    }
  });

  it('makes the same level from the same name', () => {
    const r = recipeFor(20);
    expect(makeLevel(r, 'level:20')).toEqual(makeLevel(r, 'level:20'));
    expect(makeLevel(r, 'level:20')).not.toEqual(makeLevel(r, 'level:21'));
  });

  it('grows as the levels go on', () => {
    expect(recipeFor(1)).toMatchObject({ kinds: 3, spare: 2, capacity: 6, spread: 'full' });
    expect(recipeFor(40).kinds).toBe(KINDS);
    expect(recipeFor(40).capacity).toBeLessThanOrEqual(4);
    for (let n = 1; n < 200; n++) {
      const r = recipeFor(n);
      expect(r.spare).toBeGreaterThanOrEqual(1);
      expect(r.capacity).toBeGreaterThanOrEqual(3);
    }
    expect(dailyRecipe('2026-12-15').kinds).toBe(7);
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
