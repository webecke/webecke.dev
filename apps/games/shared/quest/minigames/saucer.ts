/**
 * Saucer Attack (docs/quest.md, "Two sides"): one or two UFOs bomb a field of goats, live on
 * the TV (the live kit, ../kits/live.ts). No React.
 *
 * - **Goats** run with the stick. **UFOs** fly with it too, and their button drops a bomb
 *   straight down. It takes `FUSE` seconds to land, with a ring on the grass the size of its
 *   blast, so a goat who sees it can always get clear. Any goat in the ring when it lands is out.
 * - **Reloading:** all the UFOs together drop so many bombs a second (`dropsPerSecond`): more
 *   against more goats, and more as time goes on. Two UFOs share it, so each reloads at half
 *   the speed. Blasts grow through the game too (`blastAt`).
 * - **The end:** the goats win if enough of them are standing when time runs out
 *   (`goatsToLast`, a third of them); the UFOs win the moment there are too few.
 *
 * tests/quest-saucer.test.ts plays it with simple computer players and holds each side's
 * chances near even.
 */
import { LIVE_HZ, liveGame, liveRandom, placeAll, spotsOf, type LiveSim, type PadInput } from '../kits/live';

export const SAUCER_RUN_MS = 60_000;
/** The field, in its own units. */
export const FIELD_W = 160;
export const FIELD_H = 92;
/** Units a second. */
export const GOAT_SPEED = 34;
export const UFO_SPEED = 46;
/** Seconds from a drop to the blast. */
export const FUSE = 1.15;
/** Seconds nobody can be hit, at the start and after a TV takes over mid-game. */
export const SAFE = 1.5;
/** A press this long before the next bomb is ready still counts, when it is. */
const EARLY = 0.35;
/** Goats stay this far apart, and off the hedge. */
const GOAT_R = 3;

export interface SaucerHud {
  /** Goats bombed, first out first. */
  out: string[];
}

export interface FieldGoat {
  seat: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Which way it last ran: 1 right, -1 left. */
  face: 1 | -1;
  out: boolean;
  /** Left the room. */
  gone: boolean;
}

export interface Ufo {
  seat: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds till it can drop again, and how long that whole wait is. */
  wait: number;
  reload: number;
  /** Presses heard, and seconds an early one is still good for. */
  heard: number;
  early: number;
  gone: boolean;
}

export interface Bomb {
  id: number;
  seat: string;
  x: number;
  y: number;
  r: number;
  /** Seconds left. */
  fuse: number;
}

export interface SaucerState {
  /** Steps since GO. */
  at: number;
  /** Nobody's hit before this step. */
  safeTill: number;
  goats: FieldGoat[];
  ufos: Ufo[];
  bombs: Bomb[];
  /** Who's out, first out first. */
  out: string[];
  nextBomb: number;
  /** The last blasts and knock-outs, for the TV to draw (`at`: the step). */
  blasts: { x: number; y: number; r: number; at: number }[];
  flung: { seat: string; x: number; y: number; dx: number; at: number }[];
  /** What this step did, for its sounds. */
  did: { drops: number; blasts: number; hits: number };
}

/** How many goats must last, of this many: a third of them, at least one. */
export const goatsToLast = (goats: number): number => Math.max(1, Math.ceil(goats / 3));

/** Bombs a second from all the UFOs together, `t` seconds in, against this many goats. */
export function dropsPerSecond(goats: number, t: number): number {
  return Math.min(2, 0.3 + 0.16 * goats) * (1 + (1.5 * Math.min(60, t)) / 60);
}

/** How big blasts are against 2, 3, 4, 5 and 6 or more goats, for near even chances (from the test's games). */
const SIZE = [0.9, 1.03, 1.01, 1.07, 1.11];

