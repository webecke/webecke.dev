/**
 * Round-Up (shared/quest/minigames/roundup.ts): its maze, how people run in it, its rules, and
 * its balance, played by simple computer players: goats who run from the nearest dog and go
 * for a gate when it's clear, and dogs who chase whoever's nearest or at a gate.
 */
import { describe, expect, it } from 'vitest';
import { LIVE_HZ, liveRandom, type PadInput } from '../shared/quest/kits/live';
import {
  CELL, DX, DY, GUARD, LATE, ROUNDUP_RUN_MS, SAFE, dogSpeed, exits, goatsToPen, holdFor, isOpen, loose, makeMaze, nextCell, roundup, roundupSim, spotOf, stepsFrom, walk, waysOf,
  type Maze, type RoundupState, type Runner,
} from '../shared/quest/minigames/roundup';

const seats = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const begin = (dogs: number, goats: number, seed = 7, at = 0, pen: string[] = []) => roundupSim.create({ a: seats('d', dogs), b: seats('g', goats), seed, hud: { pen, need: goatsToPen(dogs, goats) } }, at);
const run = (s: RoundupState, seconds: number, input: (seat: string) => PadInput | null = () => null) => {
  for (let i = 0; i < Math.round(seconds * LIVE_HZ); i++) roundupSim.step(s, input);
};
/** Puts someone in the middle of a cell. */
const put = (s: RoundupState, seat: string, cell: number) => Object.assign([...s.goats, ...s.dogs].find((r) => r.seat === seat)!, { cell, along: 0, going: false, ...spotOf(s.maze, cell) });
/** A cell far from the pen and from this one. */
const farFrom = (m: Maze, cell: number) => stepsFrom(m, cell).reduce((best, d, i, all) => (d > all[best]! ? i : best), 0);

/** Plays a whole game with computer players. */
function play(dogs: number, goats: number, seed: number, watch?: (s: RoundupState) => void): { winner: 'a' | 'b'; seconds: number; opens: number } {
  const s = begin(dogs, goats, seed);
  const m = s.maze;
  const rand = liveRandom(seed * 7919 + 13);
  const far = m.open.map((o, i) => (o ? stepsFrom(m, i) : []));
  const think = new Map<string, { till: number; dir: number | null; press: boolean }>();
  const presses = new Map<string, number>();
  const nose = (r: Runner) => (r.along > CELL / 2 ? nextCell(m, r.cell, r.dir) : r.cell);
  /** The way from `at` that ends up nearest `to`. */
  const toward = (at: number, to: number) => exits(m, at).sort((p, q) => far[nextCell(m, at, p)]![to]! - far[nextCell(m, at, q)]![to]!)[0]!;
  const decide = (seat: string): { dir: number | null; press: boolean } => {
    const dog = s.dogs.find((d) => d.seat === seat);
    if (dog) {
      const at = nose(dog);
      const up = loose(s);
      if (!up.length) return { dir: null, press: false };
      const others = s.dogs.filter((d) => d !== dog && !d.gone);
      const want = (g: Runner) => {
        const c = nose(g);
        const gate = s.pen.length ? Math.min(...m.gates.map((k) => far[k]![c]!)) : 99;
        // Whoever's near, more so if they're at a gate, less so if the other dog's nearer.
        return far[at]![c]! + (gate < 2 ? -4 : 0) + (others.some((o) => far[nose(o)]![c]! < far[at]![c]!) ? 5 : 0);
      };
      const g = up.sort((p, q) => want(p) - want(q))[0]!;
      const c = nose(g);
      return { dir: at === c ? (dog.cell === g.cell ? g.dir : toward(at, nextCell(m, g.cell, g.dir))) : toward(at, c), press: far[at]![c]! < 4 && rand() < 0.3 };
    }
    const g = s.goats.find((x) => x.seat === seat)!;
    if (g.penned) return { dir: null, press: false };
    const at = nose(g);
    const near = (cell: number) => Math.min(...s.dogs.map((d) => far[nose(d)]![cell]!));
    if (s.pen.length) {
      const gate = m.gates.filter((k) => near(k) > far[at]![k]! + 2).sort((p, q) => far[at]![p]! - far[at]![q]!)[0];
      if (gate !== undefined) return { dir: at === gate ? null : toward(at, gate), press: false };
    }
    if (near(at) > 6) return { dir: rand() < 0.5 ? exits(m, at)[Math.floor(rand() * exits(m, at).length)]! : null, press: false };
    const scored = exits(m, at).map((d) => ({ d, n: near(nextCell(m, at, d)) + rand() * 1.6 })).sort((p, q) => q.n - p.n);
    return { dir: scored[0]!.d, press: near(at) < 3 && rand() < 0.4 };
  };
  const input = (seat: string): PadInput => {
    let t = think.get(seat);
    // People look again a few times a second.
    if (!t || s.at >= t.till) {
      t = { till: s.at + 9 + Math.floor(rand() * 9), ...decide(seat) };
      think.set(seat, t);
      if (t.press) presses.set(seat, (presses.get(seat) ?? 0) + 1);
    }
    return { x: t.dir === null ? 0 : DX[t.dir]!, y: t.dir === null ? 0 : DY[t.dir]!, n: presses.get(seat) ?? 0 };
  };
  let opens = 0;
  for (;;) {
    const winner = roundupSim.winner(s);
    if (winner) return { winner, seconds: s.at / LIVE_HZ, opens };
    roundupSim.step(s, input);
    opens += s.did.opens;
    watch?.(s);
  }
}

