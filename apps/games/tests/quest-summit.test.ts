/**
 * The top of Goat Mountain (shared/quest/rules.ts, `summit` and `slideBack`) on the real map:
 * the slide back to the start is never a landing on Start, and every step of a roll is walked.
 * And the Box on the TV, on every map: always on its space's tile, with the goats there standing
 * on the tile too, drawn over it.
 */
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ActivityCtx, Looking } from '../shared/party/activity';
import type { PowerUpId } from '../shared/quest/items';
import { MAP_IDS, type MapId } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { BOX_PRICE, BOX_SPACE_MARBLES, DEFAULT_SETTINGS, SPACE_MARBLES, apply, start, timeout, view, type QuestData, type QuestEvent, type QuestMessage } from '../shared/quest/rules';
import { boxFoot, slotOffsets } from '../src/games/quest/board/motion';

// Loaded by a path tsc doesn't follow: the tests' tsconfig has no JSX or DOM.
const SCREENS = '../src/games/quest/QuestPages';
const { QuestTv } = (await import(/* @vite-ignore */ SCREENS)) as Record<'QuestTv', ComponentType<Record<string, unknown>>>;

const map = MAPS.mountain;
const SUMMIT = map.boxSpots[0]!;
let t = 0;
let rolls: number[] = [];
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => rolls.shift() ?? 0 });
const face = (n: number) => (n - 1) / 6 + 0.01;
const ok = (c: { data: QuestData } | { error: string }): QuestData => {
  if ('error' in c) throw new Error(c.error);
  return c.data;
};
const send = (d: QuestData, msg: QuestMessage) => ok(apply(d, 'ann', true, msg, ctx(), 1));
const timeUp = (d: QuestData) => {
  t = d.until! + 1;
  return timeout(d, ctx())!;
};
const ann = (d: QuestData) => d.pieces.findIndex((p) => p.players[0] === 'ann');
const me = (d: QuestData) => d.pieces[ann(d)]!;

/** Ann about to roll on `at` with `marbles`; the others at the start. */
function climber(at: number, marbles = 0, items: PowerUpId[] = []): QuestData {
  t = Date.parse('2026-12-26T19:00:00Z');
  rolls = [];
  let d = ok(start(['Ann', 'Ben', 'Cat'].map((name) => ({ key: name.toLowerCase(), name, picture: null })), DEFAULT_SETTINGS, ctx()));
  d = send(d, { t: 'go' });
  const i = ann(d);
  d = { ...d, order: [i, ...d.order.filter((j) => j !== i)], pieces: d.pieces.map((p, j) => (j === i ? { ...p, at, marbles, items } : p)) };
  return timeUp(d);
}
const roll = (d: QuestData, ...dice: number[]) => {
  rolls = dice.map(face);
  return send(d, { t: 'roll' });
};
const moves = (d: QuestData) => d.events.filter((e): e is QuestEvent & { t: 'move' } => e.t === 'move' && e.piece === ann(d));
/** The spaces walked, hop by hop: what the TV's bubble counts down. */
const hops = (d: QuestData) => moves(d).filter((e) => !e.slide).reduce((n, e) => n + e.path.length - 1, 0);
const paid = (d: QuestData) => d.events.flatMap((e) => (e.t === 'space' && e.piece === ann(d) ? [[e.kind, e.marbles]] : []));

/** Each way the Box can go: not offered, bought, skipped, or time's up (which buys it). */
const ANSWERS = ['poor', 'buy', 'skip', 'time'] as const;
type Answer = (typeof ANSWERS)[number];
const purse = (a: Answer) => (a === 'poor' ? 0 : BOX_PRICE);
function answer(d: QuestData, a: Answer): QuestData {
  if (a === 'poor') return d;
  expect(d.phase).toBe('box');
  expect(me(d).at).toBe(SUMMIT);
  return a === 'time' ? timeUp(d) : send(d, { t: 'box', buy: a === 'buy' });
}

describe.each(ANSWERS)('reaching the summit, the Box: %s', (a) => {
  const kept = a === 'skip' ? BOX_PRICE : 0;

  it('landing right on it pays the summit only: the slide to the start isn’t a landing on Start', () => {
    let d = answer(roll(climber(SUMMIT - 1, purse(a)), 1), a);
    expect(me(d)).toMatchObject({ at: map.start, marbles: kept + BOX_SPACE_MARBLES, found: BOX_SPACE_MARBLES });
    expect(paid(d)).toEqual([['summit', BOX_SPACE_MARBLES]]);
    expect(d.events.at(-1)).toMatchObject({ t: 'move', slide: true });
    expect(d.phase).toBe('moved');
    d = timeUp(d);
    expect(d.phase).toBe('roll');
    expect(d.turn!.piece).not.toBe(ann(d));
  });

  it('passing it with 1 to 5 steps left walks every one of them from the start', () => {
    for (let left = 1; left <= 5; left++) {
      let d = answer(roll(climber(SUMMIT - 1, purse(a)), left + 1), a);
      if (left === 5) {
        // The first fork is 4 along: it stops to pick, with the last step still to go.
        expect(d.phase).toBe('fork');
        expect(me(d).at).toBe(4);
        expect(d.turn!.left).toBe(1);
        d = send(d, { t: 'way', i: 1 });
      }
      const end = left === 5 ? 7 : left;
      expect(me(d).at, `${left} left`).toBe(end);
      expect(hops(d), `${left} left`).toBe(left + 1);
      expect(moves(d).map((e) => !!e.slide).slice(0, 3)).toEqual([false, true, false]);
      expect(paid(d).some(([kind]) => kind === 'start')).toBe(false);
      // The space it ends on acts: marbles pay.
      if (map.spaces[end]!.kind === 'marbles') expect(me(d).marbles).toBe(kept + SPACE_MARBLES);
    }
  });

  it('walks them with a Double die, on through the first fork', () => {
    let d = send(climber(SUMMIT - 2, purse(a), ['double']), { t: 'use', item: 'double' });
    d = answer(roll(d, 6, 4), a);
    expect(d.phase).toBe('fork');
    expect(d.turn!.left).toBe(4);
    d = send(d, { t: 'way', i: 0 }); // 5, 6, then the Shop at 11
    expect(d.phase).toBe('shop');
    d = send(d, { t: 'done' });
    expect(me(d).at).toBe(12);
    expect(hops(d)).toBe(10);
  });

  it('then takes an Extra roll from where it ended up', () => {
    for (const [die, end] of [[1, 0], [3, 2]] as const) {
      let d = send(climber(SUMMIT - 1, purse(a), ['extra']), { t: 'use', item: 'extra' });
      d = answer(roll(d, die), a);
      expect(me(d).at).toBe(end);
      d = timeUp(d);
      expect(d.phase).toBe('roll');
      expect(d.turn!.piece).toBe(ann(d));
      expect(me(roll(d, 1)).at).toBe(end + 1);
    }
  });
});