/** A blast's size `t` seconds in: a little smaller each when more UFOs drop them, since they spread out. */
export function blastAt(t: number, ufos: number, goats: number): number {
  const size = SIZE[clamp(goats, 2, 6) - 2]! - (ufos > 1 ? 0.04 * ufos : 0) + 0.003 * Math.max(0, goats - 7);
  return (14 + (9 * Math.min(60, t)) / 60) * size;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const herd = (s: SaucerState) => s.goats.filter((g) => !g.gone);
export const standing = (s: SaucerState) => herd(s).filter((g) => !g.out);

/** Speeds up or down toward where the stick points, `k` of the way each step. */
function steer(m: { x: number; y: number; vx: number; vy: number }, i: PadInput | null, speed: number, k: number, edge: number) {
  m.vx += ((i?.x ?? 0) * speed - m.vx) * k;
  m.vy += ((i?.y ?? 0) * speed - m.vy) * k;
  m.x = clamp(m.x + m.vx / LIVE_HZ, edge, FIELD_W - edge);
  m.y = clamp(m.y + m.vy / LIVE_HZ, edge, FIELD_H - edge);
}

export const saucerSim: LiveSim<SaucerState, PadInput, SaucerHud> = {
  create({ a, b, seed, hud }, at) {
    const rand = liveRandom(seed);
    // The herd starts spread round the middle, everyone somewhere of their own.
    const turn = rand() * Math.PI * 2;
    const rings = b.length > 9 ? 2 : 1;
    const goats = b.map((seat, i): FieldGoat => {
      const ring = rings === 2 && i % 2 ? 0.55 : 1;
      const angle = turn + (i * Math.PI * 2) / b.length;
      return { seat, x: FIELD_W / 2 + Math.cos(angle) * 48 * ring, y: FIELD_H * 0.55 + Math.sin(angle) * 28 * ring, vx: 0, vy: 0, face: Math.cos(angle) > 0 ? -1 : 1, out: hud.out.includes(seat), gone: false };
    });
    const ufos = a.map((seat, i): Ufo => ({ seat, x: (FIELD_W * (i + 1)) / (a.length + 1), y: 12, vx: 0, vy: 0, wait: SAFE * 0.5 + i * 0.3, reload: SAFE * 0.5 + i * 0.3, heard: 0, early: 0, gone: false }));
    return { at, safeTill: at + SAFE * LIVE_HZ, goats, ufos, bombs: [], out: hud.out.filter((k) => b.includes(k)), nextBomb: 1, blasts: [], flung: [], did: { drops: 0, blasts: 0, hits: 0 } };
  },

  step(s, input) {
    s.at++;
    const t = s.at / LIVE_HZ;
    const dt = 1 / LIVE_HZ;
    s.did = { drops: 0, blasts: 0, hits: 0 };
    const up = standing(s);
    for (const g of up) {
      steer(g, input(g.seat), GOAT_SPEED, 0.22, GOAT_R);
      if (Math.abs(g.vx) > 3) g.face = g.vx > 0 ? 1 : -1;
    }
    // Goats shoulder each other aside, so nobody hides behind anybody.
    for (let i = 0; i < up.length; i++)
      for (let j = i + 1; j < up.length; j++) {
        const [p, q] = [up[i]!, up[j]!];
        const dx = q.x - p.x || 0.01;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        const push = (GOAT_R * 2 - d) / 2;
        if (push <= 0) continue;
        p.x = clamp(p.x - (dx / d) * push, GOAT_R, FIELD_W - GOAT_R);
        p.y = clamp(p.y - (dy / d) * push, GOAT_R, FIELD_H - GOAT_R);
        q.x = clamp(q.x + (dx / d) * push, GOAT_R, FIELD_W - GOAT_R);
        q.y = clamp(q.y + (dy / d) * push, GOAT_R, FIELD_H - GOAT_R);
      }

    const flying = s.ufos.filter((u) => !u.gone);
    for (const u of flying) {
      const i = input(u.seat);
      steer(u, i, UFO_SPEED, 0.09, 4);
      u.wait = Math.max(0, u.wait - dt);
      u.early = Math.max(0, u.early - dt);
      const n = i?.n ?? u.heard;
      if (n > u.heard) u.early = EARLY;
      u.heard = Math.max(u.heard, n);
      if (u.wait > 0 || u.early <= 0) continue;
      u.early = 0;
      u.wait = u.reload = flying.length / dropsPerSecond(herd(s).length, t);
      s.bombs.push({ id: s.nextBomb++, seat: u.seat, x: u.x, y: u.y, r: blastAt(t, flying.length, herd(s).length), fuse: FUSE });
      s.did.drops++;
    }

    for (const b of s.bombs) {
      b.fuse -= dt;
      if (b.fuse > 0) continue;
      s.did.blasts++;
      s.blasts.push({ x: b.x, y: b.y, r: b.r, at: s.at });
      if (s.at < s.safeTill) continue;
      for (const g of standing(s)) {
        if (Math.hypot(g.x - b.x, g.y - b.y) > b.r) continue;
        g.out = true;
        s.out.push(g.seat);
        s.flung.push({ seat: g.seat, x: g.x, y: g.y, dx: g.x >= b.x ? 1 : -1, at: s.at });
        s.did.hits++;
      }
    }
    s.bombs = s.bombs.filter((b) => b.fuse > 0);
    s.blasts = s.blasts.filter((b) => s.at - b.at < 4 * LIVE_HZ);
    s.flung = s.flung.filter((f) => s.at - f.at < 3 * LIVE_HZ);
  },

  drop(s, seat) {
    for (const m of [...s.goats, ...s.ufos]) if (m.seat === seat) m.gone = true;
    s.out = s.out.filter((k) => k !== seat);
  },

  hud: (s) => ({ out: [...s.out] }),

  // A TV that isn't running it: who's out is what the running one says.
  sync(s, hud) {
    s.out = hud.out.filter((k) => s.goats.some((g) => g.seat === k && !g.gone));
    for (const g of s.goats) {
      const out = s.out.includes(g.seat);
      if (out && !g.out) s.flung.push({ seat: g.seat, x: g.x, y: g.y, dx: 1, at: s.at });
      g.out = out;
    }
  },

  spots: (s) => spotsOf([...herd(s), ...s.ufos.filter((u) => !u.gone)]),
  place: (s, spots) => placeAll([...herd(s), ...s.ufos.filter((u) => !u.gone)], spots, 8),

  winner(s) {
    if (standing(s).length < goatsToLast(herd(s).length)) return 'a';
    if (s.ufos.every((u) => u.gone) || s.at >= (SAUCER_RUN_MS / 1000) * LIVE_HZ) return 'b';
    return null;
  },
};

export const saucer = liveGame<SaucerHud>({
  id: 'saucer',
  name: 'Saucer Attack',
  how: 'UFOs, bomb the goats. Goats, get out of the rings before the bombs land, and last a minute.',
  controls: 'Stick to move. UFOs, tap Drop',
  tips: [
    'A ring on the grass is where a bomb will land. Be out of it when it does.',
    'The goats win if enough of them last the whole minute. The TV says how many.',
    'UFOs, bomb where the goats are heading, not where they are.',
    'Bombs come faster and blow up bigger as time goes on.',
    'Two UFOs reload at half the speed, so take turns.',
  ],
  sides: {
    shape: 'few',
    a: { one: 'UFO', many: 'UFOs', how: 'Fly over the goats and bomb them before the minute is up.' },
    b: { one: 'Goat', many: 'Goats', how: 'Run! Keep out of the rings till the minute is up.' },
  },
  min: 3,
  runMs: SAUCER_RUN_MS,
  onTime: 'b',
  hud: () => ({ out: [] }),
  parseHud(raw, d) {
    const out = (raw as { out?: unknown } | null)?.out;
    if (!Array.isArray(out) || !out.every((k) => typeof k === 'string')) return null;
    // Someone who has just left may still be on the TV's list.
    return { out: [...new Set(out as string[])].filter((k) => d.b.includes(k)) };
  },
});
