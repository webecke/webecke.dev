// Goat Royale: the brawl (running, charging, rams, falls, the end) and the computer goats. In a party room: tests/party-royale.test.ts.
import { describe, expect, it } from 'vitest';
import { COUNTDOWN, IDLE, ISLAND_START, LIVES, TIME_LIMIT, botInput, newBrain, newRoyale, step, type Input, type RoyaleState } from '../shared/royale';

const DT = 1 / 120;
/** Runs the brawl for `secs` with these inputs (a function of time, or fixed). */
function run(s: RoyaleState, secs: number, inputs: Input[] | ((t: number) => Input[])) {
  const events: RoyaleState['events'] = [];
  for (let t = 0; t < secs; t += DT) {
    s.events = [];
    step(s, typeof inputs === 'function' ? inputs(t) : inputs, DT);
    events.push(...s.events);
  }
  return events;
}
/** A fight already going, with nothing in the way. */
function fight(goats = 2): RoyaleState {
  const s = newRoyale(goats, 7);
  s.rocks = [];
  s.cloverIn = 999;
  run(s, COUNTDOWN + DT, []);
  return s;
}
const place = (s: RoyaleState, i: number, x: number, y: number, face = 0) => Object.assign(s.goats[i]!, { x, y, face, vx: 0, vy: 0 });

describe('the brawl', () => {
  it('counts down, then lets goats run where their sticks point', () => {
    const s = newRoyale(2, 1);
    const x0 = s.goats[0]!.x;
    run(s, 1, [{ x: 1, y: 0, b: false }, IDLE]);
    expect(s.goats[0]!.x).toBe(x0);
    run(s, COUNTDOWN, []);
    expect(s.phase).toBe('fight');
    run(s, 0.5, [{ x: 1, y: 0, b: false }, IDLE]);
    expect(s.goats[0]!.x).toBeGreaterThan(x0 + 30);
  });

  it('winds up while the button is held and charges on letting go, harder the longer', () => {
    const dist = (hold: number) => {
      const s = fight();
      place(s, 0, -60, 0, 0);
      place(s, 1, 0, 100);
      run(s, hold, [{ x: 0, y: 0, b: true }, IDLE]);
      const events = run(s, 0.8, [IDLE, IDLE]);
      expect(events.some((e) => e.k === 'dash')).toBe(true);
      return s.goats[0]!.x + 60;
    };
    expect(dist(0.7)).toBeGreaterThan(dist(0.1) + 30);
  });

  it('sends a rammed goat flying, further the dizzier it is, and credits the knock-out', () => {
    const fly = (daze: number) => {
      const s = fight();
      place(s, 0, -40, 0, 0);
      place(s, 1, -10, 0);
      s.goats[1]!.daze = daze;
      run(s, 0.5, [{ x: 0, y: 0, b: true }, IDLE]);
      const events = run(s, 1.2, [IDLE, IDLE]);
      expect(events.find((e) => e.k === 'hit')).toMatchObject({ goat: 1, by: 0 });
      return { s, events };
    };
    const calm = fly(0);
    const dizzy = fly(120);
    expect(calm.s.goats[1]!.fall).toBeNull();
    expect(calm.s.goats[1]!.daze).toBeGreaterThan(0);
    expect(dizzy.events.find((e) => e.k === 'fall')).toEqual({ k: 'fall', goat: 1, by: 0 });
    expect(dizzy.s.goats[1]!.lives).toBe(LIVES - 1);
    expect(dizzy.s.goats[0]!.kos).toBe(1);
  });

  it('brings a fallen goat back in the middle, clear-headed and safe for a moment', () => {
    const s = fight();
    place(s, 1, ISLAND_START + 5, 0);
    s.goats[1]!.daze = 80;
    const events = run(s, 3, [IDLE, IDLE]);
    expect(events.filter((e) => e.k === 'fall')).toEqual([{ k: 'fall', goat: 1, by: null }]);
    expect(events.some((e) => e.k === 'back')).toBe(true);
    const g = s.goats[1]!;
    expect(g.fall).toBeNull();
    expect(Math.hypot(g.x, g.y)).toBeLessThan(ISLAND_START * 0.4);
    expect(g.daze).toBe(0);
  });

  it('bonks a goat that charges into a rock', () => {
    const s = fight();
    s.rocks = [{ x: 0, y: 0, r: 12 }];
    place(s, 0, -50, 0, 0);
    run(s, 0.4, [{ x: 0, y: 0, b: true }, IDLE]);
    const events = run(s, 0.6, [IDLE, IDLE]);
    expect(events).toContainEqual({ k: 'bonk', goat: 0 });
  });

  it('crumbles the island, and ends with the last goat standing first', () => {
    const s = fight(3);
    run(s, 50, []);
    expect(s.island).toBeLessThan(ISLAND_START);
    s.goats[1]!.lives = 0;
    s.goats[2]!.lives = 1;
    place(s, 2, 200, 0);
    run(s, 1.5, []);
    expect(s.phase).toBe('over');
    expect(s.places).toEqual([1, 3, 2]);
  });

  it('ends at the time limit: most lives, then most knock-outs', () => {
    const s = fight(3);
    s.goats[0]!.lives = 2;
    s.goats[1]!.kos = 2;
    s.goats[2]!.kos = 1;
    s.t = TIME_LIMIT - DT / 2;
    run(s, DT * 2, []);
    expect(s.places).toEqual([3, 1, 2]);
  });
});

describe('the computer goats', () => {
  it('finish a brawl, and hard beats easy', () => {
    let hard = 0;
    for (let g = 0; g < 10; g++) {
      const s = newRoyale(2, g + 1);
      const brains = [newBrain(g % 2 ? 'hard' : 'easy', g), newBrain(g % 2 ? 'easy' : 'hard', g + 50)];
      for (let t = 0; t < 200 && s.phase !== 'over'; t += DT) step(s, brains.map((b, i) => botInput(s, i, b, DT)), DT);
      expect(s.phase).toBe('over');
      if (s.places![g % 2 ? 0 : 1] === 1) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(8);
  });
});
