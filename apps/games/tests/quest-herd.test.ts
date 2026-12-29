/**
 * Hiding in the Herd (shared/quest/minigames/herd.ts): the herd and the sneaks in it, flags,
 * balloons, who wins and the marbles each sneak earns, what's told and what isn't, a TV that
 * takes over, and simple bots that play it at a few sizes to keep the odds about even.
 */
import { describe, expect, it } from 'vitest';
import type { Looking } from '../shared/party/activity';
import { LIVE_COUNT_MS, LIVE_HZ, liveRandom, type LiveData, type PadInput } from '../shared/quest/kits/live';
import { ALL_FLAGS, FLAG_R, HERD_H, HERD_RUN_MS, HERD_W, SAFE_BONUS, SPLASH_R, THROW_STEPS, balloonsFor, herd, herdSim, isDone, lineup, meAt, sneakBonus, sneaksNeeded, stride, wayOf, type HerdHud, type HerdState, type Spot } from '../shared/quest/minigames/herd';

const names = (n: number, p = 's') => Array.from({ length: n }, (_, i) => `${p}${i + 1}`);
const fresh = (sneaks: number, hunters = 1, seed = 7) => {
  const a = names(hunters, 'h');
  const b = names(sneaks);
  return { a, b, seed, hud: rules.hud(a, b) };
};
const rules = {
  hud: (a: string[], b: string[]): HerdHud =>
    (herd.start([...a, ...b].map((key) => ({ key, name: key, picture: null })), { now: new Date(0), rand: () => 0.5 }, { shape: 'few', a, b }) as LiveData<HerdHud>).hud,
};
const stick = (from: Spot, to: Spot): PadInput => ({ x: Math.sign(Math.round(to.x - from.x)) && to.x - from.x, y: to.y - from.y, n: 0 });
const goatOf = (s: HerdState, seat: string) => s.goats.find((g) => g.seat === seat)!;
const run = (s: HerdState, steps: number, input: (seat: string) => PadInput | null = () => null) => {
  for (let i = 0; i < steps && herdSim.winner(s) === null; i++) herdSim.step(s, input);
};
/** Presses the button once, with the crosshair already where it is. */
const throwOnce = (s: HerdState, seat: string) => {
  const n = s.hunters.find((h) => h.seat === seat)!.n ?? 0;
  herdSim.step(s, (k) => (k === seat ? { x: 0, y: 0, n } : null));
  herdSim.step(s, (k) => (k === seat ? { x: 0, y: 0, n: n + 1 } : null));
};

/** One bot game: sneaks walk to the flags with rests like the herd's, and hunters watch some of the goats near flags. */
function botGame(sneaks: number, hunters: number, seed: number): 'a' | 'b' {
  const s = herdSim.create(fresh(sneaks, hunters, seed), 0);
  const rand = liveRandom(seed ^ 0x5a5a);
  const plan = new Map(s.sneaks.map((k) => [k, { order: [0, 1, 2].sort(() => rand() - 0.5), rest: Math.floor(rand() * 180), walk: 0 }]));
  // What a hunter remembers: the flags each goat they were watching has been to.
  const seen = s.goats.map(() => 0);
  const watched = s.goats.map(() => rand() < 0.4);
  const aim = new Map(s.hunters.map((h) => [h.seat, { goat: -1, next: Math.floor((8 + rand() * 6) * LIVE_HZ), n: 0 }]));
  for (;;) {
    const w = herdSim.winner(s);
    if (w) return w;
    if (s.t % (12 * LIVE_HZ) === 0) watched.forEach((_, i) => (watched[i] = rand() < 0.4));
    s.goats.forEach((g, i) => s.flags.forEach((f, j) => watched[i] && Math.hypot(g.x - f.x, g.y - f.y) < FLAG_R && (seen[i]! |= 1 << j)));
    const pads = new Map<string, PadInput>();
    for (const k of s.sneaks) {
      const g = goatOf(s, k);
      const p = plan.get(k)!;
      const f = p.order.find((i) => !((s.reached[k] ?? 0) & (1 << i)));
      if (p.rest > 0) p.rest--;
      else if (p.walk > 0) p.walk--;
      else if (rand() < 0.5) p.rest = Math.floor((0.4 + rand() * 2.2) * LIVE_HZ);
      else p.walk = Math.floor((0.8 + rand() * 2) * LIVE_HZ);
      if (p.walk > 0 && f !== undefined) pads.set(k, stick(g, s.flags[f]!));
    }
    for (const h of s.hunters) {
      const a = aim.get(h.seat)!;
      if (a.goat < 0 && s.t >= a.next) {
        const bits = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
        // A goat that's glowing gold is a sneak who's safe: no use throwing at it.
        const live = s.goats.map((g, i) => ({ i, g, v: bits(seen[i]!) + rand() * 0.9 })).filter((x) => x.g.hit === null && !(x.g.seat && isDone(s, x.g.seat)));
        a.goat = live.sort((x, y) => y.v - x.v)[0]?.i ?? -1;
      }
      let pad = { x: 0, y: 0, n: a.n };
      const g = s.goats[a.goat];
      if (g) {
        const to = { x: g.x - h.x, y: g.y - 3 - h.y };
        const far = Math.hypot(to.x, to.y);
        if (far < 2) {
          pad = { x: 0, y: 0, n: ++a.n };
          a.goat = -1;
          // A throw every few seconds, sooner with lots of balloons to use up in the time left.
          a.next = s.t + Math.floor(Math.min((5 + rand() * 7) * LIVE_HZ, ((HERD_RUN_MS * LIVE_HZ) / 1000 - s.t) / Math.max(1, h.left)));
        } else pad = { x: to.x / Math.max(6, far), y: to.y / Math.max(6, far), n: a.n };
      }
      pads.set(h.seat, pad);
    }
    herdSim.step(s, (k) => pads.get(k) ?? null);
  }
}

