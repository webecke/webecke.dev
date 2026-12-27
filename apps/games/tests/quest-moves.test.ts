/**
 * How Quest's pieces move on the TV: every move the rules make on every map is one the TV
 * can draw (a walk of steps on, a slide back along the way, or a gust through the air),
 * the TV takes exactly as long as the rules give it (`showMs`), and the shape of a hop, a
 * slide and pieces sharing a space (src/games/quest/board/motion.ts).
 */
import { describe, expect, it } from 'vitest';
import type { ActivityCtx, ActivitySeat } from '../shared/party/activity';
import { MAP_IDS, MAP_W, wayBetween, type MapId } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import {
  apply,
  deadline,
  DEFAULT_SETTINGS,
  HOP_MS,
  MOVE_REST_MS,
  rollerOf,
  showMs,
  slideMs,
  start,
  timeout,
  type QuestData,
  type QuestEvent,
  type QuestMessage,
} from '../shared/quest/rules';
import { questShot, frame, clearPart, inside } from '../src/games/quest/board/camera';
import { AIR, arrange, boxLayer, ceilingAt, HEAD, hopAlong, hopPose, joined, keyed, movePlan, slidePose, slotOffsets, standsOn, wayLength, wayPoint, type PieceAt } from '../src/games/quest/board/motion';

type Move = QuestEvent & { t: 'move' };

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const seats = (names: string[]): ActivitySeat[] => names.map((n) => ({ key: n.toLowerCase(), name: n, picture: null }));

/** Plays a whole game on `id` with every Surprise a rockslide or a gust, and gives back every move. */
/** Every event of a whole game, in order. */
function eventsOf(id: MapId, seed: number): QuestEvent[] {
  const rand = seeded(seed);
  let now = Date.parse('2026-12-25T19:00:00Z');
  const ctx = (): ActivityCtx => ({ now: new Date(now), rand });
  const names = ['Ann', 'Ben', 'Cat', 'Dan'];
  const c = start(seats(names), { ...DEFAULT_SETTINGS, map: id, rounds: 6 }, ctx());
  if ('error' in c) throw new Error(c.error);
  let d: QuestData = c.data;
  const go = apply(d, 'ann', true, { t: 'go' }, ctx());
  if ('error' in go) throw new Error(go.error);
  // Rich enough to buy Boxes, and a deck of nothing but moves.
  d = { ...go.data, pieces: go.data.pieces.map((p) => ({ ...p, marbles: 40 })), deck: Array.from({ length: 300 }, (_, i) => (i % 2 ? 'gust' : 'rockslide')) };
  const all = new Map<number, QuestEvent>();
  for (let i = 0; i < 40_000 && d.phase !== 'over'; i++) {
    const t = d.turn;
    const p = t ? d.pieces[t.piece]! : null;
    const who = p ? rollerOf(p) : null;
    let msg: [string, QuestMessage] | null = null;
    if (d.phase === 'intro') {
      const k = d.mg!.players.find((x) => !d.ready.includes(x));
      if (k) msg = [k, { t: 'ready' }];
    } else if (who && t) {
      if (d.phase === 'roll') msg = [who, { t: 'roll' }];
      else if (d.phase === 'fork') msg = [who, { t: 'way', i: rand() < 0.5 ? 0 : 1 }];
      else if (d.phase === 'shop') msg = [who, { t: 'done' }];
      else if (d.phase === 'duel') msg = [who, { t: 'pass' }];
    }
    const before = d;
    if (msg) {
      const r = apply(d, msg[0], false, msg[1], ctx());
      if (!('error' in r)) d = r.data;
    }
    if (d === before) {
      now = Math.max(now, deadline(d) ?? now) + 1;
      d = timeout(d, ctx()) ?? d;
    }
    for (const e of d.events) all.set(e.n, e);
  }
  expect(d.phase).toBe('over');
  return [...all.values()].sort((a, b) => a.n - b.n);
}

