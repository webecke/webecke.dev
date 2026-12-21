// Night Shift: the towers made from seeds, and the rules (shared/nightshift/).
import { describe, expect, it } from 'vitest';
import { CAR_SPEED, DOOR_TIME, IDLE, LAMP_FALL, REACH, TICK, carLevel, createGame, filesLeft, hits, step, type Game, type Input } from '../shared/nightshift/game';
import { NIGHTSHIFT_SAVE, emptyRecord, finishRun, mergeRecord, parseRecord } from '../shared/nightshift/save';
import { SHAFT_HALF, WIDTH, filesFor, floorsFor, makeTower, streetReachable, type TowerPlan } from '../shared/nightshift/tower';

/** Runs the game for some seconds with the same buttons held. */
function run(g: Game, seconds: number, input: Partial<Input> = {}) {
  const held = { ...IDLE, ...input };
  for (let i = 0; i < Math.round(seconds / TICK); i++) step(g, held);
}

/** A press: held for a tick, then let go. */
function tap(g: Game, key: keyof Input) {
  step(g, { ...IDLE, [key]: true });
  step(g, IDLE);
}

/** A small hand-made tower: one shaft at x 6 from the roof to the street, a door either side. */
function plan(extra: Partial<TowerPlan> = {}): TowerPlan {
  return {
    tower: 1,
    seed: 7,
    floors: 4,
    shafts: [{ x: 6, top: 0, bottom: 3, start: 0 }],
    doors: [
      { floor: 1, x: 2, file: true },
      { floor: 1, x: 10, file: false },
      { floor: 3, x: 10, file: false },
    ],
    lamps: [{ floor: 1, x: 3.5 }],
    exitX: 0.9,
    startX: 4,
    palette: 0,
    ...extra,
  };
}

/** A game with nothing coming out of doors (spawning far off). */
function quiet(p: TowerPlan = plan()): Game {
  const g = createGame(p, { seed: 1 });
  g.spawnT = 1e9;
  return g;
}

describe('towers', () => {
  it('get taller and hold more blueprints, up to a limit', () => {
    expect(floorsFor(1)).toBe(10);
    expect(floorsFor(5)).toBe(18);
    expect(floorsFor(40)).toBe(26);
    expect(filesFor(1)).toBe(3);
    expect(filesFor(40)).toBe(7);
  });

  it('are the same from the same seed, and differ with another', () => {
    expect(makeTower(3, 1234)).toEqual(makeTower(3, 1234));
    expect(makeTower(3, 1234)).not.toEqual(makeTower(3, 1235));
  });

  it('can always be finished: every floor joined from the roof, the street included', () => {
    for (let seed = 1; seed <= 300; seed++) {
      for (const tower of [1, 2, 4, 8, 12]) {
        const p = makeTower(tower, seed);
        expect(streetReachable(p), `tower ${tower} seed ${seed}`).toBe(true);
        expect(p.shafts[0]!.top).toBe(0);
        expect(p.shafts[0]!.start).toBe(0);
        expect(Math.max(...p.shafts.map((s) => s.bottom))).toBe(p.floors - 1);
      }
    }
  });

  it('keeps doors and lamps out of the shafts, and shafts at one spot from touching', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const p = makeTower(1 + (seed % 10), seed);
      const on = (f: number) => p.shafts.filter((s) => s.top <= f && s.bottom >= f);
      for (const d of p.doors) {
        expect(d.x).toBeGreaterThan(0.5);
        expect(d.x).toBeLessThan(WIDTH - 0.5);
        for (const s of on(d.floor)) expect(Math.abs(s.x - d.x)).toBeGreaterThan(SHAFT_HALF + 0.5);
      }
      for (const l of p.lamps) for (const s of on(l.floor)) expect(Math.abs(s.x - l.x)).toBeGreaterThan(SHAFT_HALF + 0.5);
      for (const a of p.shafts) for (const b of p.shafts) if (a !== b && a.x === b.x) expect(a.bottom < b.top - 1 || b.bottom < a.top - 1).toBe(true);
      // The fox lands on the roof, clear of the first shaft.
      expect(Math.abs(p.startX - p.shafts[0]!.x)).toBeGreaterThanOrEqual(REACH);
    }
  });

  it('puts the blueprints on floors in between, spread out, one door each', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const p = makeTower(4, seed);
      const files = p.doors.filter((d) => d.file);
      expect(files.length).toBe(filesFor(4));
      for (const f of files) {
        expect(f.floor).toBeGreaterThan(0);
        expect(f.floor).toBeLessThan(p.floors - 1);
      }
      expect(new Set(files.map((f) => f.floor)).size).toBe(files.length);
    }
  });

  it('can be played from its seed: the game starts on the roof', () => {
    const g = createGame(makeTower(1, 99));
    expect(g.fox.floor).toBe(0);
    expect(g.lives).toBe(3);
    expect(filesLeft(g)).toBe(3);
  });
});

