// Goat Sumo's rules: winding up and charging, bumping, the shrinking ring, clovers, rounds and the match, and the computer goat.
import { describe, expect, it } from 'vitest';
import { COUNTDOWN, DASH_MAX, GOAT_R, RING_END, RING_START, SHRINK_AFTER, SHRINK_FOR, TO_WIN, botHolds, newMatch, ringAt, step, turn, type SumoState } from '../shared/sumo';

const DT = 1 / 60;
const none: [boolean, boolean] = [false, false];

function run(s: SumoState, seconds: number, held: [boolean, boolean] = none): SumoState {
  for (let t = 0; t < seconds; t += DT) step(s, DT, held);
  return s;
}

/** A match past its countdown. */
function fighting(seed = 1): SumoState {
  const s = newMatch(seed);
  run(s, COUNTDOWN + DT);
  expect(s.phase).toBe('fight');
  return s;
}

describe('a round', () => {
  it('counts down, then the fight starts', () => {
    const s = newMatch(1);
    run(s, COUNTDOWN - 0.1, [true, true]);
    expect(s.phase).toBe('countdown');
    // Holding during the countdown does nothing.
    expect(s.goats[0].charge).toBe(0);
    run(s, 0.2);
    expect(s.phase).toBe('fight');
  });

  it('holding stops the arrow and winds up; letting go charges where it points', () => {
    const s = fighting();
    const g = s.goats[0];
    g.aim = 0;
    run(s, 0.5, [true, false]);
    expect(g.aim).toBe(0);
    expect(g.charge).toBeGreaterThan(0.5);
    run(s, 0.5, [true, false]);
    expect(g.charge).toBe(1);
    step(s, DT, none);
    expect(s.events).toContainEqual({ k: 'dash', goat: 0, power: 1 });
    expect(g.vx).toBeGreaterThan(DASH_MAX * 0.95);
    expect(Math.abs(g.vy)).toBeLessThan(1);
    // The arrow turns the other way after a charge.
    const spin = g.spin;
    expect(spin).toBe(-1);
  });

  it('the arrow keeps turning while nobody holds', () => {
    const s = fighting();
    const before = s.goats[1].aim;
    run(s, 0.3);
    expect(Math.abs(turn(before, s.goats[1].aim))).toBeGreaterThan(0.5);
  });

  it('goats bounce off each other, and a heavy goat shoves harder', () => {
    const s = fighting();
    const [a, b] = s.goats;
    Object.assign(a, { x: -20, y: 0, vx: 100, vy: 0 });
    Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0 });
    run(s, 0.1);
    expect(b.vx).toBeGreaterThan(a.vx);
    const light = b.vx;
    const h = fighting();
    Object.assign(h.goats[0], { x: -20, y: 0, vx: 100, vy: 0, heavy: 5 });
    Object.assign(h.goats[1], { x: 0, y: 0, vx: 0, vy: 0 });
    run(h, 0.1);
    expect(h.goats[1].vx).toBeGreaterThan(light);
  });

  it('a goat out of the ring loses the round, and the next round starts fresh', () => {
    const s = fighting();
    Object.assign(s.goats[1], { x: 0, y: -RING_START + 2, vx: 0, vy: -200 });
    run(s, 0.1);
    expect(s.phase).toBe('point');
    expect(s.scores).toEqual([1, 0]);
    expect(s.lastWinner).toBe(0);
    run(s, 2.1);
    expect(s.phase).toBe('countdown');
    expect(s.round).toBe(2);
    expect(s.goats[1].out).toBe(false);
  });

  it('both out at once: nobody scores', () => {
    const s = fighting();
    Object.assign(s.goats[0], { x: RING_START - 1, y: 0, vx: 200, vy: 0 });
    Object.assign(s.goats[1], { x: -RING_START + 1, y: 0, vx: -200, vy: 0 });
    run(s, 0.05);
    expect(s.scores).toEqual([0, 0]);
    expect(s.lastWinner).toBeNull();
  });

  it('the first to 3 rounds wins the match', () => {
    const s = fighting();
    for (let r = 0; r < TO_WIN; r++) {
      if (s.phase === 'countdown') run(s, COUNTDOWN + DT);
      Object.assign(s.goats[1], { x: 0, y: -RING_START + 1, vy: -300 });
      run(s, 0.05);
      if (r < TO_WIN - 1) run(s, 2.1);
    }
    expect(s.winner).toBe(0);
    run(s, 2.1);
    expect(s.phase).toBe('over');
  });

  it('the ring shrinks after a few seconds, down to its smallest', () => {
    expect(ringAt(0)).toBe(RING_START);
    expect(ringAt(SHRINK_AFTER)).toBe(RING_START);
    expect(ringAt(SHRINK_AFTER + SHRINK_FOR / 2)).toBeCloseTo((RING_START + RING_END) / 2);
    expect(ringAt(999)).toBe(RING_END);
  });

  it('a clover sprouts, and the goat that eats it turns heavy', () => {
    const s = fighting(3);
    run(s, 7.1);
    expect(s.clover).not.toBeNull();
    Object.assign(s.goats[0], { x: s.clover!.x, y: s.clover!.y, vx: 0, vy: 0 });
    step(s, DT, none);
    expect(s.events).toContainEqual({ k: 'clover', goat: 0 });
    expect(s.goats[0].heavy).toBeGreaterThan(5);
  });
});

describe('the computer goat', () => {
  it('waits until its arrow points the way it wants', () => {
    const s = fighting();
    const [a, b] = s.goats;
    Object.assign(a, { x: 0, y: 40, aim: -Math.PI / 2 });
    Object.assign(b, { x: 0, y: -40, aim: -Math.PI / 2 });
    // b points away from a: it doesn't go.
    for (let i = 0; i < 50; i++) expect(botHolds(s, 1, 'hard', () => 0)).toBe(false);
    b.aim = Math.PI / 2;
    expect(botHolds(s, 1, 'hard', () => 0)).toBe(true);
  });

  it('heads back in when it’s near the edge', () => {
    const s = fighting();
    Object.assign(s.goats[1], { x: RING_START - GOAT_R * 2, y: 0, vx: 0, vy: 0, aim: Math.PI });
    expect(botHolds(s, 1, 'medium', () => 0)).toBe(true);
    s.goats[1].aim = 0;
    expect(botHolds(s, 1, 'medium', () => 0)).toBe(false);
  });

  it('a hard goat beats one that never moves', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = newMatch(seed);
      let r = seed;
      const rand = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let t = 0; t < 400 && s.phase !== 'over'; t += DT) step(s, DT, [false, botHolds(s, 1, 'hard', rand)]);
      if (s.winner === 1) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  });
});
