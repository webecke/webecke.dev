/**
 * Saucer Attack (shared/quest/minigames/saucer.ts): its rules, and its balance, played by
 * simple computer players: goats who notice a ring a moment late and run out of it, and UFOs
 * who chase a goat and drop where it's heading.
 */
import { describe, expect, it } from 'vitest';
import { LIVE_HZ, liveRandom, type PadInput } from '../shared/quest/kits/live';
import { FIELD_H, FIELD_W, FUSE, SAUCER_RUN_MS, blastAt, dropsPerSecond, goatsToLast, saucer, saucerSim, standing, type SaucerState } from '../shared/quest/minigames/saucer';

const seats = (prefix: string, n: number) => Array.from({ length: n }, (_, i) => `${prefix}${i}`);
const begin = (ufos: number, goats: number, seed = 7, at = 0, out: string[] = []) => saucerSim.create({ a: seats('u', ufos), b: seats('g', goats), seed, hud: { out } }, at);
const still = () => null;
const run = (s: SaucerState, seconds: number, input: (seat: string) => PadInput | null = still) => {
  for (let i = 0; i < seconds * LIVE_HZ; i++) saucerSim.step(s, input);
};

/** Plays a whole game with computer players. */
function play(ufos: number, goats: number, seed: number): { winner: 'a' | 'b'; seconds: number } {
  const s = begin(ufos, goats, seed);
  const rand = liveRandom(seed * 7919 + 13);
  // Each goat notices each bomb a moment late, a few hardly at all.
  const notices = new Map<string, number>();
  const wander = new Map<string, { x: number; y: number; till: number }>();
  const chase = new Map<string, { seat: string; till: number }>();
  const presses = new Map<string, number>();
  const input = (seat: string): PadInput => {
    const u = s.ufos.find((x) => x.seat === seat);
    if (u) {
      const up = standing(s);
      let c = chase.get(seat);
      if (!c || s.at > c.till || !up.some((g) => g.seat === c!.seat)) chase.set(seat, (c = { seat: up[Math.floor(rand() * up.length)]?.seat ?? '', till: s.at + 240 }));
      const g = up.find((x) => x.seat === c!.seat);
      if (!g) return { x: 0, y: 0, n: presses.get(seat) ?? 0 };
      const dx = g.x + g.vx * 0.5 - u.x;
      const dy = g.y + g.vy * 0.5 - u.y;
      const d = Math.hypot(dx, dy);
      if (d < 7 && u.wait <= 0 && rand() < 0.15) presses.set(seat, (presses.get(seat) ?? 0) + 1);
      return { x: (dx / Math.max(d, 1)) * Math.min(1, d / 8), y: (dy / Math.max(d, 1)) * Math.min(1, d / 8), n: presses.get(seat) ?? 0 };
    }
    const g = s.goats.find((x) => x.seat === seat)!;
    let x = 0;
    let y = 0;
    for (const b of s.bombs) {
      const key = `${b.id}:${seat}`;
      if (!notices.has(key)) notices.set(key, b.fuse - (rand() < 0.1 ? 0.75 : 0.25 + rand() * 0.25));
      const d = Math.hypot(g.x - b.x, g.y - b.y);
      if (b.fuse > notices.get(key)! || d > b.r + 4) continue;
      x += (g.x - b.x) / Math.max(d, 0.5);
      y += (g.y - b.y) / Math.max(d, 0.5);
    }
    if (!x && !y) {
      let w = wander.get(seat);
      if (!w || s.at > w.till) wander.set(seat, (w = { x: 15 + rand() * (FIELD_W - 30), y: 12 + rand() * (FIELD_H - 24), till: s.at + 60 + rand() * 120 }));
      x = (w.x - g.x) / 30;
      y = (w.y - g.y) / 30;
    }
    const len = Math.max(1, Math.hypot(x, y));
    return { x: x / len, y: y / len, n: 0 };
  };
  for (;;) {
    const winner = saucerSim.winner(s);
    if (winner) return { winner, seconds: s.at / LIVE_HZ };
    saucerSim.step(s, input);
  }
}

