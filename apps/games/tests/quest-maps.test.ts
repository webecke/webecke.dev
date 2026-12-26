/**
 * Every Quest map (shared/quest/maps/), and the rules on the maps where the Box moves:
 * Treasure Isles (a loop) and Star Station (a grid). Goat Mountain's own shape has its own
 * test (quest-map.test.ts), and the rules on a small line map are in quest.test.ts.
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat } from '../shared/party/activity';
import { MAP_H, MAP_IDS, MAP_W, SPACE_KINDS, stepsFrom, type MapId, type QuestMap, type SpaceKind } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { ISLES } from '../shared/quest/maps/isles';
import { MOUNTAIN_SAFE } from '../shared/quest/maps/mountain';
import { STATION } from '../shared/quest/maps/station';
import {
  BOX_FAR,
  BOX_PRICE,
  DEFAULT_SETTINGS,
  DELIVER_MS,
  BOX_SPACE_MARBLES,
  DECIDE_MS,
  SPACE_MARBLES,
  START_MARBLES,
  TEAM_SIZES,
  apply,
  deadline,
  farSpot,
  parseSettings,
  result,
  rollerOf,
  showMs,
  start,
  timeout,
  view,
  type QuestData,
  type QuestEvent,
  type QuestMessage,
  type QuestSettings,
} from '../shared/quest/rules';
import { COLOR_IDS, TOKEN_IDS } from '../shared/quest/tokens';

const ALL = MAP_IDS.map((id) => [id, MAPS[id]] as const);

/** Every space reachable from `from`, following `next`. */
function reach(map: QuestMap, from: number): Set<number> {
  return new Set(
    stepsFrom(map, from)
      .map((n, i) => (n < Infinity ? i : -1))
      .filter((i) => i >= 0),
  );
}

describe.each(ALL)('the %s map', (id, map) => {
  it('numbers its spaces in order, with known kinds, and leads only to real spaces', () => {
    expect(map.id).toBe(id);
    expect(map.spaces[map.start]!.kind).toBe('start');
    map.spaces.forEach((s, i) => {
      expect(s.id).toBe(i);
      expect(SPACE_KINDS).toContain(s.kind);
      for (const n of s.next) {
        expect(map.spaces[n], `${i} leads to ${n}`).toBeDefined();
        expect(n).not.toBe(i);
      }
      expect(new Set(s.next).size).toBe(s.next.length);
      expect(s.next.length, `space ${i}`).toBe(s.kind === 'fork' ? 2 : s.kind === 'summit' ? 0 : 1);
    });
  });

  it('keeps the Box on spaces made for it', () => {
    expect(map.boxSpots.length).toBeGreaterThan(0);
    for (const b of map.boxSpots) expect(map.spaces[b]!.kind).toBe(map.boxMoves ? 'boxspot' : 'summit');
    // Every Box spot is one of the spots, and only those.
    expect(map.spaces.filter((s) => s.kind === 'boxspot' || s.kind === 'summit').map((s) => s.id)).toEqual([...map.boxSpots].sort((a, b) => a - b));
  });

  it('keeps spaces apart, inside the field, clear of the scoreboard and of the die in the top corner', () => {
    for (const a of map.spaces) {
      expect(a.x).toBeGreaterThanOrEqual(60);
      expect(a.y).toBeGreaterThanOrEqual(60);
      expect(a.y).toBeLessThanOrEqual(MAP_H - 60);
      expect(a.x + 60).toBeLessThanOrEqual(MOUNTAIN_SAFE.x);
      expect(a.x < 320 && a.y < 230, `space ${a.id} under the die`).toBe(false);
      for (const b of map.spaces) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(70);
    }
    expect(MAP_W).toBe(1600);
  });

  it('has the spaces a map needs', () => {
    const count = (k: SpaceKind) => map.spaces.filter((s) => s.kind === k).length;
    expect(count('start')).toBe(1);
    expect(count('fork')).toBeGreaterThanOrEqual(2);
    expect(count('shop')).toBeGreaterThanOrEqual(1);
    expect(count('duel')).toBeGreaterThanOrEqual(2);
    expect(count('powerup')).toBeGreaterThanOrEqual(2);
    expect(count('surprise')).toBeGreaterThanOrEqual(2);
    expect(count('thorns')).toBeGreaterThan(0);
    expect(count('marbles')).toBeGreaterThan(count('thorns'));
  });

  it('reaches every space from the start', () => {
    expect(reach(map, map.start).size).toBe(map.spaces.length);
  });
});

