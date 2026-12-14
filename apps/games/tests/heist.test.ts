// Heist Night's rules: the museum, what each role sees, a round, winning and losing together, and the computer crewmates.
import { describe, expect, it } from 'vitest';
import { COLS, CRACK, MAX_ROUNDS, ROLES, ROWS, botPlan, cellOf, checkPlan, distances, heist, newGame, parsePlan, plan, viewFor, type Role, type State } from '../shared/heist';

const seeded = (n: number) => {
  let x = n;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
};
const C = cellOf;
const exit = C(3, 8);

/** An empty museum (no walls, guards, cameras or plates) with the crew at the door; add what a test needs. */
function museum(roles: Role[][], extra: Partial<State> = {}): State {
  return {
    ...newGame(roles.length, { clock: 0 }, seeded(1)),
    walls: [],
    guards: [],
    cameras: [],
    plates: [],
    sprung: [],
    vault: C(3, 0),
    roles,
    crew: roles.map(() => ({ cell: exit, out: false })),
    plans: roles.map(() => null),
    ...extra,
  };
}
const go = (s: State, seat: number, to: number, ping: { cell: number; kind: 'danger' | 'go' } | null = null) => {
  const r = plan(s, seat, { to, ping });
  if ('error' in r) throw new Error(r.error);
  return r;
};
/** Everyone moves at once: [seat, to] pairs, the rest stay. */
const round = (s: State, moves: Record<number, number>) => s.crew.reduce<State>((x, t, i) => (t.out || x.places ? x : go(x, i, moves[i] ?? x.crew[i]!.cell)), s);

describe('the museum', () => {
  it('keeps every room reachable, the vault far from the door, and deals every role', () => {
    for (let i = 1; i <= 30; i++) {
      const seats = 2 + (i % 3);
      const s = newGame(seats, { clock: 0 }, seeded(i));
      const d = distances(new Set(s.walls), s.exit);
      expect(d.size).toBe(COLS * ROWS - s.walls.length);
      expect(d.get(s.vault)).toBeGreaterThanOrEqual(7);
      expect(s.roles.flat().sort()).toEqual([...ROLES].sort());
      expect(s.roles.every((r) => r.length >= 1)).toBe(true);
      expect(s.crew.every((t) => t.cell === s.exit)).toBe(true);
    }
  });
});

describe('what each role sees', () => {
  const s = museum([['lookout', 'safecracker'], ['hacker', 'fixer']], {
    guards: [{ route: [C(0, 2), C(1, 2), C(2, 2)], at: 0, dir: 1 }],
    cameras: [{ cell: C(6, 4), facing: 2, loopedUntil: 0 }],
    plates: [C(5, 6)],
  });

  it('shows guards to the Lookout, cameras to the Hacker, plates to the Fixer and the vault to the Safecracker', () => {
    const a = viewFor(s, 0, 0);
    const b = viewFor(s, 1, 0);
    expect(a.guards).toHaveLength(1);
    expect(a.guards[0]!.next).toEqual([C(1, 2), C(2, 2), C(1, 2)]);
    expect(a.vault).toBe(C(3, 0));
    expect(a.cameras).toEqual([]);
    expect(a.plates).toEqual([]);
    expect(b.guards).toEqual([]);
    expect(b.vault).toBeNull();
    expect(b.cameras[0]!.sight).toEqual([C(6, 4), C(5, 4), C(4, 4)]);
    expect(b.plates).toEqual([C(5, 6)]);
  });

  it('shows a watcher none of it', () => {
    const w = viewFor(s, null, 0);
    expect([w.guards, w.cameras, w.plates, w.vault, w.yourRoles]).toEqual([[], [], [], null, []]);
  });

  it('shows everyone a guard close to the crew', () => {
    const near = museum([['lookout'], ['hacker', 'fixer', 'safecracker']], { guards: [{ route: [C(3, 6), C(2, 6)], at: 0, dir: 1 }] });
    expect(viewFor(near, 1, 0).guards).toHaveLength(1);
    expect(viewFor(near, 1, 0).guards[0]!.next).toEqual([]);
  });
});

