// Four Crowns' rules: the realm, battles (bounces, support, cut support, swaps), harvests, the end, and the computer kingdoms.
import { describe, expect, it } from 'vitest';
import { CASTLES, HARVEST, LANDS, NEXT, ROUNDS, SPARE, THRONE, adjudicate, botOrders, cellOf, crowns, crownsHeld, giveOrders, newGame, parseOrders, resolve, viewFor, waiting, type Army, type Order, type State } from '../shared/crowns';

const seeded = (n: number) => {
  let x = n;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
};
const C = cellOf;
const army = (id: number, seat: number, col: number, row: number): Army => ({ id, seat, cell: C(col, row) });
const move = (a: number, col: number, row: number): Order => ({ army: a, kind: 'move', to: C(col, row) });
const support = (a: number, col: number, row: number): Order => ({ army: a, kind: 'support', to: C(col, row) });
const hold = (a: number): Order => ({ army: a, kind: 'hold' });

/** A realm with only these armies and nobody owning anything; add what a test needs. */
function realm(seats: number, armies: Army[], extra: Partial<State> = {}): State {
  return { ...newGame(seats), armies, nextId: 100, owner: LANDS.map(() => null), ...extra };
}
const give = (s: State, seat: number, orders: Order[]) => {
  const r = giveOrders(s, seat, orders);
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('the realm', () => {
  it('is the same seen from every corner, and every land reaches every other', () => {
    for (let c = 0; c < LANDS.length; c++) {
      const col = c % 7;
      const row = Math.floor(c / 7);
      expect(LANDS[C(6 - col, 6 - row)]).toBe(LANDS[c]);
      expect(LANDS[C(row, col)]).toBe(LANDS[c]);
    }
    const seen = new Set([CASTLES[0]!]);
    const queue = [CASTLES[0]!];
    while (queue.length) for (const n of NEXT[queue.shift()!]!) if (!seen.has(n)) seen.add(n), queue.push(n);
    expect(seen.size).toBe(LANDS.filter((l) => l !== 'lake').length);
    expect(LANDS[THRONE]).toBe('throne');
  });

  it('starts each kingdom at its castle with three armies, and the middle one of three with four', () => {
    const two = newGame(2);
    expect(two.armies.filter((a) => a.seat === 0)).toHaveLength(3);
    expect(two.owner[CASTLES[0]!]).toBe(0);
    expect(two.owner[CASTLES[1]!]).toBe(1);
    expect(crownsHeld(two)).toEqual([1, 1]);
    const three = newGame(3);
    expect([0, 1, 2].map((s) => three.armies.filter((a) => a.seat === s).length)).toEqual([3, 3, 4]);
    expect(new Set(newGame(4).armies.map((a) => a.cell)).size).toBe(12);
  });
});

describe('battles', () => {
  it('lets a lone army walk into an empty land', () => {
    const r = adjudicate([army(1, 0, 2, 2)], [move(1, 2, 3)]);
    expect(r.moved.get(1)).toBe(C(2, 3));
  });

  it('bounces equal armies moving into the same land', () => {
    const r = adjudicate([army(1, 0, 2, 1), army(2, 1, 2, 3)], [move(1, 2, 2), move(2, 2, 2)]);
    expect(r.moved.size).toBe(0);
    expect(r.destroyed.size).toBe(0);
  });

  it('lets a supported attack take a land and destroy the army there', () => {
    const armies = [army(1, 0, 2, 1), army(2, 0, 1, 2), army(3, 1, 2, 2)];
    const r = adjudicate(armies, [move(1, 2, 2), support(2, 2, 2), hold(3)]);
    expect(r.moved.get(1)).toBe(C(2, 2));
    expect([...r.destroyed]).toEqual([3]);
  });

  it('holds when the defender is supported too', () => {
    const armies = [army(1, 0, 2, 1), army(2, 0, 1, 2), army(3, 1, 2, 2), army(4, 1, 3, 2)];
    const r = adjudicate(armies, [move(1, 2, 2), support(2, 2, 2), hold(3), support(4, 2, 2)]);
    expect(r.moved.size).toBe(0);
    expect(r.destroyed.size).toBe(0);
  });

  it('cuts a support when an enemy attacks the supporter, but not from the land it supports', () => {
    // Army 4 attacks supporter 2 from elsewhere: the support is cut and the attack bounces.
    const armies = [army(1, 0, 2, 1), army(2, 0, 1, 2), army(3, 1, 2, 2), army(4, 1, 0, 2)];
    let r = adjudicate(armies, [move(1, 2, 2), support(2, 2, 2), hold(3), move(4, 1, 2)]);
    expect(r.ok.get(2)).toBe(false);
    expect(r.moved.has(1)).toBe(false);
    // The defender itself attacking the supporter doesn't cut it.
    r = adjudicate(armies.slice(0, 3), [move(1, 2, 2), support(2, 2, 2), move(3, 1, 2)]);
    expect(r.moved.get(1)).toBe(C(2, 2));
    expect(r.destroyed.has(3)).toBe(true);
  });

  it('settles swaps: the stronger wins, a tie bounces both', () => {
    const armies = [army(1, 0, 2, 1), army(2, 1, 2, 2)];
    let r = adjudicate(armies, [move(1, 2, 2), move(2, 2, 1)]);
    expect(r.moved.size).toBe(0);
    r = adjudicate([...armies, army(3, 0, 1, 1)], [move(1, 2, 2), move(2, 2, 1), support(3, 2, 2)]);
    expect(r.moved.get(1)).toBe(C(2, 2));
    expect(r.destroyed.has(2)).toBe(true);
  });

  it('lets a line of armies follow each other, and stops it when the front is blocked', () => {
    const line = [army(1, 0, 0, 2), army(2, 0, 1, 2), army(3, 0, 2, 2)];
    let r = adjudicate(line, [move(1, 1, 2), move(2, 2, 2), move(3, 3, 2)]);
    expect(r.moved.size).toBe(3);
    r = adjudicate([...line, army(4, 1, 3, 2)], [move(1, 1, 2), move(2, 2, 2), move(3, 3, 2), hold(4)]);
    expect(r.moved.size).toBe(0);
    expect(r.destroyed.size).toBe(0);
  });

  it('never lets a kingdom destroy its own army', () => {
    const r = adjudicate([army(1, 0, 2, 1), army(2, 0, 1, 2), army(3, 0, 2, 2)], [move(1, 2, 2), support(2, 2, 2), hold(3)]);
    expect(r.moved.size).toBe(0);
    expect(r.destroyed.size).toBe(0);
  });
});

describe('a round', () => {
  it('waits for every kingdom, then claims the crowns armies stand on', () => {
    let s = realm(2, [army(1, 0, 2, 1), army(2, 1, 4, 5)]);
    s = give(s, 0, [move(1, 2, 2)]);
    expect(waiting(s)).toEqual([1]);
    expect(s.round).toBe(1);
    s = give(s, 1, [move(2, 4, 4)]);
    expect(s.round).toBe(2);
    expect(s.owner[C(2, 2)]).toBe(0);
    expect(s.owner[C(4, 4)]).toBe(1);
    expect(s.log[0]!.orders).toHaveLength(2);
    expect(s.log[0]!.took).toEqual([
      { seat: 0, cell: C(2, 2), from: null },
      { seat: 1, cell: C(4, 4), from: null },
    ]);
  });

  it('refuses orders for other armies or lands out of reach', () => {
    const s = realm(2, [army(1, 0, 2, 1), army(2, 1, 4, 5)]);
    expect(giveOrders(s, 0, [move(2, 4, 4)])).toEqual({ error: 'Order your own armies.' });
    expect(giveOrders(s, 0, [move(1, 2, 3)])).toEqual({ error: 'Armies only reach the lands next door.' });
    expect(giveOrders(s, 0, [hold(1), hold(1)])).toEqual({ error: 'One order per army.' });
    expect(giveOrders(give(s, 0, [hold(1)]), 0, [hold(1)])).toEqual({ error: 'Your orders are already in.' });
  });

  it(`raises armies every ${HARVEST} rounds at a held castle, up to ${SPARE} more than its crowns`, () => {
    let s = newGame(2);
    s = { ...s, round: HARVEST };
    expect(crownsHeld(s)[0]).toBe(1);
    // 3 armies, 1 crown: room for 1 more. The castle is busy, so it rises on the nearest land.
    s = resolve({ ...s, owner: s.owner.map((o, c) => (c === C(2, 4) ? 0 : o)) });
    const raised = s.log.at(-1)!.raised;
    expect(raised.filter((r) => r.seat === 0)).toEqual([{ seat: 0, cell: C(2, 4) }]);
    // No castle, no harvest.
    const lost = resolve({ ...newGame(2), round: HARVEST, owner: newGame(2).owner.map((o) => (o === 1 ? 0 : o)) });
    expect(lost.log.at(-1)!.raised.filter((r) => r.seat === 1)).toEqual([]);
  });

  it('ends after the last round with the most crowns first, then armies', () => {
    let s = newGame(2);
    s = { ...s, round: ROUNDS, owner: s.owner.map((o, c) => (c === THRONE ? 1 : o)) };
    s = give(give(s, 0, []), 1, []);
    expect(s.places).toEqual([2, 1]);
    expect(viewFor(s, 0, 0).places).toEqual([2, 1]);
  });

  it('ends early when one kingdom is left, and the fallen one is last', () => {
    const s = realm(2, [army(1, 0, 2, 1), army(2, 0, 1, 2), army(3, 1, 2, 2)], { owner: LANDS.map((_, c) => (c === CASTLES[0] ? 0 : null)) });
    const after = give(give(s, 0, [move(1, 2, 2), support(2, 2, 2)]), 1, [hold(3)]);
    expect(after.places).toEqual([1, 2]);
  });
});

describe('as a table game', () => {
  const ctx = (now = 0) => ({ now, rand: seeded(3) });

  it('reads orders and options strictly', () => {
    expect(parseOrders([{ army: 1, kind: 'move', to: 9 }, { army: 2, kind: 'hold' }])).toEqual([move(1, 2, 1), hold(2)]);
    expect(parseOrders([{ army: 1, kind: 'fly', to: 9 }])).toBeNull();
    expect(parseOrders([{ army: 1, kind: 'move' }])).toBeNull();
    expect(parseOrders('x')).toBeNull();
    expect(crowns.parseOptions({ clock: 120 })).toEqual({ clock: 120 });
    expect(crowns.parseOptions({ clock: 5 })).toBeNull();
  });

  it('holds for whoever runs out of time', () => {
    const s = crowns.start(2, { clock: 120 }, ctx());
    const one = crowns.move(s, 0, [move(1, 2, 6)], ctx(1000));
    if ('error' in one) throw new Error(one.error);
    expect(crowns.timeout!(one, ctx(119_000))).toBeNull();
    const after = crowns.timeout!(one, ctx(121_000))!;
    expect(after.round).toBe(2);
    expect(after.armies.find((a) => a.id === 1)!.cell).toBe(C(2, 6));
  });

  it('lets a kingdom give up, ending a two-kingdom war', () => {
    const s = crowns.start(2, { clock: 0 }, ctx());
    expect(crowns.resign!(s, 1, ctx())!.places).toEqual([1, 2]);
    const four = crowns.resign!(crowns.start(4, { clock: 0 }, ctx()), 2, ctx())!;
    expect(four.places).toBeNull();
    expect(waiting(four)).toEqual([0, 1, 3]);
  });
});

describe('the computer kingdoms', () => {
  it('always give legal orders and finish the war', () => {
    for (let g = 1; g <= 12; g++) {
      const rand = seeded(g);
      const seats = 2 + (g % 3);
      let s = newGame(seats);
      const levels = ['easy', 'medium', 'hard'] as const;
      while (!s.places) for (const seat of waiting(s)) if (!s.places) s = give(s, seat, botOrders(s, seat, levels[(seat + g) % 3]!, rand));
      expect(s.places).toHaveLength(seats);
      expect(s.round).toBeLessThanOrEqual(ROUNDS + 1);
    }
  });

  it('take a free crown next door', () => {
    const s = realm(2, [army(1, 0, 2, 1), army(2, 1, 6, 6)]);
    for (const level of ['medium', 'hard'] as const) {
      const orders = botOrders(s, 0, level, seeded(5));
      expect(orders).toContainEqual(move(1, 2, 2));
    }
  });

  it('on hard, win more often than on easy', () => {
    let hard = 0;
    for (let g = 1; g <= 20; g++) {
      const rand = seeded(g * 7);
      let s = newGame(2);
      const lv = g % 2 ? (['hard', 'easy'] as const) : (['easy', 'hard'] as const);
      while (!s.places) for (const seat of waiting(s)) if (!s.places) s = give(s, seat, botOrders(s, seat, lv[seat]!, rand));
      if (s.places[lv.indexOf('hard')] === 1) hard++;
    }
    expect(hard).toBeGreaterThanOrEqual(15);
  });
});
