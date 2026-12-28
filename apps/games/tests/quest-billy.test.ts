/**
 * Big Billy (shared/quest/minigames/billy.ts): its rules, and its balance, played by simple
 * computer players: goats who get behind Billy and charge, and Billies who chase the nearest
 * goat and keep off the edge. The goats win about two in three, since people found Billy too
 * easy when the computer's goats won half.
 */
import { describe, expect, it } from 'vitest';
import { LIVE_HZ, liveRandom, type PadInput } from '../shared/quest/kits/live';
import { BACK, BILLY_RUN_MS, CRUMBLES, CRUMBLE_BY, TOP_R, billies, billy, billySim, billySize, shoveOn, edgeAt, goats, type BillyHud, type BillyState } from '../shared/quest/minigames/billy';

const seats = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const begin = (big: number, small: number, seed = 7, at = 0, hud: BillyHud = { down: [], out: [] }) => billySim.create({ a: seats('u', big), b: seats('g', small), seed, hud }, at);
const run = (s: BillyState, seconds: number, input: (seat: string) => PadInput | null = () => null) => {
  for (let i = 0; i < seconds * LIVE_HZ; i++) billySim.step(s, input);
};
const of = (s: BillyState, seat: string) => s.all.find((g) => g.seat === seat)!;
const put = (s: BillyState, seat: string, x: number, y: number, more = {}) => Object.assign(of(s, seat), { x, y, vx: 0, vy: 0, ...more });

/** Plays a whole game with computer players. */
function play(big: number, small: number, seed: number): { winner: 'a' | 'b'; seconds: number } {
  const s = begin(big, small, seed);
  const rand = liveRandom(seed * 7919 + 13);
  const presses = new Map<string, number>();
  const minds = new Map<string, { off: number; till: number; to: string; x: number; y: number; next: number }>();
  const input = (seat: string): PadInput => {
    const g = of(s, seat);
    let m = minds.get(seat);
    // People look up and decide a few times a second, not every step.
    if (m && s.at < m.next) return { x: m.x, y: m.y, n: presses.get(seat) ?? 0 };
    const others = (g.big ? goats(s) : billies(s)).filter((o) => !o.off);
    if (!m || s.at > m.till || !others.some((o) => o.seat === m!.to)) {
      const near = [...others].sort((a, b) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y));
      minds.set(seat, (m = { off: (rand() - 0.5) * 0.9, till: s.at + 90 + rand() * 90, to: (rand() < 0.75 ? near[0] : near.at(-1))?.seat ?? '', x: 0, y: 0, next: 0 }));
    }
    m.next = s.at + 8 + Math.floor(rand() * 8);
    const to = others.find((o) => o.seat === m!.to);
    if (!to || g.off) return { x: (m.x = 0), y: (m.y = 0), n: presses.get(seat) ?? 0 };
    const edge = edgeAt(s.at / LIVE_HZ);
    const mine = Math.hypot(g.x, g.y);
    const d = Math.hypot(to.x - g.x, to.y - g.y);
    let [x, y] = [(to.x - g.x) / d, (to.y - g.y) / d];
    const press = () => presses.set(seat, (presses.get(seat) ?? 0) + 1);
    if (g.big) {
      if (mine > edge * 0.62) (x = -g.x / mine), (y = -g.y / mine);
      else if (d < 22 && g.rest <= 0 && rand() < 0.4) press();
    } else {
      const his = Math.hypot(to.x, to.y);
      // Billy's outward way; a goat wants to be on the inside of him, and then to charge out.
      const [ox, oy] = his < 6 ? [x, y] : [to.x / his, to.y / his];
      const lined = x * ox + y * oy;
      if (lined > 0.45 && d < 20) {
        if (g.rest <= 0 && rand() < 0.5) press();
        else if (g.rest > 0.3 && d < 15) (x = -x), (y = -y);
      } else {
        const turn = Math.atan2(oy, ox) + m.off;
        const [ax, ay] = [to.x - Math.cos(turn) * 17 - g.x, to.y - Math.sin(turn) * 17 - g.y];
        const l = Math.max(1, Math.hypot(ax, ay));
        (x = ax / l), (y = ay / l);
        if (mine > edge * 0.85) (x = -g.x / mine), (y = -g.y / mine);
      }
    }
    return { x: (m.x = x), y: (m.y = y), n: presses.get(seat) ?? 0 };
  };
  for (;;) {
    const winner = billySim.winner(s);
    if (winner) return { winner, seconds: s.at / LIVE_HZ };
    billySim.step(s, input);
  }
}