/** Whether a runner is on a path: in a cell's middle, or on the way through a gap. */
const onPath = (m: Maze, r: Runner) => {
  const c = spotOf(m, r.cell);
  return !!m.open[r.cell] && r.along >= 0 && r.along < CELL && (r.along === 0 || isOpen(m, r.cell, r.dir)) && Math.abs(c.x + DX[r.dir]! * r.along - r.x) < 1e-6 && Math.abs(c.y + DY[r.dir]! * r.along - r.y) < 1e-6;
};

describe('the maze', () => {
  it.each([2, 5, 9, 23])('for %i goats joins up everywhere, has no dead ends, and goes all round the pen', (goats) => {
    for (let seed = 1; seed <= 40; seed++) {
      const m = makeMaze(goats, liveRandom(seed));
      const far = stepsFrom(m, m.gates[0]);
      m.open.forEach((o, i) => {
        const [x, y] = [i % m.w, Math.floor(i / m.w)];
        const pen = x >= m.pen.x && x < m.pen.x + m.pen.w && y >= m.pen.y && y < m.pen.y + m.pen.h;
        if (pen) return void expect(o).toBe(0);
        expect(far[i]).toBeGreaterThanOrEqual(0);
        expect(exits(m, i).length).toBeGreaterThanOrEqual(2);
        for (const d of exits(m, i)) {
          expect(x + DX[d]! >= 0 && x + DX[d]! < m.w && y + DY[d]! >= 0 && y + DY[d]! < m.h).toBe(true);
          expect(isOpen(m, nextCell(m, i, d), (d + 2) % 4)).toBe(true);
        }
      });
      // From gate to gate over the top of the pen.
      expect(far[m.gates[1]]).toBe(m.pen.w + 3);
    }
  });

  it('comes from the seed, and is bigger for more goats', () => {
    expect(makeMaze(5, liveRandom(3))).toEqual(makeMaze(5, liveRandom(3)));
    expect(makeMaze(5, liveRandom(3))).not.toEqual(makeMaze(5, liveRandom(4)));
    expect(makeMaze(20, liveRandom(1)).open.length).toBeGreaterThan(makeMaze(3, liveRandom(1)).open.length);
  });
});

