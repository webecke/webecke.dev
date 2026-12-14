// Skyfleet's rules: the sky, what each side sees, moving and firing, the end, and the computer captains.
import { describe, expect, it } from 'vitest';
import { COLS, MAX_TURNS, ROWS, SHIPS, botOrders, cellOf, checkOrders, healthOf, mirror, newGame, parseOrders, play, rowOf, skyfleet, viewFor, type Orders, type Ship, type State } from '../shared/skyfleet';

/** Clear sky (no clouds) with ships placed by hand: [seat, kind, col, row, hp?]. */
function sky(ships: [0 | 1, Ship['kind'], number, number, number?][], clouds: number[] = [], turn: 0 | 1 = 0): State {
  return { ...newGame(), clouds, turn, ships: ships.map(([seat, kind, col, row, hp], id) => ({ id, seat, kind, cell: cellOf(col, row), hp: hp ?? SHIPS[kind].hp })) };
}
const go = (s: State, seat: number, o: Orders) => {
  const r = play(s, seat, o);
  if ('error' in r) throw new Error(r.error);
  return r;
};
const seeded = (n: number) => {
  let x = n;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
};

describe('the sky', () => {
  it('gives each side a mirrored fleet and mirrored clouds in the middle rows', () => {
    for (let i = 1; i < 20; i++) {
      const s = newGame({ clock: 0 }, seeded(i));
      expect(s.ships).toHaveLength(6);
      for (const x of s.ships.filter((x) => x.seat === 0)) expect(s.ships.find((y) => y.seat === 1 && y.kind === x.kind)!.cell).toBe(mirror(x.cell));
      for (const c of s.clouds) {
        expect(s.clouds).toContain(mirror(c));
        expect(rowOf(c)).toBeGreaterThanOrEqual(2);
        expect(rowOf(c)).toBeLessThanOrEqual(ROWS - 3);
      }
      expect(s.clouds.length).toBeGreaterThan(0);
    }
    expect(COLS * ROWS).toBe(80);
  });
});

describe('what each side sees', () => {
  it('shows enemy ships only within sight, and in a cloud only from next door', () => {
    const s = sky([
      [0, 'frigate', 0, 9],
      [1, 'scout', 2, 7], // 2 away: seen.
      [1, 'frigate', 5, 5], // Far: hidden.
      [1, 'flagship', 1, 8], // In a cloud, next door: seen.
      [0, 'scout', 7, 0],
      [1, 'flagship', 7, 2], // In a cloud, 2 from our scout: hidden.
    ], [cellOf(1, 8), cellOf(7, 2)]);
    const v = viewFor(s, 0, 0);
    expect(v.ships.filter((x) => x.seat === 1).map((x) => x.id).sort()).toEqual([1, 3]);
    expect(v.sight).not.toContain(cellOf(7, 2));
    expect(viewFor(s, null, 0).ships).toEqual([]);
  });

  it('shows everything once it’s over', () => {
    const s = { ...sky([[0, 'scout', 0, 9], [1, 'scout', 7, 0]]), places: [1, 2] };
    expect(viewFor(s, 0, 0).ships).toHaveLength(2);
    expect(viewFor(s, null, 0).ships).toHaveLength(2);
  });
});