describe('the rules', () => {
  it('starts everyone on the top, apart', () => {
    for (const [big, small] of [[1, 2], [2, 6], [3, 21]] as const) {
      const s = begin(big, small);
      for (const g of s.all) {
        expect(Math.hypot(g.x, g.y)).toBeLessThan(TOP_R - 3);
        for (const o of s.all) if (o !== g) expect(Math.hypot(o.x - g.x, o.y - g.y)).toBeGreaterThan((o.big || g.big ? billySize(big) : 3) + 3);
      }
      run(s, 1);
      expect(billySim.hud(s)).toEqual({ down: [], out: [] });
    }
  });

  it('charges once a press, however long the button’s held, then rests', () => {
    const s = begin(1, 2);
    let n = 0;
    for (let i = 0; i < 4 * LIVE_HZ; i++) {
      billySim.step(s, (k) => (k === 'g0' ? { x: 0, y: 0, n: 1 } : null));
      n += s.did.charges;
    }
    expect(n).toBe(1);
  });

  it('sends a small goat flying off the edge, where Billy hardly moves', () => {
    const s = begin(1, 2);
    put(s, 'u0', 20, 0);
    put(s, 'g0', 32, 0);
    put(s, 'g1', -40, 0);
    const right = (k: string) => (k === 'u0' ? { x: 1, y: 0, n: 1 } : null);
    run(s, 0.4, right);
    run(s, 1.2);
    expect(of(s, 'u0').off).toBe(false);
    expect(billySim.hud(s)).toEqual({ down: ['g0'], out: [] });
    expect(billySim.winner(s)).toBeNull();
    // Back up a few seconds later, away from Billy.
    run(s, BACK);
    expect(of(s, 'g0').off).toBe(false);
    expect(Math.sign(of(s, 'g0').x)).toBe(-1);
  });

  it('takes a good charge near the edge, or several, to shove Billy off', () => {
    const charge = (x: number, goatsIn: number) => {
      const s = begin(1, 4);
      put(s, 'u0', x, 0);
      for (let i = 0; i < 4; i++) i < goatsIn ? put(s, `g${i}`, x - 16, (i - (goatsIn - 1) / 2) * 7) : put(s, `g${i}`, -40, (i - 2) * 8);
      run(s, 1, (k) => (k[0] === 'g' && Number(k[1]) < goatsIn ? { x: 1, y: 0, n: 1 } : null));
      return of(s, 'u0').off;
    };
    expect(charge(20, 1)).toBe(false);
    expect(charge(TOP_R - 1, 1)).toBe(true);
    // A step further in one isn't enough, but two at once are.
    const from = Array.from({ length: 20 }, (_, i) => TOP_R - 2 - i).find((x) => !charge(x, 1))!;
    expect(charge(from, 2)).toBe(true);
  });

  it('crumbles a ring at a time, taking whoever stands on it', () => {
    expect([0, 13.9, 14, 60].map(edgeAt)).toEqual([TOP_R, TOP_R, TOP_R - CRUMBLE_BY, TOP_R - CRUMBLE_BY * CRUMBLES.length]);
    const s = begin(1, 2);
    s.at = CRUMBLES[0]! * LIVE_HZ - 2;
    put(s, 'g0', TOP_R - 2, 0);
    billySim.step(s, () => null);
    expect(of(s, 'g0').off).toBe(false);
    billySim.step(s, () => null);
    expect(s.did).toMatchObject({ crumbled: true, falls: 1 });
  });

  it('is the goats’ once every Billy’s off, and the Billies’ only at time', () => {
    const s = begin(2, 4);
    of(s, 'u0').off = true;
    expect(billySim.winner(s)).toBeNull();
    of(s, 'u1').off = true;
    run(s, 0.5);
    expect(billySim.winner(s)).toBeNull(); // a moment to see the fall
    run(s, 1);
    expect(billySim.winner(s)).toBe('b');
    // Every goat off at once wins Billy nothing: they climb back up.
    const t = begin(1, 2);
    for (const k of ['g0', 'g1']) Object.assign(of(t, k), { off: true, back: BACK });
    run(t, 1.5);
    expect(billySim.winner(t)).toBeNull();
    run(t, BACK);
    expect(billySim.hud(t).down).toEqual([]);
    const late = begin(1, 2);
    late.at = (BILLY_RUN_MS / 1000) * LIVE_HZ - 1;
    billySim.step(late, () => null);
    expect(billySim.winner(late)).toBe('a');
    expect(billy.runsOn).toBe('tv');
  });

  it('carries on when someone leaves', () => {
    const s = begin(2, 3);
    billySim.drop(s, 'g0');
    billySim.drop(s, 'u0');
    expect(billySim.winner(s)).toBeNull();
    expect(shoveOn(goats(s).length, billies(s).length)).toBe(shoveOn(2, 1));
    billySim.drop(s, 'u1');
    run(s, 1.5);
    expect(billySim.winner(s)).toBe('b');
  });

  it('takes over mid-game: who’s off kept, the edge where it is, everyone else on the top', () => {
    const s = begin(2, 5, 7, 45 * LIVE_HZ, { down: ['g1'], out: ['u0'] });
    expect(billySim.hud(s)).toEqual({ down: ['g1'], out: ['u0'] });
    run(s, 1);
    expect(billySim.hud(s)).toEqual({ down: ['g1'], out: ['u0'] });
    run(s, BACK);
    expect(billySim.hud(s)).toEqual({ down: [], out: ['u0'] });
  });

  it('follows another TV: who’s off is what that one says, and where they are', () => {
    const lead = begin(1, 3);
    const s = begin(1, 3);
    run(lead, 2, (k) => (k === 'g0' ? { x: 0, y: 1, n: 0 } : null));
    billySim.sync!(s, { down: ['g1'], out: [] });
    expect(billySim.hud(s).down).toEqual(['g1']);
    expect(billySim.place!(s, billySim.spots!(lead))).toBe(true);
    expect(Math.hypot(of(s, 'g0').x - of(lead, 'g0').x, of(s, 'g0').y - of(lead, 'g0').y)).toBeLessThanOrEqual(6);
    // One this TV thought had fallen is back on the top.
    put(s, 'u0', 60, 0, { off: true });
    billySim.sync!(s, { down: [], out: [] });
    expect(of(s, 'u0').off).toBe(false);
    expect(Math.hypot(of(s, 'u0').x, of(s, 'u0').y)).toBeLessThan(TOP_R);
    expect(billySim.place!(s, [1, 2])).toBe(false);
  });

  it('takes the TV’s word only when it makes sense, and only about people here', () => {
    const d = billy.start(['u', 'g', 'h'].map((key) => ({ key, name: key, picture: null })), { now: new Date(0), rand: () => 0.5 }, { shape: 'few', a: ['u'], b: ['g', 'h'] });
    const told = (hud: unknown) => billy.runner!(d, { t: 'hud', hud }, { now: new Date(20_000), rand: () => 0.5 });
    expect(told({ down: ['g', 'u', 'nobody'], out: ['u', 'h'] })).toMatchObject({ data: { hud: { down: ['g'], out: ['u'] } } });
    for (const junk of [null, 5, {}, { down: ['g'] }, { down: 'g', out: [] }, { down: [1], out: [] }]) expect(told(junk)).toHaveProperty('error');
  });

  it('plays the same from the same seed', () => {
    expect(play(1, 4, 11)).toEqual(play(1, 4, 11));
  });
});

describe('the odds', () => {
  const GAMES = 100;
  it.each([[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [2, 10], [3, 9], [3, 21], [6, 18]])(
    '%i big against %i small goes the goats’ way about two games in three, inside a minute',
    (big, small) => {
      let wins = 0;
      let long = 0;
      for (let seed = 1; seed <= GAMES; seed++) {
        const r = play(big, small, seed);
        if (r.winner === 'b') wins++;
        long += r.seconds;
        expect(r.seconds).toBeLessThanOrEqual(BILLY_RUN_MS / 1000);
      }
      if (process.env.ODDS) process.stdout.write(`${big} v ${small}: goats win ${Math.round((wins / GAMES) * 100)}%, ${Math.round(long / GAMES)}s\n`);
      // Aimed at about 70: people playing goats work together less well than these do, and Billy was far too easy when this was even. The few games here give or take some.
      expect(wins / GAMES).toBeGreaterThanOrEqual(0.55);
      expect(wins / GAMES).toBeLessThanOrEqual(0.88);
    },
    60_000,
  );
});
