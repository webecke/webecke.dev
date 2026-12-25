import { describe, expect, it } from 'vitest';
import { LEVELS } from '../shared/solnox/levels';
import { BODY_H, newBody } from '../shared/solnox/physics';
import { framePhone } from '../src/games/solnox/camera';
import { LocalSession, newTouch, stickTo, switchTouch, tick, type Touch } from '../src/games/solnox/engine';

const NO_KEYS = new Set<string>();
const start = () => {
  const s = new LocalSession(LEVELS[0]!);
  const touch = newTouch();
  const run = (steps: number, t: Touch | null = touch, held = NO_KEYS) => {
    for (let i = 0; i < steps; i++) {
      s.advance();
      tick(s, held, t);
    }
  };
  run(60); // land
  return { s, touch, run, sol: s.players[0]!, nox: s.players[1]! };
};

describe('Sol & Nox on a phone', () => {
  it('walks only the character the stick has, and Switch hands it over', () => {
    const { s, touch, run, sol, nox } = start();
    const [sx, nx] = [sol.body.x, nox.body.x];
    touch.dir = 1;
    run(30);
    expect(sol.body.x).toBeGreaterThan(sx + 1);
    expect(nox.body.x).toBe(nx);
    switchTouch(s, touch);
    run(60);
    const stopped = sol.body.x;
    run(30);
    expect(sol.body.x).toBe(stopped);
    expect(nox.body.x).toBeGreaterThan(nx + 1);
    switchTouch(s, touch);
    expect(touch.who).toBe(sol.slot);
  });

  it('jumps from a tap that came and went between two steps, once', () => {
    const { touch, run, sol } = start();
    const floor = sol.body.y;
    touch.tapped = true;
    run(3);
    expect(touch.tapped).toBe(false);
    expect(sol.body.y).toBeLessThan(floor);
    run(120);
    expect(sol.body.y).toBeCloseTo(floor, 5);
  });

  it('jumps higher the longer Jump is held', () => {
    const top = (hold: number) => {
      const { touch, run, sol } = start();
      const floor = sol.body.y;
      let best = 0;
      touch.jump = true;
      for (let i = 0; i < 120; i++) {
        if (i === hold) touch.jump = false;
        run(1);
        best = Math.max(best, floor - sol.body.y);
      }
      return best;
    };
    expect(top(60)).toBeGreaterThan(top(4) + 1);
  });

  it('pulls a lever once a press, only beside it', () => {
    const level = LEVELS.find((l) => l.levers.length)!;
    const s = new LocalSession(level);
    const touch = newTouch();
    const lever = level.levers[0]!;
    const on = () => !!s.world().levers[lever.id];
    touch.pull = true;
    tick(s, NO_KEYS, touch);
    expect(on()).toBe(false);
    s.players[0]!.body = newBody(lever.x + 0.15, lever.y + 1 - BODY_H);
    tick(s, NO_KEYS, touch);
    expect(on()).toBe(false); // the press from before isn't kept
    touch.pull = true;
    for (let i = 0; i < 10; i++) tick(s, NO_KEYS, touch);
    expect(on()).toBe(true);
    touch.pull = true;
    tick(s, NO_KEYS, touch);
    expect(on()).toBe(false);
  });

  it('still takes keys, with the stick or without it', () => {
    const { run, nox, touch } = start();
    const x = nox.body.x;
    run(30, touch, new Set(['arrowright']));
    expect(nox.body.x).toBeGreaterThan(x + 1);
    run(60, null, new Set(['arrowleft']));
    expect(nox.body.vx).toBeLessThanOrEqual(0);
  });

  it('gives the stick to someone here when the one it had goes', () => {
    const { touch, run, sol } = start();
    const x = sol.body.x;
    touch.who = 7; // a seat this page doesn't have any more
    touch.dir = 1;
    run(30);
    expect(touch.who).toBe(sol.slot);
    expect(sol.body.x).toBeGreaterThan(x + 1);
  });

  it('moves the stick along with a thumb that goes past its edge, so turning back is quick', () => {
    expect(stickTo(100, 104, 48)).toEqual({ x: 100, dx: 4, dir: 0 });
    expect(stickTo(100, 120, 48)).toEqual({ x: 100, dx: 20, dir: 1 });
    const far = stickTo(100, 200, 48);
    expect(far).toEqual({ x: 152, dx: 48, dir: 1 });
    expect(stickTo(far.x, 140, 48).dir).toBe(-1);
  });

  it('keeps the character in view, and the lowest floor above the buttons', () => {
    for (const level of LEVELS)
      for (const [w, h] of [[351, 580], [351, 300], [780, 300]] as const)
        for (const x of [1, level.w / 2, level.w - 1])
          for (const y of [2, level.h - 2]) {
            const c = framePhone(level, w, h, { x, y });
            const [px, py] = [(x - c.x0) * c.tile, (y - c.y0) * c.tile];
            expect(px).toBeGreaterThanOrEqual(0);
            expect(px).toBeLessThanOrEqual(w);
            expect(py).toBeGreaterThanOrEqual(0);
            expect(py).toBeLessThanOrEqual(h - 72);
          }
  });
});
