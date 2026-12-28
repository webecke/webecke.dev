/**
 * Sleeping Giant (shared/quest/minigames/giant.ts): its rules, and its balance, played by
 * simple computer players: goats who hold the button and let go a moment after the giant
 * stirs, and giants who look when they feel like it, with the odd fake.
 */
import { describe, expect, it } from 'vitest';
import { LIVE_HZ, liveRandom, type LiveData, type PadInput } from '../shared/quest/kits/live';
import { DAZED, GIANT_RUN_MS, GOAT_RUN, GRACE, LOOK, PATH, SKID, STIR, giant, giantSim, goatsToReach, looking, restOf, type GiantHud, type GiantState } from '../shared/quest/minigames/giant';

const seats = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const sides = (giants: number, goats: number) => ({ a: seats('t', giants), b: seats('g', goats) });
const begin = (giants: number, goats: number, seed = 7) => {
  const { a, b } = sides(giants, goats);
  return giantSim.create({ a, b, seed, hud: { home: [], caught: {}, at: {} } }, 0);
};
const pad = (x: number, n = 0): PadInput => ({ x, y: 0, n });
const run = (s: GiantState, seconds: number, input: (seat: string) => PadInput | null = () => pad(0)) => {
  for (let i = 0; i < Math.round(seconds * LIVE_HZ); i++) giantSim.step(s, input);
};
/** Taps Look! once it's rested, and stops as its eyes open. */
function look(s: GiantState, input: (seat: string) => PadInput = () => pad(0)) {
  const tap = (seat: string) => (seat === 't0' ? pad(0, 1) : input(seat));
  for (let i = 0; i < 20 * LIVE_HZ && !looking(s); i++) giantSim.step(s, tap);
  expect(looking(s)).toBe(true);
}

/** Plays a whole game with computer players. */
function play(giants: number, goats: number, seed: number): { winner: 'a' | 'b'; seconds: number; caught: number } {
  const s = begin(giants, goats, seed);
  const rand = liveRandom(seed * 7919 + 13);
  const pace = new Map<string, { quick: number }>();
  const taps = new Map<string, { n: number; at: number; fake: boolean }>();
  // What goats see, a moment late: whether the giant's asleep, step by step.
  const asleep: boolean[] = [];
  const input = (seat: string): PadInput => {
    const g = s.giants.find((x) => x.seat === seat);
    if (g) {
      let t = taps.get(seat);
      if (!t || (s.t > t.at + 20 && g.is === 'rest' && g.left <= 0)) taps.set(seat, (t = { n: (t?.n ?? 0) + (t && !t.fake ? 1 : 0), at: s.t + Math.floor(rand() * 1.4 * LIVE_HZ), fake: rand() < 0.25 }));
      const now = s.t >= t.at;
      return { x: 0, y: t.fake && now && s.t < t.at + 10 ? 1 : 0, n: t.n + (now && !t.fake ? 1 : 0) };
    }
    let p = pace.get(seat);
    // A new pace now and then, and a new reaction each time.
    if (!p || rand() < 0.008) pace.set(seat, (p = { quick: 0.25 + rand() * 0.4 }));
    return pad(asleep[s.t - Math.round(p.quick * LIVE_HZ)] === false ? 0 : 1);
  };
  for (;;) {
    const winner = giantSim.winner(s);
    if (winner) return { winner, seconds: s.t / LIVE_HZ, caught: s.goats.reduce((n, g) => n + g.caught, 0) };
    asleep[s.t] = s.giants.every((g) => g.is === 'rest');
    giantSim.step(s, input);
  }
}