describe('running', () => {
  // 0 1 2
  // 3 4 5   with ways 0-1-2, 1-4, 2-5, 4-5
  const m: Maze = { w: 3, h: 2, open: [1, 1 | 2 | 4, 2 | 4, 0, 1 | 8, 4 | 8], pen: { x: 0, y: 1, w: 1, h: 1 }, gates: [0, 0] };
  const at = (cell: number, along = 0, dir = 0): Runner => ({ seat: 'x', cell, dir, along, going: along > 0, ...spotOf(m, cell), face: 1, sprint: 0, rest: 0, slow: 0, heard: 0, gone: false });

  it('hears which way a stick is pushed, and the other way when it’s pushed that way much too', () => {
    expect(waysOf(null)).toEqual([]);
    expect(waysOf({ x: 0.1, y: 0.1 })).toEqual([]);
    expect(waysOf({ x: 1, y: 0.2 })).toEqual([0]);
    expect(waysOf({ x: -0.8, y: 0.6 })).toEqual([2, 1]);
    expect(waysOf({ x: 0.5, y: -0.8 })).toEqual([3, 0]);
  });

  it('takes a gap it’s been pushing for since before it got there', () => {
    const r = at(0, 4);
    walk(m, r, { x: 0, y: 1 }, 4);
    expect(r).toMatchObject({ cell: 0, dir: 0, along: 8 });
    walk(m, r, { x: 0, y: 1 }, 5);
    expect(r).toMatchObject({ cell: 1, dir: 1, along: 3 });
  });

  it('goes round a bend when it’s pushed into it, turns back at once, and stops when let go', () => {
    const r = at(1, 5);
    walk(m, r, { x: 1, y: 0 }, 8);
    expect(r).toMatchObject({ cell: 2, dir: 1, along: 3 });
    walk(m, r, { x: 0, y: -1 }, 2);
    expect(r).toMatchObject({ cell: 5, dir: 3, along: 9 });
    walk(m, r, null, 5);
    expect(r).toMatchObject({ along: 9, going: false });
  });

  it('takes a gap it’s pushed for just after passing it, going back to it', () => {
    const r = at(1, LATE - 1);
    walk(m, r, { x: 0, y: 1 }, 1);
    expect(r).toMatchObject({ cell: 1, dir: 1, along: 1 });
    // Too far past: on to the next gap that way.
    const q = at(1, LATE + 1);
    walk(m, q, { x: 0, y: 1 }, 7);
    expect(q).toMatchObject({ cell: 2, dir: 1 });
  });

  it('takes the next gap after a quick flick toward it, though the stick’s gone back', () => {
    const r = { ...at(0, 2), wish: 1 };
    walk(m, r, { x: 1, y: 0 }, 9);
    expect(r).toMatchObject({ cell: 1, dir: 1, along: 1, wish: null });
    const q = at(0, 2);
    walk(m, q, { x: 1, y: 0 }, 9);
    expect(q).toMatchObject({ cell: 1, dir: 0, along: 1 });
  });

  it('stands at a wall it’s pushed into from a standstill, and from between cells finds the gap behind it', () => {
    const r = at(0);
    walk(m, r, { x: 0, y: -1 }, 5);
    expect(r).toMatchObject({ cell: 0, along: 0, going: false });
    const q = { ...at(1, 3), going: false };
    walk(m, q, { x: 0, y: 1 }, 5);
    expect(q).toMatchObject({ cell: 1, dir: 1, along: 2 });
  });
});