describe('the herd', () => {
  it('is the same from the same seed and sticks, wherever the sneaks go and whoever’s hit', () => {
    const [x, y] = [0, 1].map(() => herdSim.create(fresh(4), 0));
    run(x!, 900);
    run(y!, 900);
    expect(JSON.stringify(x!.goats)).toBe(JSON.stringify(y!.goats));
    const z = herdSim.create(fresh(4), 0);
    const target = z.goats.find((g) => g.seat === null)!;
    Object.assign(z.hunters[0]!, { x: target.x, y: target.y - 3 });
    throwOnce(z, 'h1');
    expect(z.gone).toEqual([z.goats.indexOf(target)]);
    run(z, 898, (k) => (k === 's1' ? { x: 1, y: 0, n: 0 } : null));
    const spots = (s: HerdState) => s.goats.filter((g) => g.seat === null).map((g) => [g.x, g.y]);
    expect(spots(z)).toEqual(spots(x!));
  });

  it('stands apart, on the field and off the flags, with the sneaks anywhere in it', () => {
    for (const n of [2, 7, 23]) {
      const { goats, flags } = lineup({ cast: names(n), seed: 40 + n });
      expect(goats.filter((g) => g.seat).map((g) => g.seat).sort()).toEqual(names(n).sort());
      goats.forEach((g, i) => {
        expect(g.x > 4 && g.x < HERD_W - 4 && g.y > 7 && g.y < HERD_H - 3).toBe(true);
        for (const f of flags) expect(Math.hypot(g.x - f.x, g.y - f.y)).toBeGreaterThan(FLAG_R);
        goats.slice(0, i).forEach((o) => expect(Math.hypot(g.x - o.x, g.y - o.y)).toBeGreaterThan(3));
      });
    }
  });

  it('walks a sneak’s goat no faster than the computer’s, in the same eight ways, on the field', () => {
    const s = herdSim.create(fresh(2), 0);
    const speeds = { me: new Set<string>(), them: new Set<string>() };
    for (let i = 0; i < 1500; i++) {
      const was = s.goats.map((g) => ({ x: g.x, y: g.y }));
      herdSim.step(s, () => ({ x: Math.sin(i / 40), y: Math.cos(i / 55), n: 0 }));
      s.goats.forEach((g, j) => {
        if (g.x <= 4 || g.x >= HERD_W - 4 || g.y <= 7 || g.y >= HERD_H - 3) return;
        const d = Math.hypot(g.x - was[j]!.x, g.y - was[j]!.y);
        (g.seat ? speeds.me : speeds.them).add(d.toFixed(5));
      });
      s.goats.forEach((g) => expect(g.x >= 4 && g.x <= HERD_W - 4 && g.y >= 7 && g.y <= HERD_H - 3).toBe(true));
    }
    expect([...speeds.me].filter((d) => d !== '0.00000')).toEqual(['0.15000']);
    for (const d of speeds.me) expect(speeds.them.has(d)).toBe(true);
  });

  it('ignores a stick that’s hardly pushed', () => {
    expect(wayOf(null)).toBeNull();
    expect(wayOf({ x: 0.2, y: 0.1 })).toBeNull();
    expect(wayOf({ x: 1, y: 0 })).toBe(0);
    expect(wayOf({ x: 0, y: -1 })).toBe(6);
    expect(wayOf({ x: -0.7, y: 0.7 })).toBe(3);
  });
});