describe('walking and elevators', () => {
  it('walks, and stops at the walls', () => {
    const g = quiet();
    run(g, 0.5, { left: true });
    expect(g.fox.x).toBeLessThan(4);
    run(g, 5, { left: true });
    expect(g.fox.x).toBeCloseTo(0.3);
    expect(g.fox.facing).toBe(-1);
  });

  it('stops at the edge of a shaft whose car is somewhere else', () => {
    const g = quiet(plan({ shafts: [{ x: 6, top: 0, bottom: 3, start: 3 }], startX: 1 }));
    run(g, 1.3, { right: true });
    expect(carLevel(g.cars[0]!)).toBeNull();
    expect(g.fox.car).toBeNull();
    expect(g.fox.x).toBeCloseTo(6 - REACH);
    expect(g.fox.floor).toBe(0);
  });

  it('calls the car to its floor by standing near, then walks in, and through', () => {
    const g = quiet(plan({ shafts: [{ x: 6, top: 0, bottom: 3, start: 3 }], startX: 1 }));
    run(g, 1.3, { right: true });
    // Waiting by the shaft brings the car up, floor by floor.
    run(g, 3 / CAR_SPEED);
    expect(carLevel(g.cars[0]!)).toBe(0);
    run(g, 0.1, { right: true });
    expect(g.fox.car).toBe(0);
    // A level car is part of the floor: walk on through it.
    run(g, 1, { right: true });
    expect(g.fox.car).toBeNull();
    expect(g.fox.x).toBeGreaterThan(6 + REACH - 0.01);
  });

  it('doesn’t call a car from too far away', () => {
    const g = quiet(plan({ shafts: [{ x: 6, top: 0, bottom: 3, start: 3 }], startX: 1 }));
    run(g, 3);
    expect(g.cars[0]!.pos).toBe(3);
  });

  it('rides down a floor at a time while down is held, and walks out level', () => {
    const g = quiet();
    run(g, 0.45, { right: true });
    expect(g.fox.car).toBe(0);
    run(g, 0.2, { down: true });
    expect(g.cars[0]!.pos).toBeGreaterThan(0);
    expect(g.fox.floor).toBe(g.cars[0]!.pos);
    run(g, 3);
    expect(Number.isInteger(g.fox.floor)).toBe(true);
    const floor = g.fox.floor;
    expect(floor).toBeGreaterThanOrEqual(1);
    run(g, 1, { left: true });
    expect(g.fox.car).toBeNull();
    expect(g.fox.floor).toBe(floor);
    expect(g.fox.x).toBeLessThanOrEqual(6 - REACH);
  });

  it('can’t walk out of a car between floors, or ride past the shaft’s ends', () => {
    const g = quiet();
    run(g, 0.45, { right: true });
    run(g, 0.15, { down: true });
    run(g, 0.05, { left: true });
    expect(g.fox.car).toBe(0);
    expect(Math.abs(g.fox.x - 6)).toBeLessThanOrEqual(SHAFT_HALF);
    run(g, 5, { down: true });
    expect(g.fox.floor).toBe(3);
    run(g, 1, { up: true });
    run(g, 6, { up: true });
    expect(g.fox.floor).toBe(0);
  });
});

describe('blueprints and the street door', () => {
  /** The fox on floor 1 at x, out of the car. */
  function onFloor1(x: number, p = plan()) {
    const g = quiet(p);
    g.fox.floor = 1;
    g.fox.x = x;
    g.cars[0] = { pos: 1, target: 1 };
    return g;
  }

  it('grabs a blueprint by pressing up at its lit door', () => {
    const g = onFloor1(2.2);
    tap(g, 'up');
    expect(g.fox.inDoor).not.toBeNull();
    run(g, DOOR_TIME + 0.1);
    expect(g.fox.inDoor).toBeNull();
    expect(filesLeft(g)).toBe(0);
    expect(g.score).toBe(500);
    expect(g.events).toContainEqual({ kind: 'file', x: 2, floor: 1, left: 0 });
  });

  it('jumps instead at a plain door, or one already emptied', () => {
    const g = onFloor1(10);
    tap(g, 'up');
    expect(g.fox.inDoor).toBeNull();
    expect(g.fox.stance).toBe('jump');
  });

  it('keeps the street door shut until every blueprint is taken', () => {
    const g = quiet();
    g.fox.floor = 3;
    g.fox.x = 1.2;
    g.cars[0] = { pos: 3, target: 3 };
    run(g, 0.5, { left: true });
    expect(g.phase).toBe('play');
    expect(g.events).toContainEqual({ kind: 'locked', left: 1 });
    g.doors[0]!.done = true;
    run(g, 0.1, { left: true });
    expect(g.phase).toBe('cleared');
    expect(g.score).toBeGreaterThanOrEqual(1000);
  });
});

