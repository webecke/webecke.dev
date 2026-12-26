/**
 * Quest's minigame wheel (shared/quest/wheel.ts): its slices always hold the pick, it's the
 * same on every TV, and the spin ends exactly on the pick.
 */
import { describe, expect, it } from 'vitest';
import { MINIGAME_IDS, type MinigameId } from '../shared/quest/minigames/index';
import {
  WHEEL_AGAIN_MS,
  WHEEL_IN_MS,
  WHEEL_LEAST,
  WHEEL_MOST,
  WHEEL_MS,
  endAngle,
  landsAt,
  makeWheel,
  underPointer,
  wheelAngle,
} from '../shared/quest/wheel';

const T0 = Date.parse('2026-12-25T19:00:00Z');

/** Every size of lineup from one minigame to all of them, many picks and starts. */
function* wheels() {
  for (let k = 1; k <= MINIGAME_IDS.length; k++) {
    const fits = MINIGAME_IDS.slice(0, k);
    for (let j = 0; j < 12; j++) {
      const pick = fits[(j * 7) % k]!;
      yield { fits, pick, wheel: makeWheel({ pick, fits, round: 1 + (j % 15), at: T0 + j * 9973, again: j % 3 === 0 }) };
    }
  }
}

describe('the minigame wheel', () => {
  it('always has the pick on the slice it lands on, and only minigames that fit', () => {
    for (const { fits, pick, wheel } of wheels()) {
      expect(wheel.slices[wheel.land]).toBe(pick);
      expect(wheel.slices.length).toBeGreaterThanOrEqual(WHEEL_LEAST);
      expect(wheel.slices.length).toBeLessThanOrEqual(WHEEL_MOST);
      for (const id of wheel.slices) expect(fits).toContain(id);
    }
  });

  it('shows every one that fits when there are few, and never the same one side by side', () => {
    for (const { fits, wheel } of wheels()) {
      if (fits.length <= WHEEL_MOST) expect(new Set(wheel.slices).size).toBe(fits.length);
      else expect(new Set(wheel.slices).size).toBe(wheel.slices.length);
      if (fits.length < 2) continue;
      wheel.slices.forEach((id, i) => expect(id, `slice ${i} of ${wheel.slices.join()}`).not.toBe(wheel.slices[(i + 1) % wheel.slices.length]));
    }
  });

  it('is the same for every TV: the same round, pick and start make the same wheel', () => {
    const a = makeWheel({ pick: 'copycat', fits: MINIGAME_IDS, round: 3, at: T0 });
    expect(makeWheel({ pick: 'copycat', fits: MINIGAME_IDS, round: 3, at: T0 })).toEqual(a);
    expect(makeWheel({ pick: 'copycat', fits: MINIGAME_IDS, round: 3, at: T0 + 1 })).not.toEqual(a);
  });

  it('spins, slowing all the way, and stops exactly on the pick', () => {
    for (const { pick, wheel } of wheels()) {
      expect(wheel.ms).toBe(wheel.ms === WHEEL_AGAIN_MS ? WHEEL_AGAIN_MS : WHEEL_MS);
      expect(wheelAngle(wheel, 0)).toBe(0);
      expect(wheelAngle(wheel, WHEEL_IN_MS)).toBe(0);
      expect(wheelAngle(wheel, landsAt(wheel))).toBeCloseTo(endAngle(wheel), 6);
      expect(wheelAngle(wheel, wheel.ms)).toBeCloseTo(endAngle(wheel), 6);
      expect(endAngle(wheel)).toBeGreaterThan(360 * 2);
      expect(wheel.slices[underPointer(wheel, wheelAngle(wheel, landsAt(wheel)))]).toBe(pick as MinigameId);
      expect(underPointer(wheel, endAngle(wheel))).toBe(wheel.land);
      // Always turning the one way, and slower each step.
      let last = 0;
      let step = Infinity;
      for (let t = WHEEL_IN_MS + 50; t <= landsAt(wheel); t += 50) {
        const a = wheelAngle(wheel, t);
        expect(a).toBeGreaterThanOrEqual(last);
        expect(a - last).toBeLessThanOrEqual(step + 1e-9);
        step = a - last;
        last = a;
      }
    }
  });
});