describe.each(ALL.filter(([, m]) => m.boxMoves))('the %s map, where the Box moves', (_id, map) => {
  it('has a way on from every space, and reaches every space from every space: no dead ends', () => {
    for (const s of map.spaces) {
      expect(s.next.length, `space ${s.id}`).toBeGreaterThan(0);
      expect(reach(map, s.id).size, `from space ${s.id}`).toBe(map.spaces.length);
    }
  });

  it('has just a few Box spots, spread round the map, each reachable from every space', () => {
    expect(map.boxSpots.length).toBeGreaterThanOrEqual(3);
    expect(map.boxSpots.length).toBeLessThanOrEqual(4);
    for (const s of map.spaces) {
      const steps = stepsFrom(map, s.id);
      for (const b of map.boxSpots) expect(steps[b], `${b} from ${s.id}`).toBeLessThan(Infinity);
    }
    // Spread out: no two closer than BOX_FAR steps, either way.
    for (const a of map.boxSpots) for (const b of map.boxSpots) if (a < b) expect(stepsFrom(map, a, true)[b], `${a} and ${b}`).toBeGreaterThanOrEqual(BOX_FAR);
    // And a couple far enough from the start for the Box to begin on.
    expect(map.boxSpots.filter((b) => stepsFrom(map, map.start, true)[b]! >= BOX_FAR).length).toBeGreaterThanOrEqual(2);
  });

  it('always delivers the Box to another of its spots, wherever the goats stand', () => {
    for (const b of map.boxSpots)
      for (const goat of map.spaces.map((s) => s.id))
        for (const r of [0, 0.3, 0.6, 0.99]) {
          const to = farSpot(map, b, () => r, [goat]);
          expect(map.boxSpots, `from ${b}, a goat on ${goat}`).toContain(to);
          expect(to).not.toBe(b);
          expect(map.spaces[to]!.kind).toBe('boxspot');
        }
  });

  it('has a far spot to deliver the Box to from every spot, and never delivers it where it was', () => {
    for (const b of map.boxSpots) {
      const apart = stepsFrom(map, b, true);
      expect(map.boxSpots.filter((o) => o !== b && apart[o]! >= BOX_FAR).length, `from ${b}`).toBeGreaterThanOrEqual(2);
      for (const r of [0, 0.3, 0.6, 0.99]) {
        const to = farSpot(map, b, () => r);
        expect(map.boxSpots).toContain(to);
        expect(to).not.toBe(b);
        expect(apart[to]).toBeGreaterThanOrEqual(BOX_FAR);
      }
    }
  });
});

describe('Treasure Isles', () => {
  const map = ISLES;
  /** Steps from a fork to where its two ways meet the ring again, the short way first. */
  function ways(fork: number) {
    const [short, long] = map.spaces[fork]!.next as [number, number];
    // Round the loop from the long way, back to this fork.
    const fromLong = new Set<number>();
    for (let at = long; at !== fork && !fromLong.has(at); at = map.spaces[at]!.next[0]!) fromLong.add(at);
    const walk = (first: number, until: (at: number) => boolean) => {
      const kinds: SpaceKind[] = [];
      let at = first;
      while (!until(at)) {
        kinds.push(map.spaces[at]!.kind);
        expect(map.spaces[at]!.next).toHaveLength(1);
        at = map.spaces[at]!.next[0]!;
      }
      return { at, kinds };
    };
    const s = walk(short, (at) => fromLong.has(at));
    const l = walk(long, (at) => at === s.at);
    return { short: s.kinds, long: l.kinds, meet: s.at };
  }

  it('is a loop of about 30 steps round, with two forks: a short cut with more thorns, and a long way with more marbles', () => {
    expect(map.shape).toBe('loop');
    const forks = map.spaces.filter((s) => s.kind === 'fork');
    expect(forks).toHaveLength(2);
    for (const f of forks) {
      const w = ways(f.id);
      expect(w.short.length).toBeLessThan(w.long.length);
      const n = (ks: SpaceKind[], k: SpaceKind) => ks.filter((x) => x === k).length;
      expect(n(w.short, 'thorns')).toBeGreaterThan(n(w.long, 'thorns'));
      expect(n(w.long, 'marbles')).toBeGreaterThan(n(w.short, 'marbles'));
    }
    // Round the long ways, back to the start.
    let at = map.start;
    let steps = 0;
    do {
      const s = map.spaces[at]!;
      at = s.next[s.next.length - 1]!;
      steps++;
    } while (at !== map.start && steps < 100);
    expect(steps).toBe(30);
  });
});

describe('Star Station', () => {
  const map = STATION;

  it('is a grid of straight corridors, with a way to pick at five airlocks', () => {
    expect(map.shape).toBe('grid');
    expect(map.spaces.filter((s) => s.kind === 'fork')).toHaveLength(5);
    for (const s of map.spaces)
      for (const n of s.next) {
        const o = map.spaces[n]!;
        // Across or down, never on a slant.
        expect(o.x === s.x || o.y === s.y, `${s.id} to ${n}`).toBe(true);
      }
    // A fork's two ways go in different directions.
    for (const f of map.spaces.filter((s) => s.kind === 'fork')) {
      const [a, b] = f.next.map((n) => map.spaces[n]!);
      expect(Math.sign(a!.x - f.x) === Math.sign(b!.x - f.x) && Math.sign(a!.y - f.y) === Math.sign(b!.y - f.y)).toBe(false);
    }
  });
});