describe('the rules', () => {
  it('starts everyone on the field, apart, and says who is out already', () => {
    for (const goats of [2, 7, 21]) {
      const s = begin(1, goats, 3, 600, ['g1']);
      expect(standing(s)).toHaveLength(goats - 1);
      expect(saucerSim.hud(s)).toEqual({ out: ['g1'] });
      for (const g of s.goats) {
        expect(g.x > 0 && g.x < FIELD_W && g.y > 0 && g.y < FIELD_H).toBe(true);
        for (const o of s.goats) if (o !== g) expect(Math.hypot(o.x - g.x, o.y - g.y)).toBeGreaterThan(5);
      }
    }
  });

  it('drops one bomb a press, waits to reload, and knocks out a goat still in the ring', () => {
    const s = begin(1, 3);
    run(s, 2);
    expect(s.bombs).toHaveLength(0);
    const g = s.goats[0]!;
    Object.assign(s.ufos[0]!, { x: g.x, y: g.y });
    const press = (seat: string) => (seat === 'u0' ? { x: 0, y: 0, n: 1 } : null);
    run(s, 1, press);
    expect(s.bombs).toHaveLength(1); // one press, one bomb, however long it's held
    expect(g.out).toBe(false);
    run(s, FUSE - 0.9, press);
    expect(g.out).toBe(true);
    expect(saucerSim.hud(s).out).toContain('g0');
  });

  it('lets a goat who runs from the middle of the biggest ring get clear in time', () => {
    for (const [ufos, goats] of [[1, 2], [1, 7], [2, 6], [6, 18]] as const) {
      const s = begin(ufos, goats);
      s.at = 58 * LIVE_HZ;
      s.goats.forEach((g, i) => i && Object.assign(g, { out: true }));
      Object.assign(s.goats[0]!, { x: 60, y: 40 });
      s.safeTill = 0;
      s.bombs.push({ id: 99, seat: 'u0', x: 60, y: 40, r: blastAt(58, ufos, goats), fuse: FUSE });
      run(s, FUSE + 0.1, (seat) => (seat === 'g0' ? { x: 1, y: 0, n: 0 } : null));
      expect(s.goats[0]!.out).toBe(false);
    }
  });

  it('shares the bombs: two UFOs each wait twice as long as one', () => {
    const wait = (ufos: number) => {
      const s = begin(ufos, 6);
      run(s, 2);
      saucerSim.step(s, () => ({ x: 0, y: 0, n: 1 }));
      return s.ufos[0]!.reload;
    };
    expect(wait(2)).toBeCloseTo(wait(1) * 2, 2);
    expect(dropsPerSecond(7, 0)).toBeGreaterThan(dropsPerSecond(2, 0));
    expect(dropsPerSecond(7, 60)).toBeGreaterThan(dropsPerSecond(7, 0));
  });

  it('is won by the UFOs once too few goats stand, and by the goats at time', () => {
    expect([1, 2, 3, 4, 7, 21].map(goatsToLast)).toEqual([1, 1, 1, 2, 3, 7]);
    const s = begin(1, 7);
    for (const g of s.goats.slice(0, 4)) g.out = true;
    expect(saucerSim.winner(s)).toBeNull();
    s.goats[4]!.out = true;
    expect(saucerSim.winner(s)).toBe('a');
    const late = begin(1, 3);
    late.at = (SAUCER_RUN_MS / 1000) * LIVE_HZ;
    expect(saucerSim.winner(late)).toBe('b');
  });

  it('carries on when someone leaves', () => {
    const s = begin(2, 3);
    saucerSim.drop(s, 'g0');
    saucerSim.drop(s, 'u0');
    expect(standing(s)).toHaveLength(2);
    expect(saucerSim.winner(s)).toBeNull();
    saucerSim.drop(s, 'u1');
    expect(saucerSim.winner(s)).toBe('b');
  });

  it('follows another TV: out is what that one says, back in too', () => {
    const s = begin(1, 3);
    saucerSim.sync!(s, { out: ['g1', 'nobody'] });
    expect(standing(s).map((g) => g.seat)).toEqual(['g0', 'g2']);
    saucerSim.sync!(s, { out: [] });
    expect(standing(s)).toHaveLength(3);
  });

  it('plays the same from the same seed', () => {
    expect(play(1, 4, 11)).toEqual(play(1, 4, 11));
    expect(saucer.runsOn).toBe('tv');
  });
});

describe('the odds', () => {
  const GAMES = 80;
  it.each([[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [2, 10], [3, 9], [3, 21], [6, 18]])(
    '%i UFOs against %i goats come out about even, inside a minute',
    (ufos, goats) => {
      let wins = 0;
      for (let seed = 1; seed <= GAMES; seed++) {
        const r = play(ufos, goats, seed);
        if (r.winner === 'b') wins++;
        expect(r.seconds).toBeLessThanOrEqual(SAUCER_RUN_MS / 1000);
      }
      if (process.env.ODDS) process.stdout.write(`${ufos} v ${goats}: goats win ${Math.round((wins / GAMES) * 100)}%\n`);
      // Aimed at 45 to 60; the few games here give or take some.
      expect(wins / GAMES).toBeGreaterThanOrEqual(0.4);
      expect(wins / GAMES).toBeLessThanOrEqual(0.65);
    },
    60_000,
  );
});
