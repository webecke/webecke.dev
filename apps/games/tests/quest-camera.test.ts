/**
 * The TV's camera on a Quest board (src/games/quest/board/camera.ts): the whole map with
 * no turn, in close on the goat whose turn it is, never past the map's edges, every way's
 * first steps at a fork, and what it must show always clear of the header and standings.
 */
import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_IDS, MAP_W } from '../shared/quest/map';
import { MAPS } from '../shared/quest/maps/index';
import { BUBBLE_R, bubbleAt, clampView, clearPart, frame, goatBox, inside, questShot, TURN_ZOOM, TV_CLEAR, WHOLE, type Rect } from '../src/games/quest/board/camera';
import { boxFoot, ceilingAt, hopAlong, hopPose, slotOffsets, wayPoint } from '../src/games/quest/board/motion';
import { forkWays, mapForks } from '../src/games/quest/ways';

const onMap = (r: Rect) => r.x >= -1e-6 && r.y >= -1e-6 && r.x + r.w <= MAP_W + 1e-6 && r.y + r.h <= MAP_H + 1e-6;
const shape = (r: Rect) => Math.abs(r.h / r.w - MAP_H / MAP_W) < 1e-9;
/** The part of the map the whole view shows clear: what a shot can be asked to show. */
const room = clearPart(WHOLE);
const clip = (r: Rect): Rect => {
  const x = Math.max(r.x, room.x);
  const y = Math.max(r.y, room.y);
  return { x, y, w: Math.min(r.x + r.w, room.x + room.w) - x, h: Math.min(r.y + r.h, room.y + room.h) - y };
};
const still = (n: number, at: number) => Array.from({ length: n }, () => ({ from: at, to: at, t: 1 }));

describe('the camera', () => {
  it('shows the whole map with no turn', () => {
    expect(frame(null)).toEqual(WHOLE);
    for (const id of MAP_IDS) expect(questShot(MAPS[id], { at: still(3, MAPS[id].start), piece: null, fork: null, deliver: null })).toBeNull();
  });

  it('keeps any view on the map and in its shape', () => {
    for (const r of [
      { x: -300, y: -200, w: 800, h: 450 },
      { x: 1400, y: 800, w: 800, h: 450 },
      { x: 100, y: 100, w: 4000, h: 2250 },
    ]) {
      const v = clampView(r);
      expect(onMap(v)).toBe(true);
      expect(shape(v)).toBe(true);
    }
  });

  it('comes in close on the goat whose turn it is, on every space of every map, clear of the header and standings', () => {
    for (const id of MAP_IDS) {
      const map = MAPS[id];
      for (const s of map.spaces) {
        const shot = questShot(map, { at: still(4, s.id), piece: 2, fork: null, deliver: null })!;
        expect(shot).not.toBeNull();
        const v = frame(shot);
        expect(onMap(v), `${id} space ${s.id}`).toBe(true);
        expect(shape(v)).toBe(true);
        // As close as it's meant to be: nothing about one goat needs the room.
        expect(v.w, `${id} space ${s.id}`).toBeCloseTo(MAP_W / TURN_ZOOM, 3);
        // The goat itself (its piece over its space) is in the clear part of the TV.
        expect(inside(clip(goatBox(s)), clearPart(v)), `${id} space ${s.id}`).toBe(true);
      }
    }
  });

  it('follows a goat partway between spaces, and while it slides', () => {
    const map = MAPS.mountain;
    for (const s of map.spaces) {
      for (const to of s.next) {
        for (const t of [0.25, 0.5, 0.75, -0.5]) {
          const v = frame(questShot(map, { at: [{ from: s.id, to, t }], piece: 0, fork: null, deliver: null }));
          const a = map.spaces[s.id]!;
          const b = map.spaces[to]!;
          const k = Math.abs(t);
          expect(inside(clip(goatBox({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })), clearPart(v))).toBe(true);
        }
      }
    }
  });

  it('at a fork, shows the goat and the start of every way: each arrow and its badge', () => {
    for (const id of MAP_IDS) {
      const map = MAPS[id];
      for (const { fork } of mapForks(map)) {
        const v = frame(questShot(map, { at: still(2, fork), piece: 1, fork, deliver: null }));
        const clear = clearPart(v);
        expect(onMap(v)).toBe(true);
        expect(v.w).toBeLessThan(MAP_W);
        expect(inside(clip(goatBox(map.spaces[fork]!)), clear), `${id} fork ${fork}`).toBe(true);
        for (const w of forkWays(map, fork)) {
          for (const p of w.points) expect(inside(clip({ x: p.x - 1, y: p.y - 1, w: 2, h: 2 }), clear), `${id} fork ${fork} way ${w.label.letter}`).toBe(true);
          for (const s of w.spaces) expect(inside(clip({ ...map.spaces[s]!, w: 0, h: 0 }), clear), `${id} fork ${fork} space ${s}`).toBe(true);
          expect(inside(clip({ x: w.badge.x - 44, y: w.badge.y - 44, w: 88, h: 88 }), clear), `${id} fork ${fork} badge ${w.label.letter}`).toBe(true);
        }
      }
    }
  });

  it('shows both spots while the Box is delivered', () => {
    for (const id of ['isles', 'station'] as const) {
      const map = MAPS[id];
      for (const from of map.boxSpots) {
        for (const to of map.boxSpots) {
          if (from === to) continue;
          const v = frame(questShot(map, { at: still(2, map.start), piece: 0, fork: null, deliver: { from, to } }));
          expect(onMap(v)).toBe(true);
          for (const s of [from, to]) expect(inside(clip({ ...map.spaces[s]!, w: 0, h: 0 }), clearPart(v)), `${id} ${from}→${to}`).toBe(true);
        }
      }
    }
  });

  it('holds still, when asked, while everything still shows', () => {
    const map = MAPS.mountain;
    const a = frame(questShot(map, { at: still(1, 12), piece: 0, fork: null, deliver: null }));
    const next = questShot(map, { at: [{ from: 12, to: 13, t: 0.4 }], piece: 0, fork: null, deliver: null });
    expect(frame(next, TV_CLEAR, a)).toBe(a);
    // Far away, it cuts.
    const far = questShot(map, { at: still(1, 0), piece: 0, fork: null, deliver: null });
    expect(frame(far, TV_CLEAR, a)).not.toBe(a);
  });
});