// ---------- The rules where the Box moves ----------

const T0 = Date.parse('2026-12-25T19:00:00Z');
let t = T0;
/** Random numbers to hand out, in order; 0 after they run out. */
let rolls: number[] = [];
const ctx = (): ActivityCtx => ({ now: new Date(t), rand: () => rolls.shift() ?? 0 });
const face = (n: number) => (n - 1) / 6 + 0.01;
const seats = (...names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null }));

function begin(map: MapId, names = ['Ann', 'Ben']): QuestData {
  t = T0;
  rolls = [];
  const c = start(seats(...names), { ...DEFAULT_SETTINGS, map }, ctx());
  if ('error' in c) throw new Error(c.error);
  const g = apply(c.data, roomHost(names), true, { t: 'go' }, ctx());
  if ('error' in g) throw new Error(g.error);
  return { ...g.data, order: g.data.pieces.map((_, i) => i) };
}
const roomHost = (names: string[]) => names[0]!.toLowerCase();
function send(d: QuestData, seat: string, msg: QuestMessage): QuestData {
  const c = apply(d, seat, false, msg, ctx());
  if ('error' in c) throw new Error(c.error);
  return c.data;
}
function wait(d: QuestData): QuestData {
  t = Math.max(t, deadline(d) ?? t) + 1;
  const next = timeout(d, ctx());
  if (!next) throw new Error(`Nothing happened in ${d.phase}`);
  return next;
}
/** The first turn, with the first goat put on `at` with `marbles`, and the Box on `box`. */
function turnAt(map: MapId, at: number, marbles: number, box: number): QuestData {
  let d = wait(begin(map));
  d = { ...d, box: { ...d.box, space: box }, pieces: d.pieces.map((p, i) => (i === d.turn!.piece ? { ...p, at, marbles } : p)) };
  return { ...d, turn: { ...d.turn!, path: [at] } };
}
const roller = (d: QuestData) => rollerOf(d.pieces[d.turn!.piece]!)!;
const rollA = (d: QuestData, n: number, after: number[] = []) => {
  rolls = [face(n), ...after];
  return send(d, roller(d), { t: 'roll' });
};
const me = (d: QuestData) => d.pieces[d.turn!.piece]!;
/** The roller answers the Box offer, with `after` for the dice (where a bought Box goes). */
const answer = (d: QuestData, buy: boolean, after: number[] = []) => {
  expect(d.phase).toBe('box');
  rolls = after;
  return send(d, roller(d), { t: 'box', buy });
};
const since = (d: QuestData, n: number) => d.events.filter((e) => e.n > n);
const kinds = (es: QuestEvent[]) => es.map((e) => e.t);