describe.each(MAP_IDS)('the Box on the TV, on the %s map', (id: MapId) => {
  // The TV asks the page whether it's full screen.
  beforeAll(() => void vi.stubGlobal('document', { fullscreenElement: null, documentElement: {} }));
  afterAll(() => void vi.unstubAllGlobals());

  const NAMES = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'];
  /** A game with the Box on `box` and the first `n` people there, the rest at the start. */
  function game(box: number, n: number, phase: 'moved' | 'box' = 'moved'): QuestData {
    t = Date.parse('2026-12-26T19:00:00Z');
    rolls = [];
    let d = ok(start(NAMES.map((name) => ({ key: name.toLowerCase(), name, picture: null })), { ...DEFAULT_SETTINGS, map: id }, ctx()));
    d = send(d, { t: 'go' });
    const at = (key: string) => (NAMES.findIndex((x) => x.toLowerCase() === key) < n ? box : MAPS[id].start);
    d = { ...d, phase, events: [], box: { ...d.box, space: box }, pieces: d.pieces.map((p) => ({ ...p, at: at(p.players[0]!), marbles: BOX_PRICE })) };
    return { ...d, turn: { piece: ann(d), die: 'plain', used: null, rolled: true, left: 0, path: [box], extra: false } };
  }
  /** What the TV draws: the Box's foot and each goat's, in map units, and where each comes in the drawing. */
  function board(d: QuestData) {
    const looking: Looking = { seat: null, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: true, runner: false, now: t };
    const html = renderToStaticMarkup(createElement(QuestTv, { view: view(d, looking), room: { code: 'ABCD', host: 'ann' }, connected: true, corner: null }));
    // Only the Box on the board is 104 units wide (BOARD_BOX).
    const b = /<g transform="translate\(([-\d.]+) ([-\d.]+)\) rotate\(0\) scale\(1\)"><svg [^>]*width="104"/.exec(html);
    if (!b) throw new Error('No Box on the board');
    const goat = (name: string) => {
      const m = new RegExp(`<g transform="translate\\(([-\\d.]+) ([-\\d.]+)\\)">(?:(?!<g transform="translate).)*?${name}: `).exec(html);
      if (!m) throw new Error(`${name} isn’t on the board`);
      // The piece's frame is 92 wide, its foot 92 × 1.46 × 0.945 down (QuestPages' PIECE and PIECE_FOOT).
      return { x: Number(m[1]) + 46, y: Number(m[2]) + 92 * 1.46 * 0.945, order: m.index };
    };
    return { box: { x: Number(b[1]), y: Number(b[2]), order: b.index }, goat };
  }

  describe.each([...MAPS[id].boxSpots])('on space %i', (space) => {
    const tile = MAPS[id].spaces[space]!;

    it('sits on its tile and stays there, whoever comes', () => {
      expect(boxFoot(MAPS[id], space)).toEqual({ x: tile.x, y: tile.y - 4 });
      for (const n of [0, 1, 3, 6]) expect(board(game(space, n)).box).toMatchObject({ x: tile.x, y: tile.y - 4 });
    });

    it('is covered by a goat standing on the middle of the tile, moved or being offered it', () => {
      for (const phase of ['moved', 'box'] as const) {
        const b = board(game(space, 1, phase));
        const p = b.goat('Ann');
        expect(p.x).toBeCloseTo(tile.x, 0);
        expect(p.y).toBeCloseTo(tile.y, 0);
        expect(p.order).toBeGreaterThan(b.box.order);
      }
    });

    it('is under every goat when several share the tile, in the usual spots', () => {
      for (const n of [2, 4, 6]) {
        const b = board(game(space, n));
        const there = NAMES.slice(0, n).map((x) => b.goat(x));
        for (const p of there) expect(p.order).toBeGreaterThan(b.box.order);
        const spots = (ps: { x: number; y: number }[]) => ps.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).sort();
        expect(spots(there)).toEqual(spots(slotOffsets(n, tile.x).map((o) => ({ x: tile.x + o.x, y: tile.y + o.y }))));
      }
    });
  });
});
