// Goat Mountain's map is sound: every space leads somewhere, every way reaches the summit,
// and the board has room for the pieces and the scoreboard (shared/quest/maps/mountain.ts).
import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W, SPACE_KINDS, type QuestMap, type SpaceKind } from '../shared/quest/map';
import { MOUNTAIN, MOUNTAIN_SAFE } from '../shared/quest/maps/mountain';

const map: QuestMap = MOUNTAIN;
const summit = map.spaces.find((s) => s.kind === 'summit')!;

/** Every space reachable from `from`, following `next`. */
function reach(from: number, step: (id: number) => number[]): Set<number> {
  const seen = new Set([from]);
  const todo = [from];
  while (todo.length) for (const n of step(todo.pop()!)) if (!seen.has(n)) (seen.add(n), todo.push(n));
  return seen;
}
const forward = (id: number) => map.spaces[id].next;
const back = (id: number) => map.spaces.filter((s) => s.next.includes(id)).map((s) => s.id);

/** Every way from the start to the summit, as the spaces on it. */
function paths(): number[][] {
  const out: number[][] = [];
  const walk = (id: number, path: number[]) => {
    if (path.length > map.spaces.length) throw new Error('a loop');
    const next = [...path, id];
    if (map.spaces[id].next.length === 0) out.push(next);
    for (const n of map.spaces[id].next) walk(n, next);
  };
  walk(map.start, []);
  return out;
}

/** Steps from a fork to where its two ways meet again, the steep way first. */
function forkWays(fork: number): [number, number] {
  const [steep, easy] = map.spaces[fork].next;
  const fromEasy = reach(easy, forward);
  const steps = (first: number, meetIn: Set<number>) => {
    let at = first;
    let n = 1;
    while (!meetIn.has(at)) {
      expect(map.spaces[at].next).toHaveLength(1);
      at = map.spaces[at].next[0];
      n++;
    }
    return { at, n };
  };
  const s = steps(steep, fromEasy);
  const e = steps(easy, new Set([s.at]));
  expect(e.at).toBe(s.at);
  return [s.n, e.n];
}

describe('Goat Mountain', () => {
  it('is a line map with the Box at the summit', () => {
    expect(map.id).toBe('mountain');
    expect(map.shape).toBe('line');
    expect(map.spaces[map.start].kind).toBe('start');
    expect(map.boxSpots).toEqual([summit.id]);
  });

  it('numbers its spaces in order, with known kinds', () => {
    map.spaces.forEach((s, i) => {
      expect(s.id).toBe(i);
      expect(SPACE_KINDS).toContain(s.kind);
    });
  });

  it('has the spaces the design asks for', () => {
    const count = (k: SpaceKind) => map.spaces.filter((s) => s.kind === k).length;
    expect(count('start')).toBe(1);
    expect(count('summit')).toBe(1);
    expect(count('fork')).toBe(2);
    expect(count('powerup')).toBe(2);
    expect(count('shop')).toBe(1);
    expect(count('duel')).toBe(2);
    expect(count('surprise')).toBeGreaterThanOrEqual(2);
    expect(count('surprise')).toBeLessThanOrEqual(3);
    expect(count('thorns')).toBeGreaterThan(0);
    expect(count('marbles')).toBeGreaterThan(count('thorns'));
    expect(count('marbles')).toBeGreaterThan(map.spaces.length / 3);
  });

  it('leads only to real spaces, two ways from a fork and none from the summit', () => {
    for (const s of map.spaces) {
      for (const n of s.next) {
        expect(Number.isInteger(n)).toBe(true);
        expect(map.spaces[n]).toBeDefined();
        expect(n).not.toBe(s.id);
      }
      expect(new Set(s.next).size).toBe(s.next.length);
      expect(s.next.length).toBe(s.kind === 'fork' ? 2 : s.kind === 'summit' ? 0 : 1);
    }
  });

  it('reaches every space from the start, and the summit from every space', () => {
    expect(reach(map.start, forward).size).toBe(map.spaces.length);
    expect(reach(summit.id, back).size).toBe(map.spaces.length);
    expect(back(map.start)).toEqual([]);
  });

  it('has no loops, and every way up is 14 to 24 steps', () => {
    const all = paths();
    expect(all).toHaveLength(4);
    for (const p of all) {
      expect(new Set(p).size).toBe(p.length);
      expect(p.length - 1).toBeGreaterThanOrEqual(14);
      expect(p.length - 1).toBeLessThanOrEqual(24);
    }
    // About 20 the long ways.
    expect(Math.max(...all.map((p) => p.length - 1))).toBe(20);
  });

  it('makes each fork’s first way the short, steep one', () => {
    const forks = map.spaces.filter((s) => s.kind === 'fork');
    for (const f of forks) {
      const [steep, easy] = forkWays(f.id);
      expect(steep).toBeLessThan(easy);
      const kinds = (first: number, n: number) => {
        const out: SpaceKind[] = [];
        for (let at = first, i = 1; i < n; i++, at = map.spaces[at].next[0]) out.push(map.spaces[at].kind);
        return out;
      };
      const steepKinds = kinds(f.next[0], steep);
      const easyKinds = kinds(f.next[1], easy);
      const thorns = (ks: SpaceKind[]) => ks.filter((k) => k === 'thorns').length;
      const marbles = (ks: SpaceKind[]) => ks.filter((k) => k === 'marbles').length;
      expect(thorns(steepKinds)).toBeGreaterThan(thorns(easyKinds));
      expect(marbles(easyKinds)).toBeGreaterThan(marbles(steepKinds));
    }
  });

  it('keeps spaces apart, inside the field and clear of the scoreboard', () => {
    for (const a of map.spaces) {
      expect(a.x).toBeGreaterThanOrEqual(60);
      expect(a.y).toBeGreaterThanOrEqual(60);
      expect(a.y).toBeLessThanOrEqual(MAP_H - 60);
      expect(a.x).toBeLessThanOrEqual(MAP_W - 60);
      // The scoreboard's strip, plus room for a tile and the pieces around it.
      expect(a.x + 60).toBeLessThanOrEqual(MOUNTAIN_SAFE.x);
      for (const b of map.spaces) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} and ${b.id}`).toBeGreaterThanOrEqual(70);
    }
    expect(MOUNTAIN_SAFE.x + MOUNTAIN_SAFE.width).toBe(MAP_W);
  });
});