describe('the rules', () => {
  it('goes while the button’s held (the stick pushed right), never left, and stops near enough at once', () => {
    const s = begin(1, 4);
    run(s, 2, (k) => (k === 'g0' ? pad(1) : k === 'g1' ? pad(0.4) : k === 'g2' ? pad(-1) : null));
    const [a, b, c, d] = s.goats;
    expect(a!.v).toBeCloseTo(GOAT_RUN);
    expect(b!.v).toBeCloseTo(GOAT_RUN);
    expect([c!.x, d!.x]).toEqual([0, 0]);
    run(s, SKID + 0.02);
    expect(a!.v).toBe(0);
  });

  it('never catches a goat that let go in the stir, or just as the eyes opened', () => {
    for (const late of [0, STIR / 2, STIR - 0.02, STIR + GRACE - SKID - 0.02]) {
      const s = begin(1, 2);
      run(s, 2, () => pad(1));
      let t = 0;
      // g0 lets go `late` seconds into the stir; g1 never does.
      const input = (k: string) => (k === 't0' ? pad(0, 1) : k === 'g0' && t >= late * LIVE_HZ ? pad(0) : pad(1));
      for (; t < (STIR + LOOK) * LIVE_HZ; t++) giantSim.step(s, input);
      expect(s.goats[0]!.caught).toBe(0);
      expect(s.goats[1]!.caught).toBe(1);
    }
  });

  it('waits for a caught goat’s button to be let go, so it isn’t caught again in the same look', () => {
    const s = begin(1, 2);
    run(s, 2, () => pad(1));
    look(s, () => pad(1));
    run(s, LOOK, (k) => (k === 't0' ? pad(0, 1) : pad(1)));
    const g = s.goats[0]!;
    expect(g.caught).toBe(1);
    expect(g.x).toBe(0);
    run(s, DAZED + 2, () => pad(1));
    expect(g).toMatchObject({ caught: 1, x: 0 });
    run(s, 0.1, () => pad(0));
    run(s, 1, () => pad(1));
    expect(g.x).toBeGreaterThan(5);
  });

  it('stirs before it looks, and sends back only those still moving', () => {
    const s = begin(1, 2);
    run(s, 2, () => pad(0.5));
    const tap = (k: string) => (k === 't0' ? pad(0, 1) : pad(0.5));
    giantSim.step(s, tap);
    expect(s.giants[0]!.is).toBe('stir');
    run(s, 0.3, tap);
    expect(looking(s)).toBe(false);
    run(s, STIR, (k) => (k === 't0' ? pad(0, 1) : k === 'g0' ? pad(0) : pad(0.5)));
    expect(looking(s)).toBe(true);
    const [still, moving] = s.goats;
    expect(still!.caught).toBe(0);
    expect(still!.x).toBeGreaterThan(5);
    expect(moving).toMatchObject({ caught: 1, x: 0 });
    // Caught once, and off again once it's let go and held again.
    run(s, LOOK - 0.2, tap);
    expect(moving!.caught).toBe(1);
    run(s, 0.1, (k) => (k === 't0' ? pad(0, 1) : pad(0)));
    run(s, DAZED + 0.8, tap);
    expect(moving!.x).toBeGreaterThan(0);
    // One tap, one look.
    run(s, 10, () => pad(0, 1));
    expect(s.giants[0]).toMatchObject({ is: 'rest', left: 0 });
  });

  it('keeps a tap from while it rested, and ignores the first count a phone sends', () => {
    const s = begin(1, 2);
    run(s, 0.1, () => pad(0, 40));
    expect(s.giants[0]!.wants).toBe(false);
    run(s, 0.1, () => pad(0, 41));
    expect(s.giants[0]).toMatchObject({ is: 'rest', wants: true });
    run(s, 1.5 + STIR, () => pad(0, 41));
    expect(looking(s)).toBe(true);
  });

  it('fakes a stir for one push of the stick, without looking', () => {
    const s = begin(1, 2);
    run(s, 2);
    const push = () => ({ x: 0, y: -1, n: 0 });
    giantSim.step(s, push);
    expect(s.giants[0]!.is).toBe('fake');
    let looks = 0;
    for (let i = 0; i < 6 * LIVE_HZ; i++) (giantSim.step(s, push), (looks += s.did.looks + s.did.stirs));
    expect(looks).toBe(0);
  });

  it('shares the looks: two giants each rest far longer than one alone, who hardly rests', () => {
    expect(restOf(6, 1)).toBeLessThan(0.6);
    expect(restOf(6, 2)).toBeGreaterThan(restOf(6, 1) * 4);
    expect(restOf(6, 3)).toBeGreaterThan(restOf(6, 2));
    expect(restOf(4, 1)).toBeGreaterThan(restOf(6, 1));
  });

  it('is the goats’ once a third are home, and the giants’ at time up', () => {
    expect([1, 2, 3, 4, 7, 21].map(goatsToReach)).toEqual([1, 1, 1, 2, 3, 7]);
    const s = begin(1, 4);
    const go = (k: string) => pad(k === 'g0' ? 1 : 0);
    run(s, PATH / GOAT_RUN + 1, go);
    expect(giantSim.hud(s)).toMatchObject({ home: ['g0'], at: { g0: 4, g1: 0 } });
    expect(giantSim.winner(s)).toBeNull();
    // Home is safe.
    look(s, go);
    run(s, LOOK / 2, go);
    expect(s.goats[0]).toMatchObject({ home: true, caught: 0 });
    run(s, LOOK);
    run(s, PATH / GOAT_RUN + 1, (k) => pad(k === 'g1' ? 1 : 0));
    expect(giantSim.winner(s)).toBe('b');
    const late = begin(1, 3);
    late.t = (GIANT_RUN_MS / 1000) * LIVE_HZ;
    expect(giantSim.winner(late)).toBe('a');
  });

  it('carries on when someone leaves', () => {
    const s = begin(2, 4);
    giantSim.drop(s, 'g0');
    giantSim.drop(s, 't0');
    expect(Object.keys(giantSim.hud(s).at)).toEqual(['g1', 'g2', 'g3']);
    run(s, PATH / GOAT_RUN + 1, (k) => pad(k === 'g1' ? 1 : 0));
    // Three left, so one's enough.
    expect(giantSim.winner(s)).toBe('b');
    const alone = begin(2, 3);
    for (const k of ['t0', 't1']) giantSim.drop(alone, k);
    expect(giantSim.winner(alone)).toBe('b');
  });
});

