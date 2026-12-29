/**
 * Saucer Attack (shared/quest/minigames/saucer.ts): its rules, and its balance, played by
 * simple computer players: goats who notice a mark a moment late and run out of it the
 * shorter way, mostly jumping (not always on time) if they won't make it, and UFOs who chase a goat and drop where it's heading.
 */
import { describe, expect, it } from 'vitest';
import { LIVE_HZ, liveRandom, type PadInput } from '../shared/quest/kits/live';
import { FALL, FIELD_W, FLY_HIGH, FLY_LOW, GOAT_SPEED, WINDED, SAUCER_RUN_MS, blastAt, bombAt, dropsPerSecond, goatsToLast, landing, saucer, saucerSim, standing, type Bomb, type SaucerState } from '../shared/quest/minigames/saucer';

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
  // When each goat jumps a bomb it can't outrun: seconds before it lands, or never.
  const jumps = new Map<string, number>();
  const wander = new Map<string, { x: number; till: number }>();
  const chase = new Map<string, { seat: string; till: number }>();
  const presses = new Map<string, number>();
  const press = (seat: string) => presses.set(seat, (presses.get(seat) ?? 0) + 1);
  const input = (seat: string): PadInput => {
    const n = () => presses.get(seat) ?? 0;
    const u = s.ufos.find((x) => x.seat === seat);
    if (u) {
      const up = standing(s);
      let c = chase.get(seat);
      if (!c || s.at > c.till || !up.some((g) => g.seat === c!.seat)) chase.set(seat, (c = { seat: up[Math.floor(rand() * up.length)]?.seat ?? '', till: s.at + 240 }));
      const g = up.find((x) => x.seat === c!.seat);
      if (!g) return { x: 0, y: 0, n: n() };
      const d = g.x + g.vx * 0.4 - landing(u);
      if (Math.abs(d) < 8 && u.wait <= 0 && rand() < 0.12) press(seat);
      return { x: Math.max(-1, Math.min(1, d / 10)), y: Math.sin(s.at / 90), n: n() };
    }
    const g = s.goats.find((x) => x.seat === seat)!;
    // The marks it's noticed and is in or about to be, and the clear ground nearest it.
    const seen: Bomb[] = [];
    for (const b of s.bombs) {
      const key = `${b.id}:${seat}`;
      if (!notices.has(key)) notices.set(key, b.fuse - (rand() < 0.1 ? 0.75 : 0.25 + rand() * 0.25));
      if (b.fuse <= notices.get(key)!) seen.push(b);
    }
    const inside = (x: number) => seen.some((b) => Math.abs(x - b.x) < b.r + 1.5);
    if (inside(g.x)) {
      let to = g.x;
      for (let d = 1; d < FIELD_W; d++) {
        const ways = [g.x - d, g.x + d].filter((x) => x > 5 && x < FIELD_W - 5 && !inside(x));
        if (ways.length) {
          to = ways[Math.floor(rand() * ways.length)]!;
          break;
        }
      }
      for (const b of seen) {
        const key = `${b.id}:${seat}`;
        if (!jumps.has(key)) jumps.set(key, rand() < 0.3 ? -1 : 0.02 + rand() * 0.6);
        // Still in it when it lands, however it runs?
        const trapped = b.r - Math.abs(g.x - b.x) > GOAT_SPEED * b.fuse;
        if (b.fuse > jumps.get(key)! || !trapped) continue;
        jumps.set(key, -1);
        press(seat);
      }
      return { x: Math.sign(to - g.x), y: 0, n: n() };
    }
    let w = wander.get(seat);
    if (!w || s.at > w.till) wander.set(seat, (w = { x: 12 + rand() * (FIELD_W - 24), till: s.at + 60 + rand() * 120 }));
    const x = Math.max(-1, Math.min(1, (w.x - g.x) / 25));
    return { x: inside(g.x + Math.sign(x) * 6) ? 0 : x, y: 0, n: n() };
  };
  for (;;) {
    const winner = saucerSim.winner(s);
    if (winner) return { winner, seconds: s.at / LIVE_HZ };
    saucerSim.step(s, input);
  }
}