describe.each(MAP_IDS.map((id) => [id] as const))('moves on %s', (id) => {
  const map = MAPS[id];
  const games = [1, 2, 3].map((seed) => eventsOf(id, seed * 97 + id.length));
  const moves = games.flat().filter((e): e is Move => e.t === 'move');

  it('are walks of steps on, slides back along the way, or gusts', () => {
    const kinds = new Set<string>();
    for (const e of moves) {
      expect(e.path.length).toBeGreaterThanOrEqual(2);
      const legs = e.path.slice(1).map((to, i) => [e.path[i]!, to] as const);
      if (e.blown) {
        kinds.add('gust');
        expect(e.slide).toBe(true);
        expect(e.path).toHaveLength(2);
      } else if (e.slide) {
        kinds.add('slide');
        // Back along the way the board draws, one space at a time.
        for (const [a, b] of legs) expect(map.spaces[b]!.next, `${a} back to ${b}`).toContain(a);
      } else {
        kinds.add('walk');
        for (const [a, b] of legs) expect(map.spaces[a]!.next, `${a} on to ${b}`).toContain(b);
      }
    }
    expect([...kinds].sort()).toEqual(['gust', 'slide', 'walk']);
  });

  it('take the TV exactly as long as the rules give them', () => {
    for (const e of moves) {
      const plan = movePlan(map, e);
      expect(plan.slide).toBe(!!e.slide);
      expect(plan.ms + MOVE_REST_MS).toBe(showMs(e));
    }
  });
});

describe('on Goat Mountain', () => {
  const map = MAPS.mountain;
  // Enough games that a goat ends a move right on the summit in some.
  const games = Array.from({ length: 14 }, (_, i) => eventsOf('mountain', (i + 1) * 31));

  it('pays the summit and offers the Box before the slide back down, which never pays Start', () => {
    let slides = 0;
    let exacts = 0;
    for (const es of games)
      es.forEach((e, i) => {
        if (e.t !== 'move' || !e.slide || e.path[0] !== map.spaces.find((s) => s.kind === 'summit')!.id) return;
        slides++;
        const mine = es.slice(0, i).filter((x) => x.piece === e.piece);
        // Right before it: the Box bought or not, after the goat got there.
        expect(mine.at(-1)!.t).toBe('box');
        // Landed right on the summit (it paid, just before the Box) or passed it with steps
        // left: either way the slide isn't a landing on Start.
        const exact = mine.at(-2)!.t === 'space' && (mine.at(-2) as { kind: string }).kind === 'summit';
        const after = es.slice(i + 1).filter((x) => x.piece === e.piece);
        expect(!!after[0] && after[0].t === 'space' && after[0].kind === 'start').toBe(false);
        if (exact) exacts++;
      });
    expect(slides).toBeGreaterThan(2);
    expect(exacts).toBeGreaterThan(0);
  });
});

describe('a move the TV plays', () => {
  const map = MAPS.mountain;
  it('hops a space each HOP_MS, and slides in slideMs however far', () => {
    expect(movePlan(map, { path: [0, 1, 2, 3] })).toEqual({ slide: false, ms: 3 * HOP_MS });
    expect(movePlan(map, { path: [3, 2, 1, 0], slide: true })).toEqual({ slide: true, ms: slideMs(3) });
    // The whole trail down the mountain is about 2 seconds; a short slide still has time to read.
    const down = wayBetween(map, map.start, 24)!.reverse();
    expect(slideMs(down.length - 1)).toBeGreaterThan(1500);
    expect(slideMs(down.length - 1)).toBeLessThan(2500);
    expect(slideMs(1)).toBeGreaterThanOrEqual(600);
  });

  it('counts a move from a game before slides were marked as a slide when a leg is not a step on', () => {
    expect(movePlan(map, { path: [24, 0] })).toEqual({ slide: true, ms: slideMs(1) });
  });

  it('finds the short way down the mountain', () => {
    const way = wayBetween(map, map.start, 24)!;
    expect(way[0]).toBe(map.start);
    expect(way.at(-1)).toBe(24);
    // 16 steps the short ways.
    expect(way).toHaveLength(17);
    expect(wayBetween(map, 24, map.start)).toBeNull();
  });
});