describe("Goat Mountain's summit", () => {
  const map = MAPS.mountain;
  const summit = map.spaces.find((s) => s.kind === 'summit')!;
  /** Where the header ends on the TV showing `v`: nothing may be drawn above it. */
  const header = (v: Rect) => clearPart(v).y;
  /** The Box on its space (QuestPages' `BoxOnSpot`): 104 units square, its foot (`boxFoot`) 78% down the picture. */
  const foot = boxFoot(map, summit.id);
  const box: Rect = { x: foot.x - 54, y: foot.y - 81, w: 104, h: 81 };

  it('keeps the Box and every goat on the tile clear of the header, the whole map, in close, and on the slide down', () => {
    for (let n = 1; n <= 8; n++) {
      const spots = slotOffsets(n, summit.x).map((o) => ({ x: summit.x + o.x, y: summit.y + o.y }));
      const here = still(n, summit.id);
      const views: [string, Rect][] = [
        ['the whole map', frame(questShot(map, { at: here, piece: null, fork: null, deliver: null }))],
        ['the slide down', frame(questShot(map, { at: here, piece: 0, fork: null, deliver: null, trip: { from: summit.id, to: map.start } }))],
        ...here.map((_, k): [string, Rect] => [`in close on goat ${k}`, frame(questShot(map, { at: here, piece: k, fork: null, deliver: null }))]),
      ];
      for (const [what, v] of views) {
        expect(inside(box, clearPart(v)), `${n} goats, ${what}: the Box`).toBe(true);
        spots.forEach((p, k) => expect(goatBox(p).y, `${n} goats, ${what}: goat ${k}`).toBeGreaterThanOrEqual(header(v)));
      }
    }
    // With no turn the whole map shows, so the summit needs room under the header there.
    expect(goatBox(summit).y).toBeGreaterThanOrEqual(header(WHOLE) + 20);
  });

  it('keeps a goat hopping up the last stretch, its hop and its step bubble clear of the header', () => {
    // The ridge: the last few spaces before the summit, one way in.
    const last = [summit.id];
    while (last.length < 4) last.unshift(map.spaces.find((s) => s.next.includes(last[0]!))!.id);
    for (let i = 1; i < last.length; i++) {
      const a = map.spaces[last[i - 1]!]!;
      const b = map.spaces[last[i]!]!;
      for (let t = 0; t <= 1.0001; t += 0.05) {
        const v = frame(questShot(map, { at: [{ from: a.id, to: b.id, t }], piece: 0, fork: null, deliver: null }));
        const ground = wayPoint(map, a.id, b.id, hopAlong(t));
        const pose = hopPose(t, Math.hypot(b.x - a.x, b.y - a.y), Math.sign(b.x - a.x), ceilingAt(a.y, b.y));
        const lifted = { x: ground.x, y: ground.y - pose.lift };
        expect(goatBox(lifted).y, `${a.id} to ${b.id} at ${t.toFixed(2)}`).toBeGreaterThanOrEqual(header(v));
        const bubble = bubbleAt(lifted.x, lifted.y, 140, 48);
        expect(bubble.cy - BUBBLE_R - 4, `bubble, ${a.id} to ${b.id} at ${t.toFixed(2)}`).toBeGreaterThanOrEqual(header(v));
      }
    }
  });
});