describe('the rules', () => {
  it('starts everyone along the ground, none behind another, and says who is out already', () => {
    for (const goats of [2, 7, 21, 23]) {
      const s = begin(1, goats, 3, 600, ['g1']);
      expect(standing(s)).toHaveLength(goats - 1);
      expect(saucerSim.hud(s)).toEqual({ out: ['g1'] });
      for (const g of s.goats) {
        expect(g.x > 8 && g.x < FIELD_W - 8 && g.y === 0 && g.row < s.rows).toBe(true);
        for (const o of s.goats) if (o !== g && o.row === g.row) expect(Math.abs(o.x - g.x)).toBeGreaterThan(9);
      }
    }
  });

  it('drops one bomb a press, waits to reload, and knocks out a goat still under it, whatever its row', () => {
    const s = begin(1, 3);
    run(s, 2);
    expect(s.bombs).toHaveLength(0);
    s.goats.forEach((g, i) => Object.assign(g, { x: i === 2 ? 20 : 80, row: i }));
    Object.assign(s.ufos[0]!, { x: 80, y: FLY_HIGH });
    const press = (seat: string) => (seat === 'u0' ? { x: 0, y: 0, n: 1 } : null);
    run(s, 1, press);
    expect(s.bombs).toHaveLength(1); // one press, one bomb, however long it's held
    expect(standing(s)).toHaveLength(3);
    run(s, FALL - 0.9, press);
    expect(saucerSim.hud(s).out.sort()).toEqual(['g0', 'g1']);
  });

  it('keeps UFOs in the sky, and their bombs carry some of their speed to the mark', () => {
    const s = begin(1, 3);
    const fly = (y: number) => (seat: string) => (seat === 'u0' ? { x: 1, y, n: 0 } : null);
    run(s, 0.5, fly(1));
    const u = s.ufos[0]!;
    expect(landing(u)).toBeGreaterThan(u.x + 5);
    const mark = landing({ ...u });
    s.at = 2 * LIVE_HZ;
    u.wait = 0;
    saucerSim.step(s, (seat) => (seat === 'u0' ? { x: 1, y: 1, n: 1 } : null));
    const b = s.bombs[0]!;
    expect(b.x).toBeCloseTo(mark, -1);
    expect(bombAt(b).y).toBeCloseTo(u.y, 0);
    expect(bombAt({ ...b, fuse: 0 })).toEqual({ x: b.x, y: 0 });
    run(s, 4, fly(1));
    expect(u.y).toBe(FLY_LOW);
    run(s, 4, fly(-1));
    expect(u.y).toBe(FLY_HIGH);
    expect(landing(u)).toBeLessThan(FIELD_W);
  });

  it('clears a blast with a jump just before it lands, even right under it', () => {
    const jumper = (x: number, fuse: number | null) => {
      const s = begin(1, 3);
      s.at = 10 * LIVE_HZ;
      Object.assign(s.goats[0]!, { x });
      s.bombs.push({ id: 9, seat: 'u0', from: { x: 80, y: FLY_HIGH }, x: 80, r: 14, fall: FALL, fuse: 1 });
      let jumps = 0;
      for (let i = 0; i < 2 * LIVE_HZ; i++) {
        const jump = fuse !== null && i >= (1 - fuse) * LIVE_HZ;
        saucerSim.step(s, (seat) => (seat === 'g0' ? { x: 0, y: 0, n: jump ? 1 : 0 } : null));
        jumps += s.did.jumps;
      }
      return { out: s.goats[0]!.out, jumps };
    };
    for (const x of [80, 86, 92]) {
      expect(jumper(x, null)).toEqual({ out: true, jumps: 0 });
      for (const fuse of [0.2, 0.3, 0.45]) expect(jumper(x, fuse)).toEqual({ out: false, jumps: 1 });
      // Back on the ground already, or hardly off it.
      expect(jumper(x, 0.75).out).toBe(true);
      expect(jumper(x, 0.05).out).toBe(true);
    }
  });

  it('needs a moment after landing before it jumps again', () => {
    const s = begin(1, 3);
    const at: number[] = [];
    for (let i = 0; i < 4 * LIVE_HZ; i++) {
      saucerSim.step(s, (seat) => (seat === 'g0' ? { x: 0, y: 0, n: i + 1 } : null));
      if (s.did.jumps) at.push(i / LIVE_HZ);
    }
    expect(at.length).toBeGreaterThan(2);
    // In the air for about 0.64 seconds, then winded.
    for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThan(0.6 + WINDED - 0.02);
  });

  it('lets a goat who runs from the middle of the biggest blast get clear in time', () => {
    for (const [ufos, goats] of [[1, 2], [1, 3], [1, 7], [2, 6], [6, 18]] as const) {
      const s = begin(ufos, goats);
      s.at = SAUCER_RUN_MS / 1000 * LIVE_HZ;
      s.goats.forEach((g, i) => i && Object.assign(g, { out: true }));
      Object.assign(s.goats[0]!, { x: 60 });
      s.safeTill = 0;
      const fall = FALL * Math.sqrt(FLY_LOW / FLY_HIGH);
      s.bombs.push({ id: 99, seat: 'u0', from: { x: 60, y: FLY_LOW }, x: 60, r: blastAt(SAUCER_RUN_MS / 1000, ufos, goats), fall, fuse: fall });
      // Not at once: a third of a second to see it.
      run(s, 0.33);
      run(s, FALL, (seat) => (seat === 'g0' ? { x: 1, y: 0, n: 0 } : null));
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
  const GAMES = Number(process.env.GAMES ?? 80);
  it.each([[1, 2], [1, 3], [1, 5], [1, 7], [2, 4], [2, 6], [2, 10], [3, 9], [3, 21], [6, 18]])(
    '%i UFOs against %i goats come out about even, in time',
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
