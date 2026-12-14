// Orbit Artillery's aim handle: where it sits, what dragging it means, and the small steps.
import { describe, expect, it } from 'vitest';
import { checkAim, newGame, type Aim } from '../shared/orbit';
import { aimToward, handleAt, nudge } from '../src/games/orbit/aiming';

const moon = { x: 300, y: 700 };
const game = newGame(2);
/** The rules take this aim from seat 0. */
const ok = (aim: Aim) => checkAim(game, 0, aim) === null;

describe('the aim handle', () => {
  it('turns back into the same aim', () => {
    for (const aim of [
      { angle: 0, power: 0.1 },
      { angle: 90, power: 0.5 },
      { angle: 270, power: 1 },
      { angle: 123.5, power: 0.73 },
      { angle: 359.5, power: 0.6 },
    ]) {
      const h = handleAt(moon, aim);
      expect(aimToward(moon, h.x, h.y)).toEqual(aim);
    }
  });

  it('points where you drag it, further out for more power', () => {
    const near = aimToward(moon, 300, 600);
    const far = aimToward(moon, 300, 520);
    expect(near.angle).toBe(270);
    expect(far.angle).toBe(270);
    expect(far.power).toBeGreaterThan(near.power);
    expect(aimToward(moon, 500, 700).angle).toBe(0);
    expect(aimToward(moon, 300, 900).angle).toBe(90);
  });

  it('always gives an aim the rules take, however far or close the drag', () => {
    for (const [x, y] of [
      [300, 700],
      [301, 700],
      [300, 699.999],
      [-2000, 5000],
      [5000, -2000],
      [299.9, 700.0001],
    ]) {
      expect(ok(aimToward(moon, x!, y!))).toBe(true);
    }
    expect(aimToward(moon, 300, 690).power).toBe(0.1);
    expect(aimToward(moon, 300, -5000).power).toBe(1);
  });
});

describe('nudging the aim', () => {
  it('turns by half degrees and wraps round', () => {
    expect(nudge({ angle: 10, power: 0.5 }, 0.5, 0)).toEqual({ angle: 10.5, power: 0.5 });
    expect(nudge({ angle: 0, power: 0.5 }, -0.5, 0)).toEqual({ angle: 359.5, power: 0.5 });
    expect(nudge({ angle: 359.5, power: 0.5 }, 0.5, 0)).toEqual({ angle: 0, power: 0.5 });
    expect(nudge({ angle: 358, power: 0.5 }, 5, 0)).toEqual({ angle: 3, power: 0.5 });
  });

  it('changes power by whole percents, kept between 10% and 100%', () => {
    expect(nudge({ angle: 0, power: 0.5 }, 0, 1)).toEqual({ angle: 0, power: 0.51 });
    expect(nudge({ angle: 0, power: 1 }, 0, 5)).toEqual({ angle: 0, power: 1 });
    expect(nudge({ angle: 0, power: 0.1 }, 0, -1)).toEqual({ angle: 0, power: 0.1 });
    // Many small steps don't drift off whole percents.
    let a = { angle: 0, power: 0.1 };
    for (let i = 0; i < 37; i++) a = nudge(a, 0, 1);
    expect(a.power).toBe(0.47);
  });

  it('always gives an aim the rules take', () => {
    let a = { angle: 0, power: 0.5 };
    for (let i = 0; i < 2000; i++) {
      a = nudge(a, i % 3 === 0 ? -5 : 0.5, i % 7 === 0 ? -5 : 1);
      expect(ok(a)).toBe(true);
    }
  });
});
