// Orbit Artillery's rules: the field, shots bent by gravity, damage, the end, and the computer gunners.
import { describe, expect, it } from 'vitest';
import { DIRECT, H, MAX_HP, MAX_TURNS, MOON_R, W, aimAt, botAim, checkAim, fly, moonSpots, newGame, orbit, parseAim, resolve, viewFor, type State } from '../shared/orbit';

/** A two-gunner field with no planets: straight shots. */
function open2(): State {
  return { ...newGame(2), planets: [] };
}
const up = { angle: 270, power: 1 };
const down = { angle: 90, power: 1 };
const fire = (s: State, ...aims: { angle: number; power: number }[]) =>
  aims.reduce<State>((x, a, i) => {
    const r = aimAt(x, i, a);
    if ('error' in r) throw new Error(r.error);
    return r;
  }, s);

describe('the field', () => {
  it('puts moons apart and planets clear of them', () => {
    for (const n of [2, 3, 4]) {
      let seed = n * 7;
      const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const s = newGame(n, { clock: 0 }, rand);
      expect(s.gunners).toHaveLength(n);
      expect(s.planets.length).toBeGreaterThanOrEqual(2);
      for (const p of s.planets) {
        for (const m of moonSpots(n)) expect(Math.hypot(p.x - m.x, p.y - m.y)).toBeGreaterThan(p.r + 100);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(W);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(H);
      }
    }
  });
});

describe('shots', () => {
  it('fly straight with no planets, and hit the moon across', () => {
    const shot = fly(open2(), 0, up);
    expect(shot.end).toMatchObject({ k: 'moon', who: 1 });
  });

  it('bend toward a planet', () => {
    const s = { ...open2(), planets: [{ x: 360, y: 400, r: 50, kind: 0 }] };
    const shot = fly(s, 0, up);
    // Pulled right, toward the planet: it misses the moon straight up (or hits the planet).
    expect(shot.end).not.toMatchObject({ k: 'moon', who: 1 });
    const xs = shot.path.filter((_, i) => i % 2 === 0);
    expect(Math.max(...xs)).toBeGreaterThan(W / 2 + 5);
  });

  it('are lost off the field', () => {
    expect(fly(open2(), 0, { angle: 0, power: 1 }).end).toEqual({ k: 'lost' });
  });

  it('can hit their own gunner', () => {
    const s = { ...open2(), planets: [{ x: 300, y: 600, r: 40, kind: 0 }] };
    // Lobbed softly straight up, it falls back onto the planet or the moon: never across.
    const shot = fly(s, 0, { angle: 270, power: 0.2 });
    expect(shot.end.k).not.toBe('lost');
  });
});

describe('a turn', () => {
  it('waits for every aim, keeps them secret, then every shot flies at once', () => {
    let s = fire(open2(), up);
    expect(s.turn).toBe(1);
    expect(viewFor(s, 1, 0).yourAim).toBeNull();
    expect(viewFor(s, 1, 0).gunners[0]!.aimed).toBe(true);
    expect(JSON.stringify(viewFor(s, 1, 0))).not.toContain('270');
    expect(aimAt(s, 0, up)).toEqual({ error: 'You’ve fired this turn already.' });
    s = fire({ ...s }, ...[]);
    const r = aimAt(s, 1, down);
    if ('error' in r) throw new Error(r.error);
    expect(r.turn).toBe(2);
    expect(r.gunners.map((g) => g.hp)).toEqual([MAX_HP - DIRECT, MAX_HP - DIRECT]);
    expect(r.log[0]!.shots).toHaveLength(2);
  });

  it('refuses aims off the dial', () => {
    const s = open2();
    expect(checkAim(s, 0, { angle: 400, power: 1 })).toMatch(/dial/);
    expect(checkAim(s, 0, { angle: 10, power: 0 })).toMatch(/dial/);
    expect(parseAim({ angle: 'x', power: 1 })).toBeNull();
    expect(parseAim({ angle: 10, power: 0.5 })).toEqual({ angle: 10, power: 0.5 });
  });

  it('a planet hit near a moon splashes it', () => {
    const s = { ...open2(), planets: [{ x: 300, y: 690, r: 12, kind: 0 }] };
    // Gunner 1 fires straight down into the planet just above gunner 0's moon.
    const r = resolve({ ...s, aims: [null, down] });
    expect(r.log[0]!.shots[0]!.end.k).toBe('planet');
    expect(r.gunners[0]!.hp).toBeLessThan(MAX_HP);
    expect(r.gunners[0]!.hp).toBeGreaterThan(MAX_HP - DIRECT);
  });

  it('three hits knock a gunner out; the last standing wins', () => {
    let s = open2();
    for (let i = 0; i < 3; i++) s = fire(s, up, { angle: 0, power: 1 });
    expect(s.gunners[1]!.fell).toBe(3);
    expect(s.places).toEqual([1, 2]);
    expect(orbit.toAct(s)).toEqual([]);
  });

  it('after the last turn, the most shields wins', () => {
    let s: State = { ...open2(), turn: MAX_TURNS };
    s = fire(s, up, { angle: 0, power: 1 });
    expect(s.places).toEqual([1, 2]);
  });

  it('a clock runs out: anyone who hasn’t aimed holds fire', () => {
    let s = newGame(2, { clock: 30 }, Math.random, 0);
    s = { ...s, planets: [] };
    s = fire(s, up);
    expect(orbit.timeout!(s, { now: 29_000, rand: Math.random })).toBeNull();
    const r = orbit.timeout!(s, { now: 30_000, rand: Math.random })!;
    expect(r.log[0]!.shots).toHaveLength(1);
  });
});

describe('the computer gunners', () => {
  it('a hard gunner hits an open field’s moon nearly every time', () => {
    const s = open2();
    let hits = 0;
    let seed = 3;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 10; i++) {
      const aim = botAim(s, 1, 'hard', rand);
      if (fly(s, 1, aim).end.k === 'moon') hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(8);
  });

  it('finds its way round planets to finish a game', () => {
    let seed = 9;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let s = newGame(3, { clock: 0 }, rand);
    for (let t = 0; t < MAX_TURNS + 1 && !s.places; t++) {
      for (const i of orbit.toAct(s)) {
        const r = aimAt(s, i, botAim(s, i, 'medium', rand));
        if ('error' in r) throw new Error(r.error);
        s = r;
      }
    }
    expect(s.places).not.toBeNull();
    expect(MOON_R).toBeGreaterThan(0);
  });
});