describe('the way between spaces', () => {
  it('starts and ends on the spaces, forwards and back, on every map', () => {
    for (const id of MAP_IDS) {
      const map = MAPS[id];
      for (const s of map.spaces)
        for (const n of s.next) {
          const b = map.spaces[n]!;
          for (const [from, to, p, q] of [
            [s.id, n, s, b],
            [n, s.id, b, s],
          ] as const) {
            expect(wayPoint(map, from, to, 0).x).toBeCloseTo(p.x, 3);
            expect(wayPoint(map, from, to, 0).y).toBeCloseTo(p.y, 3);
            expect(wayPoint(map, from, to, 1).x).toBeCloseTo(q.x, 3);
            expect(wayPoint(map, from, to, 1).y).toBeCloseTo(q.y, 3);
          }
          // Never much longer than the straight line: it follows the drawn way, not a detour.
          expect(wayLength(map, s.id, n)).toBeLessThan(Math.hypot(b.x - s.x, b.y - s.y) * 1.5);
        }
    }
  });

  it('follows the trail curve on the mountain and the straight corridors on the station', () => {
    const m = MAPS.mountain;
    // Round the trail's bends, a piece's way isn't the straight line between spaces.
    const off = m.spaces.flatMap((a) =>
      a.next.map((n) => {
        const b = m.spaces[n]!;
        const mid = wayPoint(m, a.id, n, 0.5);
        return Math.hypot(mid.x - (a.x + b.x) / 2, mid.y - (a.y + b.y) / 2);
      }),
    );
    expect(Math.max(...off)).toBeGreaterThan(8);
    const st = MAPS.station;
    const s = st.spaces.find((x) => x.next.length)!;
    const n = st.spaces[s.next[0]!]!;
    const p = wayPoint(st, s.id, n.id, 0.3);
    expect(p.x).toBeCloseTo(s.x + (n.x - s.x) * 0.3, 6);
    expect(p.y).toBeCloseTo(s.y + (n.y - s.y) * 0.3, 6);
    expect(joined(st, s.id, n.id)).toBe(true);
    expect(joined(st, n.id, s.id)).toBe(true);
  });
});

describe('a hop', () => {
  const steps = Array.from({ length: 1001 }, (_, i) => i / 1000);

  it('starts and ends standing, on the ground, on its spaces', () => {
    for (const u of [0, 1]) {
      const p = hopPose(u, 125, 1);
      expect(p.lift).toBe(0);
      expect(p.sy).toBeCloseTo(1, 6);
      expect(p.sx).toBeCloseTo(1, 6);
      expect(p.tilt).toBeCloseTo(0, 6);
    }
    expect(hopAlong(0)).toBe(0);
    expect(hopAlong(1)).toBe(1);
  });

  it('crouches, flies in an arc, then squashes as it lands', () => {
    // On the ground while it crouches and while it lands.
    for (const u of steps) if (u <= AIR[0] || u >= AIR[1]) expect(hopPose(u, 125, 1).lift).toBe(0);
    const top = hopPose((AIR[0] + AIR[1]) / 2, 125, 1).lift;
    expect(top).toBeGreaterThan(50);
    // A crouch before, a stretch going up, a squash on landing.
    expect(hopPose(0.13, 125, 1).sy).toBeLessThan(0.85);
    expect(hopPose(0.22, 125, 1).sy).toBeGreaterThan(1.1);
    expect(hopPose(0.9, 125, 1).sy).toBeLessThan(0.85);
    // Leans the way it's going, both ways.
    expect(hopPose(0.3, 125, 1).tilt).toBeGreaterThan(5);
    expect(hopPose(0.3, 125, -1).tilt).toBeLessThan(-5);
  });

  it('moves smoothly: no jumps from one moment to the next, and never back', () => {
    let last = hopPose(0, 125, 1);
    let along = 0;
    for (const u of steps.slice(1)) {
      const p = hopPose(u, 125, 1);
      expect(Math.abs(p.lift - last.lift)).toBeLessThan(1);
      expect(Math.abs(p.sy - last.sy)).toBeLessThan(0.02);
      expect(Math.abs(p.tilt - last.tilt)).toBeLessThan(0.5);
      expect(hopAlong(u)).toBeGreaterThanOrEqual(along);
      along = hopAlong(u);
      last = p;
    }
  });

  it('stays on the board near the top of the map, still a hop', () => {
    const m = MAPS.mountain;
    for (const s of m.spaces)
      for (const n of s.next) {
        const b = m.spaces[n]!;
        const room = ceilingAt(s.y, b.y);
        const top = Math.max(...Array.from({ length: 101 }, (_, i) => hopPose(i / 100, 200, 1, room).lift));
        expect(top).toBeGreaterThanOrEqual(17);
        if (Math.min(s.y, b.y) - HEAD >= 18) expect(Math.min(s.y, b.y) - top).toBeGreaterThanOrEqual(HEAD - 1e-9);
      }
    // Low on the board, a full hop.
    expect(hopPose(0.5, 200, 1, ceilingAt(700, 720)).lift).toBeCloseTo(78, 0);
  });

  it('eases between keyframes', () => {
    const k = [[0, 0], [0.5, 10], [1, 0]] as const;
    expect(keyed(k, 0)).toBe(0);
    expect(keyed(k, 0.5)).toBe(10);
    expect(keyed(k, 0.25)).toBe(5);
    expect(keyed(k, 2)).toBe(0);
  });
});