describe('the rules', () => {
  it('starts everyone on a path, the goats well away from the dogs, and keeps who’s penned already', () => {
    for (const [dogs, goats] of [[1, 2], [2, 6], [3, 21], [6, 18]] as const) {
      const s = begin(dogs, goats, 5, 900, ['g1']);
      expect(roundupSim.hud(s).pen).toEqual(['g1']);
      expect(loose(s)).toHaveLength(goats - 1);
      expect(new Set([...s.goats, ...s.dogs].map((r) => r.cell)).size).toBe(goats + dogs);
      for (const r of [...s.goats, ...s.dogs]) expect(onPath(s.maze, r)).toBe(true);
      for (const g of s.goats) for (const d of s.dogs) expect(stepsFrom(s.maze, d.cell)[g.cell]).toBeGreaterThan(1);
    }
  });

  it('pens a goat a dog touches, but nobody in the first moment', () => {
    const s = begin(1, 3);
    const cell = farFrom(s.maze, s.maze.gates[0]);
    put(s, 'g0', cell);
    put(s, 'd0', cell);
    run(s, SAFE - 0.1);
    expect(s.pen).toEqual([]);
    run(s, 0.2);
    expect(s.pen).toEqual(['g0']);
    expect(roundupSim.winner(s)).toBeNull();
  });

  it('opens for a goat who stands at a gate, not one who runs by, and those let out can’t be caught at once', () => {
    const hold = holdFor(1, 4);
    for (const gate of [0, 1]) {
      const s = begin(1, 4, 7, 0, ['g1', 'g2']);
      put(s, 'd0', farFrom(s.maze, s.maze.gates[gate]!));
      put(s, 'g0', s.maze.gates[gate]!);
      run(s, hold - 0.1);
      expect(s.pen).toHaveLength(2);
      put(s, 'g0', nextCell(s.maze, s.maze.gates[gate]!, 1));
      run(s, hold);
      expect(s.pen).toHaveLength(2);
      put(s, 'g0', s.maze.gates[gate]!);
      run(s, hold + 0.1);
      expect(s.pen).toEqual([]);
      expect(loose(s)).toHaveLength(4);
      put(s, 'd0', s.maze.gates[0]);
      run(s, SAFE - 0.3);
      expect(s.pen.filter((k) => k !== 'g0')).toEqual([]);
      run(s, 0.6);
      expect(s.pen.length).toBeGreaterThan(0);
    }
  });

  it('won’t give way while a dog is close by', () => {
    const hold = holdFor(1, 4);
    const s = begin(1, 4, 7, 0, ['g1', 'g2']);
    const gate = s.maze.gates[0]!;
    put(s, 'g0', gate);
    // Find a cell close to the gate, but not on it.
    const near = s.maze.open.findIndex((o, i) => o && i !== gate && Math.hypot(spotOf(s.maze, i).x - spotOf(s.maze, gate).x, spotOf(s.maze, i).y - spotOf(s.maze, gate).y) <= GUARD && Math.hypot(spotOf(s.maze, i).x - spotOf(s.maze, gate).x, spotOf(s.maze, i).y - spotOf(s.maze, gate).y) > CELL);
    put(s, 'd0', near);
    run(s, SAFE + hold + 1);
    expect(s.pen).toEqual(expect.arrayContaining(['g1', 'g2']));
    put(s, 'd0', farFrom(s.maze, gate));
    run(s, hold + 0.1);
    expect(s.pen).toEqual([]);
  });

  it('sprints once a press, then has to wait', () => {
    const s = begin(1, 3);
    const press = (n: number) => (seat: string) => (seat === 'g0' ? { x: 0, y: 0, n } : null);
    run(s, 0.1, press(1));
    expect(s.goats[0]!.sprint).toBeGreaterThan(0);
    run(s, 1, press(2));
    expect(s.goats[0]!.sprint).toBe(0);
    run(s, 5, press(2));
    expect(s.goats[0]!.sprint).toBe(0);
    roundupSim.step(s, press(3));
    expect(s.goats[0]!.sprint).toBeGreaterThan(0);
  });

  it('is the dogs’ once enough are penned at once, and the goats’ at time', () => {
    expect([[1, 2], [1, 3], [1, 4], [1, 7], [2, 4], [2, 6], [3, 21]].map(([d, g]) => goatsToPen(d!, g!))).toEqual([2, 3, 3, 4, 4, 5, 12]);
    expect(roundupSim.winner(begin(1, 4, 7, 0, ['g0', 'g1']))).toBeNull();
    expect(roundupSim.winner(begin(1, 4, 7, 0, ['g0', 'g1', 'g2']))).toBe('a');
    expect(roundupSim.winner(begin(1, 4, 7, (ROUNDUP_RUN_MS / 1000) * LIVE_HZ, ['g0']))).toBe('b');
    expect(roundup.runsOn).toBe('tv');
    expect(dogSpeed(1, 7)).toBeGreaterThan(dogSpeed(2, 7));
    expect(holdFor(1, 7)).toBeGreaterThan(holdFor(1, 3));
  });

  it('carries on when someone leaves', () => {
    const s = begin(2, 5, 7, 0, ['g0', 'g1', 'g2']);
    expect(s.need).toBe(5);
    roundupSim.drop(s, 'g0');
    // One of the penned goes: nobody's nearer to winning, and never more needed than there are.
    expect(roundupSim.hud(s)).toEqual({ pen: ['g1', 'g2'], need: 4, herd: 5 });
    expect(roundupSim.winner(s)).toBeNull();
    roundupSim.drop(s, 'd0');
    expect(roundupSim.winner(s)).toBeNull();
    roundupSim.drop(s, 'd1');
    expect(roundupSim.winner(s)).toBe('b');
  });

  it('a TV that opens mid-game has the same maze, and is put right by the one running it', () => {
    const lead = begin(1, 5);
    run(lead, 6, (seat) => ({ x: seat === 'd0' ? 1 : -1, y: seat < 'g2' ? 0.6 : -0.6, n: 0 }));
    lead.pen = ['g3'];
    lead.goats[3]!.penned = true;
    const late = begin(1, 5, 7, lead.at);
    expect(late.maze).toEqual(lead.maze);
    roundupSim.sync!(late, roundupSim.hud(lead));
    expect(late.pen).toEqual(['g3']);
    expect(roundupSim.place!(late, roundupSim.spots!(lead))).toBe(true);
    for (const [i, r] of [...lead.goats, ...lead.dogs].entries()) {
      const o = [...late.goats, ...late.dogs][i]!;
      expect(Math.hypot(o.x - r.x, o.y - r.y)).toBeLessThanOrEqual(7);
      expect(onPath(late.maze, o)).toBe(true);
    }
    expect(roundupSim.place!(late, [1, 2])).toBe(false);
    // Let out there, let out here.
    roundupSim.sync!(late, { pen: [], need: 4 });
    expect(loose(late)).toHaveLength(5);
    expect(late.maze.gates).toContain(late.goats[3]!.cell);
  });

  it('has the same maze on a TV that opens after someone left', () => {
    const start = { a: ['d0'], b: ['g0', 'g1', 'g2', 'g3', 'g4'], seed: 7 };
    const lead = roundupSim.create({ ...start, hud: { pen: [], need: 3, herd: 5 } }, 0);
    roundupSim.drop(lead, 'g4');
    const late = roundupSim.create({ ...start, b: start.b.slice(0, 4), hud: roundupSim.hud(lead) }, 300);
    expect(late.maze).toEqual(lead.maze);
  });

  it('takes the TV’s word only when it makes sense', () => {
    const c = { now: new Date(0), rand: () => 0.5 };
    const d = roundup.start(['d', 'x', 'y'].map((key) => ({ key, name: key, picture: null })), c, { shape: 'few', a: ['d'], b: ['x', 'y'] });
    const later = { ...c, now: new Date(10_000) };
    for (const hud of [null, 'x', {}, { pen: ['x'], herd: 2 }, { pen: 'x', need: 2, herd: 2 }, { pen: [1], need: 2, herd: 2 }, { pen: [], need: 0, herd: 2 }, { pen: [], need: 1.5, herd: 2 }, { pen: [], need: 2 }, { pen: [], need: 2, herd: 1 }, { pen: [], need: 2, herd: 25 }]) expect(roundup.runner!(d, { t: 'hud', hud }, later)).toHaveProperty('error');
    expect(roundup.runner!(d, { t: 'hud', hud: { pen: ['x', 'x', 'd', 'nobody'], need: 9, herd: 2, more: 1 } }, later)).toMatchObject({ data: { hud: { pen: ['x'], need: 2, herd: 2 } } });
  });

  it('plays the same from the same seed, with everyone always on a path', () => {
    const watch = (s: RoundupState) => {
      for (const r of [...s.goats, ...s.dogs]) if (!onPath(s.maze, r)) throw new Error(`${r.seat} is in a hedge`);
    };
    expect(play(2, 6, 11, watch)).toEqual(play(2, 6, 11, watch));
  });
});

describe('the odds', () => {
  const GAMES = 150;
  it.each([[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [2, 10], [3, 9], [3, 21], [6, 18]])(
    '%i dogs against %i goats come out near even, inside a minute',
    (dogs, goats) => {
      let [wins, opens, seconds] = [0, 0, 0];
      for (let seed = 1; seed <= GAMES; seed++) {
        const r = play(dogs, goats, seed);
        if (r.winner === 'b') wins++;
        opens += r.opens;
        seconds += r.seconds;
        expect(r.seconds).toBeLessThanOrEqual(ROUNDUP_RUN_MS / 1000);
      }
      if (process.env.ODDS) process.stdout.write(`${dogs} v ${goats}: goats win ${Math.round((wins / GAMES) * 100)}%, ${(opens / GAMES).toFixed(1)} rescues, ${Math.round(seconds / GAMES)} s\n`);
      // Aimed at the middle; the few games here, and computer goats, give or take some.
      expect(wins / GAMES).toBeGreaterThanOrEqual(0.28);
      expect(wins / GAMES).toBeLessThanOrEqual(0.7);
    },
    60_000,
  );
});