describe('the Box on Treasure Isles', () => {
  // 1 marbles · 2 surprise · 3 Palm Beach · 4 marbles · 5 thorns
  it('starts on a beach far from the harbour', () => {
    for (const r of [0, 0.5, 0.99]) {
      t = T0;
      rolls = [0, 0, r];
      const c = start(seats('Ann', 'Ben'), { ...DEFAULT_SETTINGS, map: 'isles' }, ctx());
      if ('error' in c) throw new Error(c.error);
      expect(ISLES.boxSpots).toContain(c.data.box.space);
      expect(stepsFrom(ISLES, ISLES.start, true)[c.data.box.space]).toBeGreaterThanOrEqual(BOX_FAR);
      expect(view(c.data, { seat: null, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: true, runner: false, now: t }).box.space).toBe(c.data.box.space);
    }
  });

  it('is bought by a goat passing it with the marbles: it washes up on another beach and the goat sails on', () => {
    let d = turnAt('isles', 1, BOX_PRICE + 1, 3);
    const n = d.nextEvent - 1;
    d = rollA(d, 3); // 2, 3 (the Box): offered, with 1 step left
    expect(d.phase).toBe('box');
    expect(me(d)).toMatchObject({ at: 3, boxes: 0, marbles: BOX_PRICE + 1 });
    expect(d.turn!.left).toBe(1);
    expect(kinds(since(d, n))).toEqual(['roll', 'move']);
    // Its clock starts once the TV has shown the goat get there, as a fork's and the Shop's do.
    expect(d.until).toBe(d.showUntil + DECIDE_MS);
    d = answer(d, true, [0.99]); // bought; the Box goes to the last far beach; on to 4 (marbles)
    expect(me(d)).toMatchObject({ at: 4, boxes: 1, marbles: 1 + SPACE_MARBLES });
    expect(kinds(since(d, n))).toEqual(['roll', 'move', 'box', 'deliver', 'move', 'space']);
    const deliver = since(d, n).find((e) => e.t === 'deliver') as Extract<QuestEvent, { t: 'deliver' }>;
    expect(deliver.from).toBe(3);
    expect(deliver.to).toBe(d.box.space);
    expect(d.box.space).not.toBe(3);
    expect(ISLES.boxSpots).toContain(d.box.space);
    expect(stepsFrom(ISLES, 3, true)[d.box.space]).toBeGreaterThanOrEqual(BOX_FAR);
    // The moves: up to the Box, then on from it.
    expect(since(d, n).filter((e) => e.t === 'move').map((e) => (e as { path: number[] }).path)).toEqual([[1, 2, 3], [3, 4]]);
    expect(showMs(deliver)).toBe(DELIVER_MS);
  });

  it('washes up within reach, ahead of the other goats who could buy it next', () => {
    for (const r of [0, 0.5, 0.99]) {
      let d = turnAt('isles', 1, BOX_PRICE + 1, 3);
      // Everyone else rich, waiting on the south shore (30).
      d = { ...d, pieces: d.pieces.map((p, i) => (i === d.turn!.piece ? p : { ...p, at: 30, marbles: BOX_PRICE * 2 })) };
      d = answer(rollA(d, 3), true, [r]);
      expect(me(d).boxes).toBe(1);
      const ahead = stepsFrom(ISLES, 30)[d.box.space]!;
      expect(ahead, `from 30 with ${r}`).toBeGreaterThanOrEqual(1);
      expect(ahead).toBeLessThanOrEqual(ISLES.boxAhead!);
      expect(stepsFrom(ISLES, 3, true)[d.box.space]).toBeGreaterThanOrEqual(BOX_FAR);
    }
  });

  it('washes up ahead of the buyer when nobody else could buy it', () => {
    for (const r of [0, 0.5, 0.99]) {
      let d = turnAt('isles', 1, BOX_PRICE + 1, 3);
      d = { ...d, pieces: d.pieces.map((p, i) => (i === d.turn!.piece ? p : { ...p, at: 30, marbles: 0 })) };
      d = answer(rollA(d, 3), true, [r]);
      const ahead = stepsFrom(ISLES, 3)[d.box.space]!;
      expect(ahead).toBeGreaterThanOrEqual(BOX_FAR);
      expect(ahead).toBeLessThanOrEqual(ISLES.boxAhead!);
    }
  });

  it('can always wash up within reach of anyone, wherever it was bought', () => {
    for (const from of ISLES.boxSpots)
      for (const goat of ISLES.spaces.map((s) => s.id)) {
        const to = farSpot(ISLES, from, () => 0.5, [goat]);
        expect(to).not.toBe(from);
        expect(stepsFrom(ISLES, from, true)[to]).toBeGreaterThanOrEqual(BOX_FAR);
      }
  });

  it('pays a goat landing on it first, then offers it; bought, the turn ends there', () => {
    let d = turnAt('isles', 1, BOX_PRICE, 3);
    const n = d.nextEvent - 1;
    d = rollA(d, 2);
    expect(kinds(since(d, n))).toEqual(['roll', 'move', 'space']);
    expect(d.events.at(-1)).toMatchObject({ t: 'space', kind: 'boxspot', marbles: BOX_SPACE_MARBLES });
    expect(me(d)).toMatchObject({ at: 3, marbles: BOX_PRICE + BOX_SPACE_MARBLES });
    expect(d.turn!.left).toBe(0);
    d = answer(d, true);
    expect(me(d)).toMatchObject({ at: 3, boxes: 1, marbles: BOX_SPACE_MARBLES });
    expect(kinds(since(d, n))).toEqual(['roll', 'move', 'space', 'box', 'deliver']);
    expect(d.box.space).not.toBe(3);
    expect(d.phase).toBe('moved');
  });

  it('offers it to a goat landing on it who can only pay with the landing’s marbles', () => {
    let d = turnAt('isles', 1, BOX_PRICE - BOX_SPACE_MARBLES, 3);
    d = rollA(d, 2);
    expect(d.phase).toBe('box');
    d = answer(d, true);
    expect(me(d)).toMatchObject({ boxes: 1, marbles: 0 });
  });

  it('skipped when landing on it: the goat keeps the marbles, the Box stays, the turn ends', () => {
    let d = turnAt('isles', 1, BOX_PRICE, 3);
    d = answer(rollA(d, 2), false);
    expect(me(d)).toMatchObject({ at: 3, boxes: 0, marbles: BOX_PRICE + BOX_SPACE_MARBLES });
    expect(d.box.space).toBe(3);
    expect(d.events.at(-1)).toMatchObject({ t: 'box', bought: false, skipped: true });
    expect(d.phase).toBe('moved');
  });

  it('skipped when passing: the goat walks on with the steps it had left', () => {
    let d = turnAt('isles', 1, BOX_PRICE + 1, 3);
    d = rollA(d, 5); // 2, 3 (the Box), then 3 more: 4, 5, 6
    expect(d.turn!.left).toBe(3);
    d = answer(d, false);
    expect(me(d)).toMatchObject({ at: 6, boxes: 0, marbles: BOX_PRICE + 1 + SPACE_MARBLES });
    expect(d.box.space).toBe(3);
    expect(d.events.filter((e) => e.t === 'move').slice(-2).map((e) => (e as { path: number[] }).path)).toEqual([[1, 2, 3], [3, 4, 5, 6]]);
    expect(showMs(d.events.find((e) => e.t === 'box')!)).toBeLessThan(showMs({ n: 0, piece: 0, t: 'box', bought: false }));
  });

  it('is bought when time runs out on the offer, and the goat walks on', () => {
    let d = turnAt('isles', 1, BOX_PRICE + 1, 3);
    d = rollA(d, 3);
    expect(d.phase).toBe('box');
    d = wait(d);
    expect(me(d)).toMatchObject({ at: 4, boxes: 1 });
    expect(d.box.space).not.toBe(3);
  });

  it('takes the answer only from the goat whose turn it is, and only at the Box', () => {
    let d = turnAt('isles', 1, BOX_PRICE + 1, 3);
    const other = d.pieces.find((_, i) => i !== d.turn!.piece)!.players[0]!;
    expect(apply(d, roller(d), false, { t: 'box', buy: true }, ctx())).toEqual({ error: 'There’s no Box to buy here.' });
    d = rollA(d, 3);
    expect(apply(d, other, false, { t: 'box', buy: true }, ctx())).toEqual({ error: 'It’s not your turn.' });
    expect(d.phase).toBe('box');
  });

  it('isn’t offered to a goat passing without the marbles', () => {
    let d = turnAt('isles', 1, BOX_PRICE - 1, 3);
    d = rollA(d, 5);
    expect(d.phase).not.toBe('box');
    expect(me(d).at).toBe(6);
  });

  it('stays put when a goat passes it without the marbles: the goat just keeps going', () => {
    let d = turnAt('isles', 1, BOX_PRICE - 1, 3);
    const n = d.nextEvent - 1;
    d = rollA(d, 3);
    expect(me(d)).toMatchObject({ at: 4, boxes: 0, marbles: BOX_PRICE - 1 + SPACE_MARBLES });
    expect(d.box.space).toBe(3);
    expect(kinds(since(d, n))).toEqual(['roll', 'move', 'space']);
  });

  it('pays, and says so, when a goat lands on it without the marbles even then', () => {
    let d = turnAt('isles', 1, 5, 3);
    d = rollA(d, 2);
    expect(d.phase).toBe('moved');
    expect(me(d)).toMatchObject({ at: 3, boxes: 0, marbles: 5 + BOX_SPACE_MARBLES });
    expect(d.box.space).toBe(3);
    expect(d.events.at(-1)).toMatchObject({ t: 'box', bought: false });
  });

  it('pays marbles on a beach the Box isn’t on', () => {
    let d = turnAt('isles', 1, 30, 21);
    const n = d.nextEvent - 1;
    const found = me(d).found;
    d = rollA(d, 2);
    expect(me(d)).toMatchObject({ at: 3, boxes: 0, marbles: 30 + BOX_SPACE_MARBLES, found: found + BOX_SPACE_MARBLES });
    expect(kinds(since(d, n))).toEqual(['roll', 'move', 'space']);
    expect(d.events.at(-1)).toMatchObject({ t: 'space', kind: 'boxspot', marbles: BOX_SPACE_MARBLES });
    expect(d.box.space).toBe(21);
  });

  it('pays nothing for passing an empty beach', () => {
    let d = turnAt('isles', 1, 0, 19);
    d = rollA(d, 3); // 2, 3 (an empty beach), 4 (marbles)
    expect(me(d)).toMatchObject({ at: 4, marbles: SPACE_MARBLES });
  });

  it('sails round past the harbour, with nothing to buy there and no Start marbles for passing it', () => {
    let d = turnAt('isles', 32, 0, 19);
    d = rollA(d, 3); // 33, 0 (the harbour), 1
    expect(me(d)).toMatchObject({ at: 1, marbles: SPACE_MARBLES });
  });

  it('pays no Start marbles for landing on the Box’s beach and buying it: the goat stays there', () => {
    let d = turnAt('isles', 1, BOX_PRICE, 3);
    const n = d.nextEvent - 1;
    d = answer(rollA(d, 2), true);
    expect(me(d)).toMatchObject({ at: 3, boxes: 1, marbles: BOX_SPACE_MARBLES });
    expect(since(d, n).some((e) => e.t === 'space' && e.kind === 'start')).toBe(false);
    expect(since(d, n).some((e) => e.t === 'move' && e.slide)).toBe(false);
  });

  it('pays a goat that lands on the harbour, the Start', () => {
    let d = turnAt('isles', 32, 1, 3);
    const found = me(d).found;
    d = rollA(d, 2); // 33, 0
    expect(me(d)).toMatchObject({ at: 0, marbles: 1 + START_MARBLES, found: found + START_MARBLES });
    expect(d.events.at(-1)).toMatchObject({ t: 'space', kind: 'start', marbles: START_MARBLES });
  });

  it('stops at a fork: the short cut through the reef, or the long way, here past the Box', () => {
    // The Box put on the long way (12), to buy it one way and not the other.
    let d = turnAt('isles', 6, BOX_PRICE, 12);
    d = rollA(d, 5); // 7, 8 (the fork), then 3 more
    expect(d.phase).toBe('fork');
    expect(me(d).at).toBe(8);
    expect(d.turn!.left).toBe(3);
    const long = answer(send(d, roller(d), { t: 'way', i: 1 }), true); // 11, 12 (the Box), 13
    expect(me(long)).toMatchObject({ at: 13, boxes: 1 });
    expect(long.box.space).not.toBe(12);
    const short = send(d, roller(d), { t: 'way', i: 0 }); // 9, 10, 15 (the Shop: stops to decide)
    expect(me(short)).toMatchObject({ at: 15, boxes: 0 });
    expect(short.phase).toBe('shop');
  });

  it('buys the Box on the first step of a way picked at a fork', () => {
    // On the fork, with the Box put just down the long way (11).
    let d = turnAt('isles', 8, BOX_PRICE, 11);
    d = rollA(d, 2);
    expect(d.phase).toBe('fork');
    d = send(d, roller(d), { t: 'way', i: 1 }); // 11 (the Box), then 12 (marbles)
    expect(me(d).at).toBe(11);
    d = answer(d, true);
    expect(me(d)).toMatchObject({ at: 12, boxes: 1, marbles: SPACE_MARBLES });
    expect(d.box.space).not.toBe(11);
  });

  it('sends a rockslide back 3 spaces: round the loop, back past the harbour', () => {
    // Lands on 2 (a Surprise) from 33 by way of the harbour; the card is a rockslide.
    let d = turnAt('isles', 33, 0, 19);
    d = { ...d, deck: ['rockslide'] };
    d = rollA(d, 3);
    expect(me(d).at).toBe(33);
    // Back along the way, space by space, in one slide.
    expect(d.events.at(-1)).toMatchObject({ t: 'move', path: [2, 1, 0, 33], slide: true });
  });

  it('sends a rockslide back down the long way to the fork', () => {
    // Up the long way to 13 (a Surprise): 8, 11, 12, 13. Back 3 is the fork, 8.
    let d = turnAt('isles', 7, 0, 3);
    d = { ...d, deck: ['rockslide'] };
    d = rollA(d, 4);
    d = send(d, roller(d), { t: 'way', i: 1 });
    expect(me(d).at).toBe(8);
  });
});

