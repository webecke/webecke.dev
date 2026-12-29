/** Steering in a maze (src/games/quest/kits/steer.ts): Round-Up's stick on phones, and its keys. */
import { describe, expect, it } from 'vitest';
import { waysOf } from '../shared/quest/minigames/roundup';
import { WAYS_REACH, mainWay, pushOf, pushOfKeys, trail, type Grip } from '../src/games/quest/kits/steer';

const [RIGHT, DOWN, LEFT, UP] = [0, 1, 2, 3];
/** A thumb that lands at 0,0 and slides through these points, 2 pixels at a time: what it says at each step. */
function slide(...to: [number, number][]) {
  let g: Grip = { x: 0, y: 0, dx: 0, dy: 0 };
  let push = { x: 0, y: 0 };
  let [x, y] = [0, 0];
  const said: { x: number; y: number; way: number; ways: number[] }[] = [];
  for (const [tx, ty] of to) {
    const n = Math.ceil(Math.hypot(tx - x, ty - y) / 2);
    const [fx, fy] = [x, y];
    for (let i = 1; i <= n; i++) {
      (x = fx + ((tx - fx) * i) / n), (y = fy + ((ty - fy) * i) / n);
      g = trail(g, x, y);
      push = pushOf(g, push);
      said.push({ x, y, way: mainWay(push), ways: waysOf(push) });
    }
  }
  return said;
}

describe('the stick', () => {
  it('says nothing for a thumb that has only landed, then the way it goes', () => {
    const said = slide([60, 0]);
    expect(said[0]!.way).toBe(-1);
    expect(said.at(-1)!.way).toBe(RIGHT);
  });

  it('turns and goes back in a short move, however far the thumb has gone', () => {
    const turned = slide([150, 0], [150, -60]).find((s) => s.way === UP)!;
    expect(-turned.y).toBeLessThanOrEqual(WAYS_REACH);
    const back = slide([150, 0], [60, 0]).find((s) => s.way === LEFT)!;
    expect(150 - back.x).toBeLessThanOrEqual(WAYS_REACH * 1.5);
  });

  it('never stops on the way back through the middle', () => {
    const said = slide([150, 0], [60, 0]);
    const from = said.findIndex((s) => s.way === RIGHT);
    expect(said.slice(from).every((s) => s.ways.length > 0)).toBe(true);
  });
});

describe('the keys', () => {
  const [right, left, up, down] = [[1, 0], [-1, 0], [0, -1], [0, 1]] as const;
  it('go the way pressed last, with an older one across it second', () => {
    expect(waysOf(pushOfKeys([]))).toEqual([]);
    expect(waysOf(pushOfKeys([right]))).toEqual([RIGHT]);
    expect(waysOf(pushOfKeys([right, up]))).toEqual([UP, RIGHT]);
    expect(waysOf(pushOfKeys([up, right]))).toEqual([RIGHT, UP]);
    expect(waysOf(pushOfKeys([right, left]))).toEqual([LEFT]);
    expect(waysOf(pushOfKeys([right, down, left]))).toEqual([LEFT, DOWN]);
  });
});