describe('shots', () => {
  it('duck under high shots, jump over low ones', () => {
    expect(hits('high', 'stand')).toBe(true);
    expect(hits('low', 'stand')).toBe(true);
    expect(hits('high', 'duck')).toBe(false);
    expect(hits('low', 'duck')).toBe(true);
    expect(hits('low', 'jump')).toBe(false);
    expect(hits('high', 'jump')).toBe(true);
    expect(hits('top', 'duck')).toBe(false);
  });

  it('a high shot passes over the ducking fox, and hits it standing', () => {
    const g = quiet();
    g.shots.push({ from: 'bot', floor: 0, x: 8, vx: -6, height: 'high' });
    run(g, 1, { down: true });
    expect(g.lives).toBe(3);
    g.shots.push({ from: 'bot', floor: 0, x: 8, vx: -6, height: 'high' });
    run(g, 1);
    expect(g.lives).toBe(2);
    expect(g.phase).toBe('hurt');
  });

  it('knocks down a standing bot with a shot, but a high shot misses a ducking one', () => {
    const g = quiet();
    g.fox.facing = 1;
    g.fox.x = 1;
    g.bots.push({ id: 1, floor: 0, x: 4, facing: -1, out: 0, duck: 5, cool: 99, range: 99, down: 0 });
    tap(g, 'fire');
    run(g, 0.5);
    expect(g.bots[0]!.down).toBe(0);
    step(g, { ...IDLE, down: true, fire: true });
    run(g, 0.5, { down: true });
    expect(g.score).toBe(100);
    expect(g.events.some((e) => e.kind === 'bot-down')).toBe(true);
  });

  it('a jump shot brings a lamp down on a bot, and the lights go out', () => {
    const g = quiet();
    g.fox.floor = 1;
    g.fox.x = 1;
    g.fox.facing = 1;
    g.cars[0] = { pos: 1, target: 1 };
    g.bots.push({ id: 1, floor: 1, x: 3.9, facing: -1, out: 0, duck: 0, cool: 99, range: 99, down: 0 });
    tap(g, 'up');
    expect(g.fox.stance).toBe('jump');
    tap(g, 'fire');
    run(g, 0.3);
    expect(g.lamps[0]!.state).not.toBe('on');
    expect(g.dark).toBeGreaterThan(0);
    run(g, LAMP_FALL + 0.1);
    expect(g.lamps[0]!.state).toBe('gone');
    expect(g.events.some((e) => e.kind === 'bot-down' && e.by === 'lamp')).toBe(true);
  });

  it('ends the run when the last life goes', () => {
    const g = quiet();
    g.lives = 1;
    g.shots.push({ from: 'bot', floor: 0, x: 8, vx: -6, height: 'low' });
    run(g, 3);
    expect(g.phase).toBe('over');
  });

  it('comes back after a hit, safe for a moment', () => {
    const g = quiet();
    g.shots.push({ from: 'bot', floor: 0, x: 8, vx: -6, height: 'low' });
    run(g, 2);
    expect(g.phase).toBe('play');
    expect(g.fox.safe).toBeGreaterThan(0);
    g.shots.push({ from: 'bot', floor: 0, x: 5, vx: -6, height: 'low' });
    run(g, 0.3);
    expect(g.lives).toBe(2);
  });
});

describe('watchbots', () => {
  it('step out of plain doors on the fox’s floor, and shoot', () => {
    const g = createGame(plan(), { seed: 3 });
    g.fox.floor = 3;
    g.fox.x = 4;
    g.cars[0] = { pos: 3, target: 3 };
    let shots = 0;
    for (let i = 0; i < 8 / TICK && g.phase === 'play'; i++) {
      step(g, IDLE);
      shots += g.events.filter((e) => e.kind === 'shoot' && e.from === 'bot').length;
      g.events.length = 0;
    }
    expect(shots).toBeGreaterThan(0);
    expect(g.doors.some((d) => d.floor === 3)).toBe(true);
  });

  it('never come out on the roof', () => {
    const g = createGame(plan({ doors: [{ floor: 0, x: 10, file: false }, ...plan().doors] }), { seed: 3 });
    g.cars[0] = { pos: 3, target: 3 };
    run(g, 10);
    expect(g.bots).toEqual([]);
  });

  it('never come out of a lit door, or right next to the fox', () => {
    const g = createGame(plan(), { seed: 3 });
    g.fox.floor = 1;
    g.fox.x = 9;
    g.cars[0] = { pos: 1, target: 1 };
    g.spawnT = 0;
    run(g, 0.1);
    // The only plain door on floor 1 is at 10, too close; the lit one never sends bots.
    expect(g.bots).toEqual([]);
  });
});

describe('Night Shift’s save', () => {
  it('keeps the best score and the furthest tower, never going backwards', () => {
    const a = finishRun(emptyRecord(), { score: 4200, tower: 2 });
    const b = finishRun(a, { score: 900, tower: 1 });
    expect(b).toEqual({ best: 4200, tower: 2, runs: 2 });
    expect(mergeRecord({ best: 10, tower: 5, runs: 1 }, { best: 20, tower: 2, runs: 4 })).toEqual({ best: 20, tower: 5, runs: 4 });
    expect(NIGHTSHIFT_SAVE.merge).toBe(mergeRecord);
  });

  it('reads back only what makes sense', () => {
    expect(parseRecord(null)).toEqual(emptyRecord());
    expect(parseRecord({ best: -5, tower: 1.5, runs: 'x' })).toEqual(emptyRecord());
    expect(parseRecord({ best: 300, tower: 3, runs: 2, extra: true })).toEqual({ best: 300, tower: 3, runs: 2 });
  });
});