describe('a slide', () => {
  it('stays on the ground back along the way, and floats up through the air when blown', () => {
    for (const t of [0, 0.3, 0.5, 0.9, 1]) expect(slidePose(t, 1, false, 900).lift).toBe(0);
    expect(slidePose(0, 1, true, 600).lift).toBe(0);
    expect(slidePose(1, 1, true, 600).lift).toBeCloseTo(0, 6);
    expect(slidePose(0.5, 1, true, 600).lift).toBeGreaterThan(100);
    // Upright at both ends.
    for (const blown of [false, true]) {
      expect(slidePose(0, 1, blown, 600).tilt).toBeCloseTo(0, 6);
      expect(slidePose(1, 1, blown, 600).tilt).toBeCloseTo(0, 6);
    }
  });

  it('shows where it starts and ends on the camera', () => {
    const map = MAPS.isles;
    const shot = questShot(map, { at: [{ from: 13, to: 12, t: -0.4 }], piece: 0, fork: null, deliver: null, trip: { from: 13, to: 8 } })!;
    const view = frame(shot);
    for (const id of [13, 8]) {
      const s = map.spaces[id]!;
      expect(inside({ x: s.x - 10, y: s.y - 10, w: 20, h: 20 }, clearPart(view))).toBe(true);
    }
    // Down the whole mountain: the whole map.
    const m = MAPS.mountain;
    expect(frame(questShot(m, { at: [{ from: 24, to: 23, t: -0.1 }], piece: 0, fork: null, deliver: null, trip: { from: 24, to: 0 } })).w).toBeGreaterThan(MAP_W * 0.9);
  });
});

describe('pieces sharing a space', () => {
  it('stand side by side, apart, on the map, one alone in the middle', () => {
    expect(slotOffsets(1)).toEqual([{ x: 0, y: 0 }]);
    for (let n = 2; n <= 8; n++) {
      const o = slotOffsets(n, 800);
      expect(o).toHaveLength(n);
      expect(new Set(o.map((p) => `${p.x},${p.y}`)).size).toBe(n);
    }
    // By the map's side they stay on it.
    for (const p of slotOffsets(4, 30)) expect(30 + p.x).toBeGreaterThanOrEqual(60);
    for (const p of slotOffsets(4, MAP_W - 20)) expect(MAP_W - 20 + p.x).toBeLessThanOrEqual(MAP_W - 70);
  });

  it('are drawn over the Box on its space, and before or after it elsewhere by how low they are', () => {
    for (const map of Object.values(MAPS))
      for (const box of map.boxSpots) {
        const s = map.spaces[box]!;
        const other = map.spaces.find((q) => q.next.includes(box))!.id;
        const on = (y: number, at: Partial<PieceAt> = {}) => ({ y, at: { from: other, to: box, t: 1, ...at } });
        const off = (y: number) => ({ y, at: { from: other, to: other, t: 1 } });
        // Every slot there, however many share it.
        for (let n = 1; n <= 8; n++) {
          const there = slotOffsets(n, s.x).map((o) => on(s.y + o.y)).sort((a, b) => a.y - b.y);
          expect(boxLayer(map, box, [off(s.y - 60), ...there, off(s.y + 60)]), `${map.id} ${box}, ${n} there`).toBe(1);
        }
        // Hopping onto it, over it and off it; and once it's off.
        expect(boxLayer(map, box, [on(s.y - 90, { t: 0.2 })])).toBe(0);
        expect(boxLayer(map, box, [on(s.y - 90, { from: box, to: other, t: 0.8 })])).toBe(0);
        expect(boxLayer(map, box, [on(s.y - 90, { from: box, to: other })])).toBe(1);
        expect(boxLayer(map, box, [])).toBe(0);
      }
  });

  it('keep their order: a newcomer stands last, and the rest close up when one leaves', () => {
    let o = arrange(new Map(), [0, 0, 3, 0]);
    expect(o.get(0)).toEqual([0, 1, 3]);
    // 1 hops off; 2 lands on 0.
    o = arrange(o, [0, null, 0, 0]);
    expect(o.get(0)).toEqual([0, 3, 2]);
    expect(o.has(3)).toBe(false);
  });

  it('make room for a piece before it lands where it will stand, not where it only passes', () => {
    expect(standsOn({ from: 1, to: 2, t: 0.5, stop: true })).toBe(2);
    expect(standsOn({ from: 1, to: 2, t: 0.5 })).toBeNull();
    expect(standsOn({ from: 1, to: 2, t: 1 })).toBe(2);
    expect(standsOn({ from: 1, to: 2, t: -0.5, stop: true })).toBe(2);
  });
});