describe('a rockslide where two ways meet', () => {
  // Station: 22 and 28 both lead to 23; 25 is a Surprise. From 25, back 3 is 24, 23, then
  // either way, at random, whichever way the goat came.
  it.each([
    [0, 22],
    [0.99, 28],
  ])('goes down either way at random (%s → %s)', (r, to) => {
    for (const from of [22, 28]) {
      let d = turnAt('station', from, 0, 10);
      d = { ...d, deck: ['rockslide'] };
      d = rollA(d, 3, [r]);
      expect(me(d).at).toBe(to);
    }
  });
});

describe('the Box on Star Station', () => {
  it('is beamed into another room once bought, and the buyer walks on', () => {
    // 1 marbles · 2 the observatory (a room) · 3 powerup · 4 duel · 5 marbles
    let d = turnAt('station', 1, BOX_PRICE + 4, 2);
    d = rollA(d, 4);
    expect(me(d).at).toBe(2);
    d = answer(d, true, [0]);
    expect(me(d)).toMatchObject({ at: 5, boxes: 1, marbles: 4 + SPACE_MARBLES });
    expect(d.box.space).not.toBe(2);
    expect(STATION.boxSpots).toContain(d.box.space);
    expect(d.events.find((e) => e.t === 'deliver')).toMatchObject({ from: 2, to: d.box.space });
  });

  it('pays marbles in a room the Box isn’t in', () => {
    // 1 marbles · 2 the observatory (a room), the Box in the lab (23)
    let d = turnAt('station', 1, 0, 23);
    d = rollA(d, 1);
    expect(me(d)).toMatchObject({ at: 2, marbles: BOX_SPACE_MARBLES });
    expect(d.events.at(-1)).toMatchObject({ t: 'space', kind: 'boxspot', marbles: BOX_SPACE_MARBLES });
  });

  it('pays a goat that lands in the docking bay, the Start, and not one passing it', () => {
    // 25 marbles · 0 the docking bay · 1 marbles
    let d = turnAt('station', 25, 0, 23);
    d = rollA(d, 1);
    expect(me(d)).toMatchObject({ at: 0, marbles: START_MARBLES });
    let e = turnAt('station', 25, 0, 23);
    e = rollA(e, 2);
    expect(me(e)).toMatchObject({ at: 1, marbles: SPACE_MARBLES });
  });

  it('is passed by a goat without the marbles, which walks on', () => {
    let d = turnAt('station', 1, 3, 2);
    d = rollA(d, 4);
    expect(me(d)).toMatchObject({ at: 5, boxes: 0 });
    expect(d.box.space).toBe(2);
  });

  it('asks which way at an airlock, and takes either', () => {
    // 6 surprise · 7 the fork: east to 8, or down the middle to 26 (the Shop)
    let d = turnAt('station', 6, 0, 23);
    d = rollA(d, 3);
    expect(d.phase).toBe('fork');
    expect(me(d).at).toBe(7);
    const east = send(d, roller(d), { t: 'way', i: 0 });
    expect(me(east).at).toBe(9);
    const down = send(d, roller(d), { t: 'way', i: 1 });
    expect(me(down).at).toBe(26);
    expect(down.phase).toBe('shop');
    // Nobody picks: straight on.
    expect(me(wait(d)).at).toBe(9);
  });

  it('can be bought twice in one turn when it beams just ahead and there are marbles for both', () => {
    // Bought in the lab (23), beamed to the observatory (2): 24, 25, 0, 1, 2 is 5 more steps.
    let d = turnAt('station', 22, BOX_PRICE * 2, 23);
    d = { ...d, pieces: d.pieces.map((p, i) => (i === d.turn!.piece ? { ...p, items: ['gamble'] } : p)) };
    d = send(d, roller(d), { t: 'use', item: 'gamble' });
    const far = STATION.boxSpots.filter((b) => b !== 23 && stepsFrom(STATION, 23, true)[b]! >= BOX_FAR);
    rolls = [0.9];
    d = send(d, roller(d), { t: 'roll' }); // a 10: 23 (the lab, the Box) with 9 to go
    d = answer(d, true, [far.indexOf(2) / far.length + 0.01]);
    expect(me(d).at).toBe(2);
    d = answer(d, true, [0]);
    expect(me(d).boxes).toBe(2);
    expect(d.events.filter((e) => e.t === 'deliver')).toHaveLength(2);
  });
});