describe('orders', () => {
  const s = sky([
    [0, 'flagship', 3, 9],
    [0, 'scout', 1, 8],
    [1, 'frigate', 3, 6],
  ]);

  it('moves a ship up to its speed, never onto its own fleet', () => {
    expect(checkOrders(s, 0, { move: { ship: 0, to: cellOf(4, 8) }, fire: null })).toBeNull();
    expect(checkOrders(s, 0, { move: { ship: 0, to: cellOf(3, 7) }, fire: null })).toMatch(/only go 1 step/);
    expect(checkOrders(s, 0, { move: { ship: 1, to: cellOf(4, 9) }, fire: null })).toBeNull();
    expect(checkOrders(s, 0, { move: { ship: 1, to: cellOf(3, 9) }, fire: null })).toMatch(/already there/);
    expect(checkOrders(s, 0, { move: { ship: 2, to: cellOf(3, 5) }, fire: null })).toMatch(/your own/);
    expect(checkOrders(s, 1, { move: { ship: 2, to: cellOf(3, 5) }, fire: null })).toMatch(/not your turn/);
    // Airships fly at different heights: an enemy's cell is fine.
    expect(checkOrders(s, 0, { move: { ship: 1, to: cellOf(3, 6) }, fire: null })).toBeNull();
  });

  it('fires within range, after the move', () => {
    expect(checkOrders(s, 0, { move: null, fire: { ship: 0, at: cellOf(3, 6) } })).toBeNull();
    expect(checkOrders(s, 0, { move: null, fire: { ship: 1, at: cellOf(4, 6) } })).toMatch(/range/);
    expect(checkOrders(s, 0, { move: { ship: 1, to: cellOf(2, 7) }, fire: { ship: 1, at: cellOf(3, 6) } })).toBeNull();
  });

  it('hits every enemy in the cell, tells everyone, and sinks', () => {
    const two = sky([
      [0, 'flagship', 3, 9],
      [1, 'scout', 3, 7],
      [1, 'frigate', 3, 7, 2],
      [1, 'flagship', 0, 0],
    ]);
    const after = go(two, 0, { move: null, fire: { ship: 0, at: cellOf(3, 7) } });
    expect(after.log.at(-1)).toEqual({ seat: 0, skipped: false, from: cellOf(3, 9), at: cellOf(3, 7), hits: [{ kind: 'scout', sunk: true }, { kind: 'frigate', sunk: false }] });
    expect(healthOf(after)).toEqual([3, 4]);
    expect(viewFor(after, 1, 0).ships.some((x) => x.kind === 'scout')).toBe(false);
    expect(after.turn).toBe(1);
  });

  it('wins by sinking the whole fleet', () => {
    const last = sky([
      [0, 'frigate', 3, 9],
      [1, 'scout', 3, 7],
    ]);
    const after = go(last, 0, { move: null, fire: { ship: 0, at: cellOf(3, 7) } });
    expect(after.places).toEqual([1, 2]);
    expect(skyfleet.toAct(after)).toEqual([]);
  });

  it('after the last turn, goes to the most health left', () => {
    const s = { ...sky([[0, 'frigate', 3, 9], [1, 'scout', 3, 0]]), log: Array.from({ length: MAX_TURNS * 2 - 1 }, () => ({ seat: 0 as const, skipped: true, from: null, at: null, hits: [] })), turn: 1 as const };
    const end = go(s, 1, { move: null, fire: null });
    expect(end.places).toEqual([1, 2]);
  });

  it('skips the turn when the clock runs out', () => {
    const s = newGame({ clock: 60 }, Math.random, 0);
    expect(skyfleet.timeout!(s, { now: 59_000, rand: Math.random })).toBeNull();
    const after = skyfleet.timeout!(s, { now: 60_000, rand: Math.random })!;
    expect(after.turn).toBe(1);
    expect(after.log.at(-1)!.skipped).toBe(true);
  });

  it('checks what the page sends', () => {
    expect(parseOrders({ move: { ship: 1, to: 5 }, fire: null })).toEqual({ move: { ship: 1, to: 5 }, fire: null });
    expect(parseOrders({ move: null, fire: { ship: 1, at: 5 } })).toEqual({ move: null, fire: { ship: 1, at: 5 } });
    expect(parseOrders({})).toEqual({ move: null, fire: null });
    expect(parseOrders({ move: { ship: 'a', to: 5 } })).toBeNull();
    expect(parseOrders({ fire: 3 })).toBeNull();
  });
});

describe('the computer captains', () => {
  it('always give legal orders, and hard usually beats easy', () => {
    const rand = seeded(9);
    let hard = 0;
    for (let g = 0; g < 6; g++) {
      let s = newGame({ clock: 0 }, rand);
      while (!s.places) {
        const o = botOrders(s, s.turn, s.turn === 0 ? 'hard' : 'easy', rand);
        expect(checkOrders(s, s.turn, o)).toBeNull();
        s = go(s, s.turn, o);
      }
      if (s.places[0] === 1 && s.places[1] === 2) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(4);
  });

  it('never peek: hidden enemy ships don’t change their orders', () => {
    const base: [0 | 1, Ship['kind'], number, number][] = [
      [0, 'flagship', 3, 9],
      [0, 'frigate', 5, 9],
      [0, 'scout', 1, 8],
    ];
    const a = sky([...base, [1, 'flagship', 2, 0], [1, 'frigate', 6, 1], [1, 'scout', 0, 2]]);
    const b = sky([...base, [1, 'flagship', 7, 0], [1, 'frigate', 4, 0], [1, 'scout', 6, 3]]);
    for (const level of ['easy', 'medium', 'hard'] as const) expect(botOrders(a, 0, level, seeded(5))).toEqual(botOrders(b, 0, level, seeded(5)));
  });

  it('shoot an enemy in sight and in range', () => {
    const s = sky([
      [0, 'frigate', 3, 9],
      [1, 'scout', 3, 7],
      [1, 'flagship', 7, 0],
    ]);
    const o = botOrders(s, 0, 'hard', seeded(2));
    expect(o.fire?.at).toBe(cellOf(3, 7));
  });
});