describe('the TV and the rules', () => {
  const moves = (k: string) => (k[0] === 't' ? pad(0, 1) : pad(0.3 + Number(k.slice(1)) / 10));

  it('plays out the same from the same seed and sticks', () => {
    const [s, o] = [begin(1, 5, 3), begin(1, 5, 3)];
    run(s, 15, moves);
    run(o, 15, moves);
    expect(JSON.stringify(o)).toBe(JSON.stringify(s));
    expect(play(1, 5, 9)).toEqual(play(1, 5, 9));
  });

  it('takes over mid-game from the hud: who’s home, the catches, and each goat’s last quarter', () => {
    const s = begin(1, 4);
    s.goats[2]!.caught = 2;
    run(s, PATH / GOAT_RUN + 0.5, (k) => pad(k === 'g0' ? 1 : 0));
    s.goats[1]!.x = 55;
    const hud = giantSim.hud(s);
    expect(hud).toEqual({ home: ['g0'], caught: { g0: 0, g1: 0, g2: 2, g3: 0 }, at: { g0: 4, g1: 2, g2: 0, g3: 0 } });
    const again = giantSim.create({ ...sides(1, 4), seed: 7, hud }, s.t);
    expect(giantSim.hud(again)).toEqual(hud);
    expect(again.goats[1]!.x).toBe(50);
    expect(again.t).toBe(s.t);
    // The count a phone is at already isn't a tap.
    run(again, 4, () => pad(0, 12));
    expect(again.giants[0]!.is).toBe('rest');
  });

  it('puts another TV right by the running one’s word', () => {
    const lead = begin(1, 3);
    run(lead, 2, () => pad(0.5));
    look(lead, () => pad(0));
    run(lead, 0.5, () => pad(0, 1));
    const other = begin(1, 3);
    other.t = lead.t;
    expect(giantSim.place!(other, giantSim.spots!(lead))).toBe(true);
    expect(other.goats.map((g) => Math.round(g.x))).toEqual(lead.goats.map((g) => Math.round(g.x)));
    expect(looking(other)).toBe(true);
    expect(giantSim.place!(other, [1, 2])).toBe(false);
    giantSim.sync!(other, { home: ['g1'], caught: { g0: 1, g1: 0, g2: 0 }, at: {} });
    expect(other.goats.map((g) => [g.x === 0, g.home, g.caught])).toEqual([[true, false, 1], [false, true, 0], [false, false, 0]]);
    // The same word again changes nothing.
    other.goats[0]!.x = 9;
    giantSim.sync!(other, { home: ['g1'], caught: { g0: 1, g1: 0, g2: 0 }, at: {} });
    expect(other.goats[0]!.x).toBe(9);
    expect(giantSim.spots!(begin(6, 18))).toHaveLength(48);
  });

  it('takes the TV’s word only when it makes sense, and only about goats still here', () => {
    const ctx = { now: new Date(1_000_000), rand: () => 0.5 };
    const d = giant.start(['t0', 'g0', 'g1'].map((key) => ({ key, name: key, picture: null })), ctx) as LiveData<GiantHud>;
    const later = { ...ctx, now: new Date(1_020_000) };
    const told = (hud: unknown) => giant.runner!(d, { t: 'hud', hud }, later);
    const good = { home: ['g1', 'g1', 'zz', 't0'], caught: { g0: 3, zz: 1 }, at: { g0: 2 } };
    expect((told(good) as { data: typeof d }).data.hud).toEqual({ home: ['g1'], caught: { g0: 3, g1: 0 }, at: { g0: 2, g1: 0 } });
    for (const junk of [null, 'x', {}, { ...good, home: [1] }, { ...good, home: 'g1' }, { ...good, caught: { g0: -1 } }, { ...good, caught: [1] }, { ...good, at: { g0: 9 } }, { ...good, at: null }]) expect(told(junk)).toHaveProperty('error');
  });
});

describe('the balance', () => {
  it('prints the odds with ODDS set', () => {
    if (!process.env.ODDS) return;
    for (const [giants, goats] of [[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [2, 10], [3, 21]] as const) {
      const games = Array.from({ length: 150 }, (_, i) => play(giants, goats, i + 1));
      process.stdout.write(`${giants} v ${goats}: goats win ${Math.round((games.filter((g) => g.winner === 'b').length / 1.5))}%, ${Math.round(games.reduce((n, g) => n + g.seconds, 0) / 150)} s, ${(games.reduce((n, g) => n + g.caught, 0) / 150).toFixed(1)} caught\n`);
    }
  }, 120_000);

  it.each([[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [2, 10], [3, 21]] as const)('%i against %i is near even', (giants, goats) => {
    const games = Array.from({ length: 150 }, (_, i) => play(giants, goats, i + 1));
    const won = games.filter((g) => g.winner === 'b').length / games.length;
    expect(won).toBeGreaterThan(0.38);
    expect(won).toBeLessThan(0.7);
  }, 60_000);
});