describe('a round', () => {
  it('waits for everyone, then moves the crew together', () => {
    let s = museum([['lookout', 'safecracker'], ['hacker', 'fixer']]);
    s = go(s, 0, C(3, 7), { cell: C(3, 5), kind: 'go' });
    expect(s.crew[0]!.cell).toBe(exit);
    expect(heist.toAct(s)).toEqual([1]);
    expect(checkPlan(s, 0, { to: C(3, 6), ping: null })).toMatch(/made your move/);
    s = go(s, 1, C(2, 8));
    expect(s.crew.map((t) => t.cell)).toEqual([C(3, 7), C(2, 8)]);
    expect(s.pings).toEqual([{ seat: 0, cell: C(3, 5), kind: 'go' }]);
    expect(s.round).toBe(2);
    expect(checkPlan(s, 0, { to: C(3, 5), ping: null })).toMatch(/next door/);
  });

  it('raises the alarm for a plate stepped on, and once a round for anyone seen', () => {
    let s = museum([['lookout', 'safecracker'], ['hacker', 'fixer']], {
      plates: [C(3, 7)],
      guards: [{ route: [C(1, 7), C(2, 7)], at: 0, dir: 1 }],
    });
    s = round(s, { 0: C(3, 7), 1: C(2, 8) });
    // Seat 0 sprang the plate; the guard stepped to 2,7 looking east at 3,7: seen too, but the plate already counted them.
    expect(s.alarm).toBe(1);
    expect(s.log[0]!.spotted).toEqual([{ seat: 0, by: 'plate' }]);
    expect(viewFor(s, 0, 0).plates).toEqual([C(3, 7)]);
  });

  it('lets the Hacker loop a camera and the Fixer disarm a plate from next door', () => {
    let s = museum([['hacker', 'safecracker'], ['fixer', 'lookout']], {
      cameras: [{ cell: C(3, 6), facing: 3, loopedUntil: 0 }],
      plates: [C(1, 7)],
    });
    s = round(s, { 0: C(3, 7), 1: C(2, 8) });
    expect(s.log[0]).toMatchObject({ looped: 1, disarmed: 1 });
    expect(s.plates).toEqual([]);
    expect(viewFor(s, 0, 0).cameras[0]!.looped).toBe(true);
    // A looped camera doesn't see anyone, even standing under it.
    s = round(s, { 0: C(3, 6) });
    expect(s.alarm).toBe(0);
  });

  it('cracks the vault over CRACK rounds, and wins when the gem is out of the door', () => {
    let s = museum([['safecracker', 'lookout'], ['hacker', 'fixer']], { vault: C(3, 6) });
    s = round(s, { 0: C(3, 7) });
    s = round(s, { 0: C(3, 6) });
    expect(s.vaultFound).toBe(true);
    expect(viewFor(s, 1, 0).vault).toBe(C(3, 6));
    for (let i = 1; i < CRACK; i++) s = round(s, {});
    expect(s.crack).toBe(CRACK);
    expect(s.carrier).toBe(0);
    s = round(s, { 0: C(3, 7) });
    // Seat 1 is still at the door: they slip out as soon as the gem is free.
    expect(s.crew[1]!.out).toBe(true);
    expect(s.places).toBeNull();
    s = round(s, { 0: exit });
    expect(s.won).toBe(true);
    expect(s.places).toEqual([1, 1]);
  });

  it('loses together when the alarm fills up or dawn comes', () => {
    const loud = museum([['lookout', 'safecracker'], ['hacker', 'fixer']], { alarm: 4, plates: [C(3, 7)] });
    const caught = round(loud, { 0: C(3, 7) });
    expect(caught.won).toBe(false);
    expect(caught.places).toEqual([2, 2]);
    const late = round(museum([['lookout', 'safecracker'], ['hacker', 'fixer']], { round: MAX_ROUNDS }), {});
    expect(late.places).toEqual([2, 2]);
  });

  it('moves on when the clock runs out, and calls it off if someone gives up', () => {
    const s = newGame(3, { clock: 45 }, seeded(4), 0);
    expect(heist.timeout!(s, { now: 44_000, rand: Math.random })).toBeNull();
    expect(heist.timeout!(s, { now: 45_000, rand: Math.random })!.round).toBe(2);
    expect(heist.resign!(s, 1, { now: 0, rand: Math.random }).places).toEqual([3, 3, 3]);
  });

  it('checks what the page sends', () => {
    expect(parsePlan({ to: 4, ping: null })).toEqual({ to: 4, ping: null });
    expect(parsePlan({ to: 4, ping: { cell: 9, kind: 'go' } })).toEqual({ to: 4, ping: { cell: 9, kind: 'go' } });
    expect(parsePlan({ to: 4, ping: { cell: 9, kind: 'boo' } })).toBeNull();
    expect(parsePlan({ to: 'x' })).toBeNull();
  });
});

describe('the computer crewmates', () => {
  it('always make a legal move, and sometimes pull it off', () => {
    const rand = seeded(12);
    let won = 0;
    for (let g = 0; g < 10; g++) {
      let s = newGame(3, { clock: 0 }, rand);
      while (!s.places)
        for (let i = 0; i < 3 && !s.places; i++) {
          if (s.crew[i]!.out || s.plans[i]) continue;
          const p = botPlan(s, i, 'hard', rand);
          expect(checkPlan(s, i, p)).toBeNull();
          s = go(s, i, p.to, p.ping);
        }
      if (s.won) won++;
    }
    expect(won).toBeGreaterThan(0);
  });

  it('never peek: a guard only the Lookout can see doesn’t change anyone else’s move', () => {
    const roles: Role[][] = [['lookout'], ['hacker', 'fixer', 'safecracker']];
    const a = museum(roles, { guards: [{ route: [C(0, 0), C(1, 0)], at: 0, dir: 1 }] });
    const b = museum(roles, { guards: [{ route: [C(6, 0), C(6, 1)], at: 0, dir: 1 }] });
    expect(botPlan(a, 1, 'hard', seeded(3))).toEqual(botPlan(b, 1, 'hard', seeded(3)));
  });
});