describe('flags and secrets', () => {
  it('rings a flag only a few seconds after a sneak reaches it, and tells nobody before', () => {
    const s = herdSim.create(fresh(3), 0);
    const g = goatOf(s, 's1');
    Object.assign(g, { x: s.flags[1]!.x, y: s.flags[1]!.y });
    herdSim.step(s, () => null);
    expect(s.reached.s1).toBe(2);
    expect(herdSim.hud(s).got.s1).toBe(0);
    run(s, 110);
    expect(herdSim.hud(s).got.s1).toBe(0);
    let rang = false;
    for (let i = 0; i < 140; i++) {
      herdSim.step(s, () => null);
      rang ||= s.events.some((e) => e.t === 'ring');
    }
    expect(rang).toBe(true);
    expect(herdSim.hud(s).got).toEqual({ s1: 2, s2: 0, s3: 0 });
  });

  it('never says where a sneak’s goat is, in the hud or any page’s view', () => {
    const { a, b } = fresh(3);
    const d = herd.start([...a, ...b].map((key) => ({ key, name: key, picture: null })), { now: new Date(0), rand: () => 0.3 }, { shape: 'few', a, b }) as LiveData<HerdHud>;
    expect(Object.keys(d.hud).sort()).toEqual(['cast', 'gone', 'got', 'left', 'out', 'takes']);
    const s = herdSim.create({ a, b, seed: d.seed, hud: d.hud }, 0);
    run(s, 600, (k) => (k === 's1' ? { x: 1, y: 1, n: 0 } : null));
    expect(Object.keys(herdSim.hud(s)).sort()).toEqual(['cast', 'gone', 'got', 'left', 'out', 'takes']);
    expect(herdSim.hud(s).gone).toEqual([]);
    const view = (seat: string | null) => herd.view(d, { seat, now: 0, tv: seat === null } as Looking) as object;
    for (const seat of [null, 'h1', 's1']) expect(Object.keys(view(seat)).sort()).toEqual(['a', 'b', 'endsIn', 'goIn', 'hud', 'phase', 'runMs', 'seed', 'winner']);
  });

  it('works out your own goat on your phone, from your stick alone', () => {
    const start = fresh(3);
    const s = herdSim.create(start, 0);
    const me = meAt({ cast: start.b, seed: start.seed }, 's2')!;
    expect(meAt({ cast: start.b, seed: start.seed }, 'h1')).toBeNull();
    for (let i = 0; i < 800; i++) {
      const pad = i % 200 < 120 ? { x: Math.cos(i / 90), y: Math.sin(i / 90), n: 0 } : { x: 0, y: 0, n: 0 };
      herdSim.step(s, (k) => (k === 's2' ? pad : null));
      stride(me, wayOf(pad));
    }
    expect([me.x, me.y, me.face]).toEqual([goatOf(s, 's2').x, goatOf(s, 's2').y, goatOf(s, 's2').face]);
  });
});