describe('settings', () => {
  it('takes every map, and keeps Goat Mountain the default', () => {
    expect(DEFAULT_SETTINGS.map).toBe('mountain');
    for (const map of MAP_IDS) expect(parseSettings({ ...DEFAULT_SETTINGS, map })).toEqual({ ...DEFAULT_SETTINGS, map });
    expect(parseSettings({ ...DEFAULT_SETTINGS, map: 'moon' })).toBeNull();
  });
});

// ---------- Whole games ----------

/** A little seeded generator, so every run is the same. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

describe.each(ALL)('a whole game on %s', (id, map) => {
  it.each([
    ['solo', 5, 'solo'],
    ['pairs', 8, 'pairs'],
    ['threes', 7, 'threes'],
  ] as const)('plays to the end, %s, with everyone rich enough to buy Boxes', (_name, people, teams) => {
    const rand = seeded(id.length * 101 + people);
    let now = T0;
    const c2 = (): ActivityCtx => ({ now: new Date(now), rand });
    const names = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal'].slice(0, people);
    const settings: QuestSettings = { ...DEFAULT_SETTINGS, map: id, rounds: 10, teams };
    const c = start(seats(...names), settings, c2());
    if ('error' in c) throw new Error(c.error);
    let d: QuestData = c.data;
    let rich = false;
    const keys = names.map((n) => n.toLowerCase());
    const spots = new Set<number>([d.box.space]);
    let delivered = 0;
    let forks = 0;
    for (let i = 0; i < 50_000 && d.phase !== 'over'; i++) {
      const before = d;
      const t = d.turn;
      const p = t ? d.pieces[t.piece]! : null;
      const who = p ? rollerOf(p) : null;
      let msg: [string, QuestMessage] | null = null;
      if (d.phase === 'pick') {
        // Some make teams, some join, makers pick (sometimes one that's taken); the rest wait for the deadline.
        const k = keys[Math.floor(rand() * keys.length)]!;
        const r = rand();
        const team = Math.floor(rand() * Math.max(1, d.pieces.length));
        if (r < 0.15) msg = [k, { t: 'make' }];
        else if (r < 0.35) msg = [k, { t: 'join', team }];
        else if (r < 0.4) msg = [k, { t: 'leave' }];
        else if (r < 0.6) msg = [k, { t: 'token', token: TOKEN_IDS[Math.floor(rand() * TOKEN_IDS.length)]! }];
        else if (r < 0.8) msg = [k, { t: 'color', color: COLOR_IDS[Math.floor(rand() * COLOR_IDS.length)]! }];
      } else if (d.phase === 'intro') {
        const k = d.mg!.players.find((x) => !d.ready.includes(x));
        if (k) msg = [k, { t: 'ready' }];
      } else if (who && p && t) {
        if (d.phase === 'roll') msg = !t.used && p.items.length && p.items[0] !== 'shield' && rand() < 0.4 ? [who, { t: 'use', item: p.items[0]! }] : [who, { t: 'roll' }];
        else if (d.phase === 'fork') {
          forks++;
          msg = [who, { t: 'way', i: rand() < 0.5 ? 0 : 1 }];
        } else if (d.phase === 'shop') msg = p.items.length < 3 && rand() < 0.3 ? [who, { t: 'buy', item: 'double' }] : [who, { t: 'done' }];
        else if (d.phase === 'duel') {
          const rival = d.pieces.findIndex((q, j) => j !== t.piece && q.players.length);
          msg = rival >= 0 && rand() < 0.5 ? [who, { t: 'duel', piece: rival, stakes: 'marbles' }] : [who, { t: 'pass' }];
        }
      }
      if (msg) {
        const r = apply(d, msg[0], false, msg[1], c2());
        if (!('error' in r)) d = r.data;
      }
      if (d.phase === 'pick') {
        // Never two teams on one piece or color, and never over the size.
        const tokens = d.pieces.map((q) => q.token).filter(Boolean);
        const colors = d.pieces.map((q) => q.color).filter(Boolean);
        expect(new Set(tokens).size).toBe(tokens.length);
        expect(new Set(colors).size).toBe(colors.length);
        for (const q of d.pieces) expect(q.players.length).toBeLessThanOrEqual(TEAM_SIZES[teams]);
      } else if (!rich) {
        // Out of the pick step: everyone rich enough to buy Boxes, and every team has its picks.
        rich = true;
        expect(d.pieces.length).toBeGreaterThanOrEqual(2);
        expect(d.pieces.every((q) => q.token && q.color)).toBe(true);
        expect(new Set(d.pieces.map((q) => q.token)).size).toBe(d.pieces.length);
        expect(new Set(d.pieces.map((q) => q.color)).size).toBe(d.pieces.length);
        d = { ...d, pieces: d.pieces.map((q) => ({ ...q, marbles: 150 })) };
      }
      if (d === before && d.phase === 'pick') {
        // A moment goes by in the pick step; it never ends by itself, so after a while the host starts.
        now += 2_000;
        expect(timeout(d, c2())).toBeNull();
        if (now - T0 > 90_000) {
          const r = apply(d, 'ann', true, { t: 'go' }, c2());
          if (!('error' in r)) d = r.data;
        }
      } else if (d === before) {
        const due = deadline(d);
        expect(due, `stuck in ${d.phase}`).not.toBeNull();
        now = Math.max(now, due!) + 1;
        d = timeout(d, c2()) ?? d;
      }
      // Always somewhere real, and the Box always on one of its spots.
      expect(map.boxSpots).toContain(d.box.space);
      for (const q of d.pieces) expect(map.spaces[q.at], `a goat on ${q.at}`).toBeDefined();
      spots.add(d.box.space);
      delivered += since(d, before.nextEvent - 1).filter((e) => e.t === 'deliver').length;
      expect(() => JSON.stringify(view(d, { seat: null, host: { key: 'ann', name: 'Ann' }, online: new Set(), tv: true, runner: false, now }))).not.toThrow();
    }
    expect(d.phase).toBe('over');
    expect(d.round).toBe(10);
    const r = result(d)!;
    expect(r.winners.length).toBeGreaterThan(0);
    expect(r.places!.flat().sort()).toEqual(names.map((n) => n.toLowerCase()).sort());
    expect(d.pieces.reduce((n, q) => n + q.boxes, 0)).toBeGreaterThan(0);
    expect(forks).toBeGreaterThan(0);
    if (map.boxMoves) {
      expect(delivered).toBeGreaterThan(0);
      expect(spots.size).toBeGreaterThan(1);
    } else expect([...spots]).toEqual(map.boxSpots);
  });
});