describe('balloons and winning', () => {
  it('splashes the goat under the crosshair: a sneak’s out, a computer’s runs off, and either way the balloon’s gone', () => {
    const s = herdSim.create(fresh(3), 0);
    const had = s.hunters[0]!.left;
    const g = goatOf(s, 's1');
    Object.assign(s.hunters[0]!, { x: g.x, y: g.y - 3 });
    throwOnce(s, 'h1');
    expect(herdSim.hud(s)).toMatchObject({ out: ['s1'], left: { h1: had - 1 }, gone: [] });
    // Too soon: nothing happens, and the balloon's kept.
    throwOnce(s, 'h1');
    expect(s.hunters[0]!.left).toBe(had - 1);
    // A splashed sneak doesn't walk.
    const at = { x: g.x, y: g.y };
    run(s, THROW_STEPS, (k) => (k === 's1' ? { x: 1, y: 0, n: 0 } : null));
    expect({ x: g.x, y: g.y }).toEqual(at);
    // Nothing there: wasted.
    s.goats.forEach((o) => Object.assign(o, { x: 5, y: 80, to: { x: 5, y: 80 }, wait: 999, going: false }));
    Object.assign(s.hunters[0]!, { x: 150, y: 20 });
    throwOnce(s, 'h1');
    expect(s.hunters[0]!.left).toBe(had - 2);
    expect(s.events.map((e) => e.t)).toContain('miss');
  });

  it('splashes every goat in the ring with one balloon, and none outside it or safe', () => {
    const s = herdSim.create(fresh(4), 0);
    const had = s.hunters[0]!.left;
    s.goats.forEach((o) => Object.assign(o, { x: 5, y: 80, to: { x: 5, y: 80 }, wait: 999, going: false }));
    const cpu = s.goats.findIndex((g) => g.seat === null);
    const put = (g: Spot, dx: number) => Object.assign(g, { x: 80 + dx, y: 43 });
    put(goatOf(s, 's1'), -SPLASH_R + 0.5);
    put(goatOf(s, 's2'), SPLASH_R - 0.5);
    put(s.goats[cpu]!, 1);
    put(goatOf(s, 's3'), SPLASH_R + 0.5);
    put(goatOf(s, 's4'), 0);
    s.reached.s4 = s.got.s4 = ALL_FLAGS;
    Object.assign(s.hunters[0]!, { x: 80, y: 40 });
    throwOnce(s, 'h1');
    expect(herdSim.hud(s)).toMatchObject({ out: expect.toSatisfy((o: string[]) => [...o].sort().join() === 's1,s2'), gone: [cpu], left: { h1: had - 1 } });
    expect(s.splashes).toHaveLength(1);
    expect(s.splashes[0]!.goats).toHaveLength(3);
    // One sound for the lot, a sneak's.
    expect(s.events.filter((e) => e.t === 'splash')).toEqual([{ t: 'splash', sneak: true }]);
  });

  it('doesn’t throw for a phone’s first word, or one that reloaded and counts from elsewhere', () => {
    const s = herdSim.create(fresh(3), 0);
    herdSim.step(s, () => ({ x: 0, y: 0, n: 500 }));
    herdSim.step(s, () => ({ x: 0, y: 0, n: 90_000 }));
    herdSim.step(s, () => ({ x: 0, y: 0, n: 3 }));
    expect(s.hunters[0]!.left).toBe(balloonsFor(3));
  });

  it('shows a sneak who’s been to every flag at once, and no balloon can touch them then', () => {
    const s = herdSim.create(fresh(3), 0);
    const g = goatOf(s, 's1');
    const rung: string[] = [];
    for (const f of s.flags) {
      Object.assign(g, f);
      herdSim.step(s, () => null);
      rung.push(...s.events.map((e) => e.t));
    }
    // The first two wait to ring; the last rings them all, then and there.
    expect(rung.filter((t) => t === 'safe')).toHaveLength(1);
    expect(herdSim.hud(s).got.s1).toBe(ALL_FLAGS);
    Object.assign(s.hunters[0]!, { x: g.x, y: g.y - 3 });
    s.goats.forEach((o) => o !== g && Object.assign(o, { x: 5, y: 80, to: { x: 5, y: 80 }, wait: 999, going: false }));
    throwOnce(s, 'h1');
    expect(herdSim.hud(s).out).toEqual([]);
    expect(s.events.map((e) => e.t)).toContain('miss');
  });

  it('goes on till every sneak is splashed or safe, then is the sneaks’ if two in three are safe', () => {
    expect([2, 3, 5, 7, 23].map(sneaksNeeded)).toEqual([2, 2, 4, 5, 16]);
    const s = herdSim.create(fresh(3), 0);
    s.reached.s1 = s.reached.s2 = s.got.s1 = s.got.s2 = ALL_FLAGS;
    run(s, 300);
    expect(s.over).toBeNull();
    goatOf(s, 's3').hit = s.t;
    run(s, 200);
    expect(herdSim.winner(s)).toBe('b');
  });

  it('is the hunters’ when every sneak is splashed, or too few are safe once the rest are', () => {
    const x = herdSim.create(fresh(2), 0);
    for (const g of x.goats) if (g.seat) g.hit = 0;
    run(x, 200);
    expect(herdSim.winner(x)).toBe('a');
    const y = herdSim.create(fresh(3), 0);
    y.reached.s1 = y.got.s1 = ALL_FLAGS;
    for (const k of ['s2', 's3']) goatOf(y, k).hit = 0;
    run(y, 200);
    expect(herdSim.winner(y)).toBe('a');
  });

  it('is the sneaks’ when the hunters run out of balloons, however many are splashed', () => {
    const s = herdSim.create(fresh(3), 0);
    for (const k of ['s1', 's2']) goatOf(s, k).hit = 0;
    s.hunters[0]!.left = 1;
    run(s, 200);
    expect(s.over).toBeNull();
    s.goats.forEach((o) => Object.assign(o, { x: 5, y: 80, to: { x: 5, y: 80 }, wait: 999, going: false }));
    Object.assign(s.hunters[0]!, { x: 150, y: 20 });
    throwOnce(s, 'h1');
    run(s, 200);
    expect(herdSim.winner(s)).toBe('b');
  });

  it('is still the hunters’ when their last balloon splashes the last sneak', () => {
    const s = herdSim.create(fresh(3), 0);
    for (const k of ['s1', 's2']) goatOf(s, k).hit = 0;
    const g = goatOf(s, 's3');
    Object.assign(s.hunters[0]!, { x: g.x, y: g.y - 3, left: 1 });
    throwOnce(s, 'h1');
    run(s, 200);
    expect(herdSim.winner(s)).toBe('a');
  });

  it('plays on while either hunter has a balloon', () => {
    const s = herdSim.create(fresh(5, 2), 0);
    s.hunters[0]!.left = 0;
    run(s, 200);
    expect(s.over).toBeNull();
    s.hunters[1]!.left = 0;
    run(s, 200);
    expect(herdSim.winner(s)).toBe('b');
  });

  it('is the hunters’ at time up', () => {
    const x = herdSim.create(fresh(3), 0);
    run(x, 100_000);
    expect(herdSim.winner(x)).toBe('a');
    expect((x.t * 1000) / LIVE_HZ).toBe(HERD_RUN_MS);
  });

  it('gives each sneak a marble a flag, and two more for staying dry', () => {
    expect([sneakBonus(0, false), sneakBonus(2, false), sneakBonus(3, true)]).toEqual([0, 2, 3 + SAFE_BONUS]);
    const ctx = { now: new Date(0), rand: () => 0.5 };
    const d = herd.start(['h1', 's1', 's2', 's3'].map((key) => ({ key, name: key, picture: null })), ctx, { shape: 'few', a: ['h1'], b: ['s1', 's2', 's3'] }) as LiveData<HerdHud>;
    const hud: HerdHud = { ...d.hud, out: ['s2'], got: { s1: ALL_FLAGS, s2: 3, s3: 1 } };
    const over = herd.runner!(d, { t: 'over', winner: 'b', hud }, { ...ctx, now: new Date(LIVE_COUNT_MS + 50_000) }) as { data: LiveData<HerdHud> };
    const done = herd.timeout(over.data, { ...ctx, now: new Date(LIVE_COUNT_MS + 70_000) })!;
    expect(herd.result(done)).toMatchObject({ side: 'b', bonus: { s1: 3 + SAFE_BONUS, s2: 2, s3: 1 + SAFE_BONUS } });
  });

  it('gives a hunter who leaves’ balloons to the other, and stops counting a sneak who leaves', () => {
    const s = herdSim.create(fresh(5, 2), 0);
    const all = s.hunters[0]!.left + s.hunters[1]!.left;
    expect(all).toBe(balloonsFor(5));
    herdSim.drop(s, 'h1');
    herdSim.drop(s, 's5');
    herdSim.step(s, () => null);
    const hud = herdSim.hud(s);
    expect(hud.left).toEqual({ h2: all });
    expect(Object.keys(hud.got)).toEqual(['s1', 's2', 's3', 's4']);
    expect(hud.out).toEqual([]);
  });
});

describe('the TV and the rules', () => {
  it('takes over mid-game: the herd where it would be, who’s out and what’s rung kept, the sneaks back at their start', () => {
    const start = fresh(4);
    const s = herdSim.create(start, 0);
    const g = goatOf(s, 's1');
    Object.assign(s.hunters[0]!, { x: g.x, y: g.y - 3 });
    throwOnce(s, 'h1');
    s.got.s2 = s.reached.s2 = 3;
    run(s, 598, (k) => (k === 's3' ? { x: 1, y: 0, n: 0 } : null));
    const hud = herdSim.hud(s);
    expect(hud.takes).toBe(0);
    const again = herdSim.create({ ...start, hud }, s.t);
    expect(herdSim.hud(again)).toEqual({ ...hud, takes: 1 });
    const spots = (x: HerdState) => x.goats.filter((o) => o.seat === null).map((o) => [o.x, o.y]);
    expect(spots(again)).toEqual(spots(s));
    const me = meAt({ cast: start.b, seed: start.seed }, 's3')!;
    expect(goatOf(again, 's3')).toMatchObject({ x: me.x, y: me.y });
  });

  it('deals the same herd to a TV that opens after someone left', () => {
    const start = fresh(4);
    const s = herdSim.create(start, 0);
    herdSim.drop(s, 's2');
    run(s, 300);
    const again = herdSim.create({ ...start, b: ['s1', 's3', 's4'], hud: herdSim.hud(s) }, 300);
    expect(again.goats.map((g) => g.seat)).toEqual(s.goats.map((g) => g.seat));
    expect(goatOf(again, 's2').hit).not.toBeNull();
    expect(herdSim.hud(again).out).toEqual([]);
  });

  it('keeps a second TV in step with the one running it', () => {
    const start = fresh(3);
    const s = herdSim.create(start, 0);
    run(s, 100);
    herdSim.sync!(s, { ...herdSim.hud(s), out: ['s2'], gone: [s.goats.findIndex((g) => g.seat === null)], got: { s1: 1, s2: 0, s3: 0 }, left: { h1: 1 } });
    expect(herdSim.hud(s)).toMatchObject({ out: ['s2'], got: { s1: 1 }, left: { h1: 1 } });
    expect(s.goats.filter((g) => g.hit !== null)).toHaveLength(2);
  });

  it('puts a TV that opened mid-game right, so taking over changes nothing for the phones', () => {
    const start = fresh(3);
    const lead = herdSim.create(start, 0);
    run(lead, 300, () => ({ x: 1, y: 0, n: 0 }));
    const late = herdSim.create({ ...start, hud: herdSim.hud(lead) }, 300);
    expect(goatOf(late, 's1').x).not.toBeCloseTo(goatOf(lead, 's1').x, 0);
    herdSim.sync!(late, herdSim.hud(lead));
    expect(herdSim.place!(late, herdSim.spots!(lead))).toBe(true);
    for (const k of ['s1', 's2', 's3']) expect(Math.hypot(goatOf(late, k).x - goatOf(lead, k).x, goatOf(late, k).y - goatOf(lead, k).y)).toBeLessThanOrEqual(3);
    expect(herdSim.hud(late).takes).toBe(0);
    // Spots about other people are left alone.
    expect(herdSim.place!(late, [1, 2])).toBe(false);
  });

  it('takes the TV’s word only when it makes sense, and only about people here', () => {
    const { a, b } = fresh(3);
    const d = herd.start([...a, ...b].map((key) => ({ key, name: key, picture: null })), { now: new Date(0), rand: () => 0.3 }, { shape: 'few', a, b }) as LiveData<HerdHud>;
    const ctx = { now: new Date(LIVE_COUNT_MS + 10), rand: () => 0.5 };
    const good: HerdHud = { cast: ['s1', 's2', 's3'], out: ['s1'], got: { s1: 3, s2: 7, s3: 0 }, left: { h1: 2 }, gone: [4], takes: 0 };
    expect(herd.runner!(d, { t: 'hud', hud: good }, ctx)).toMatchObject({ data: { hud: good } });
    expect(herd.runner!(d, { t: 'hud', hud: { ...good, out: ['s1', 'who'], got: { ...good.got, who: 1 } } }, ctx)).toMatchObject({ data: { hud: good } });
    for (const bad of [null, 7, {}, { ...good, cast: ['s1'] }, { ...good, cast: 5 }, { ...good, out: 's1' }, { ...good, out: [4] }, { ...good, got: { s1: 9 } }, { ...good, got: null }, { ...good, left: { h1: -1 } }, { ...good, gone: ['x'] }, { ...good, takes: 0.5 }])
      expect(herd.runner!(d, { t: 'hud', hud: bad }, ctx)).toHaveProperty('error');
    expect(herd.runner!(d, { t: 'over', winner: 'b', hud: good }, ctx)).toMatchObject({ data: { winner: 'b', phase: 'end' } });
  });

  it.each([
    [2, 1],
    [3, 1],
    [5, 1],
    [7, 1],
    [4, 2],
    [6, 2],
  ])('is about even between simple bots: %i sneaks, %i hunter(s)', (sneaks, hunters) => {
    const games = 150;
    let won = 0;
    for (let i = 0; i < games; i++) if (botGame(sneaks, hunters, 1000 + i * 17) === 'b') won++;
    if (process.env.HERD_ODDS) console.log(sneaks, hunters, (won / games).toFixed(2));
    expect(won / games).toBeGreaterThan(0.25);
    expect(won / games).toBeLessThan(0.75);
  }, 60_000);
});
