/**
 * Saucer Attack (docs/quest.md, "Two sides"): one or two UFOs bomb the goats, live on the TV
 * (the live kit, ../kits/live.ts). Seen from the side: UFOs up in the sky, goats along a strip
 * of ground. No React.
 *
 * - **Goats** run left and right with the stick, and their button jumps. They stand in a few
 *   `row`s, front to back, only so they don't hide each other: a row changes nothing else.
 * - **UFOs** fly with the stick, mostly side to side, and their button drops a bomb. It falls for
 *   about a second (a little sooner from lower down) and carries some of the UFO's speed. A mark
 *   on the ground shows where it lands and how wide its blast is from the moment it drops, so
 *   a goat who sees it can get clear.
 * - **A blast** rolls low along the ground: any goat in its mark when it lands is out, whatever
 *   its row, unless it's in the air (`CLEAR`). So a jump at the right moment always saves a goat,
 *   even right under the bomb. Landing leaves it winded for a moment (`WINDED`), so jumping
 *   over and over doesn't.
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

export const SAUCER_RUN_MS = 45_000;
/** The same in seconds: bombs come faster and blasts grow all the way to the end. */
const RUN = SAUCER_RUN_MS / 1000;
/** How wide the ground is, in its own units. Heights are up from the ground. */
export const FIELD_W = 160;
/** How low and how high a UFO flies. */
export const FLY_LOW = 44;
export const FLY_HIGH = 60;
/** Units a second. */
export const GOAT_SPEED = 42;
export const UFO_SPEED = 52;
const UFO_CLIMB = 26;
/** A jump: how fast it starts, and what pulls it back down. */
const JUMP = 64;
const GRAVITY = 200;
/** How high a blast rolls: a goat with its feet over this is clear of it. A jump is over it for about 0.4 of its 0.64 seconds. */
export const CLEAR = 6;
/** Seconds after landing before a goat can jump again. */
export const WINDED = 0.6;
/** Seconds a bomb falls from the very top. */
export const FALL = 1.2;
/** How much of the UFO's speed its bomb keeps. */
const DRIFT = 0.3;
/** Seconds nobody can be hit, at the start and after a TV takes over mid-game. */
export const SAFE = 1.5;
/** A press this long before it can be used still counts, when it can. */
const EARLY = 0.35;
const EARLY_JUMP = 0.15;
/** Goats stay this far off the ends. */
const EDGE = 4;

export interface SaucerHud {
  /** Goats bombed, first out first. */
  out: string[];
}

export interface GroundGoat {
  seat: string;
  x: number;
  /** Feet above the ground. */
  y: number;
  vx: number;
  vy: number;
  /** Seconds till it can jump again, once it's landed. */
  winded: number;
  /** Which row it stands in: 0 is the back. */
  row: number;
  /** Which way it last ran: 1 right, -1 left. */
  face: 1 | -1;
  heard: number;
  early: number;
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
  /** Where it was dropped. */
  from: { x: number; y: number };
  /** Where it lands, and how far its blast goes each way. */
  x: number;
  r: number;
  /** Seconds it falls in all, and those left. */
  fall: number;
  fuse: number;
}

/** Where a falling bomb is now. */
export function bombAt(b: Bomb): { x: number; y: number } {
  const t = 1 - Math.max(0, b.fuse) / b.fall;
  return { x: b.from.x + (b.x - b.from.x) * t, y: b.from.y * (1 - t * t) };
}

export interface SaucerState {
  /** Steps since GO. */
  at: number;
  /** Nobody's hit before this step. */
  safeTill: number;
  /** How many rows the goats stand in. */
  rows: number;
  goats: GroundGoat[];
  ufos: Ufo[];
  bombs: Bomb[];
  /** Who's out, first out first. */
  out: string[];
  nextBomb: number;
  /** The last blasts and knock-outs, for the TV to draw (`at`: the step). */
  blasts: { x: number; r: number; at: number }[];
  flung: { seat: string; x: number; y: number; row: number; dx: number; at: number }[];
  /** What this step did, for its sounds. */
  did: { drops: number; blasts: number; hits: number; jumps: number };
}

/** How many goats must last, of this many: a third of them, at least one. */
export const goatsToLast = (goats: number): number => Math.max(1, Math.ceil(goats / 3));

/** How many rows this many goats stand in. */
export const rowsFor = (goats: number): number => (goats <= 4 ? 2 : goats <= 12 ? 3 : 4);

/** Bombs a second from all the UFOs together, `t` seconds in, against this many goats. */
export function dropsPerSecond(goats: number, t: number): number {
  return Math.min(1.9, 1.13 + 0.09 * goats) * (1 + (1.2 * Math.min(RUN, t)) / RUN);
}

/** How big blasts are from 1 to 6 UFOs (more of them trap goats between them), and a touch more or less against 2 to 7 goats: near even chances, from the test's games. */
const BY_UFOS = [1.21, 1.06, 1.03, 0.95, 0.88, 0.81];
const BY_GOATS = [-0.03, 0.05, -0.01, 0.03, 0.05, -0.05];

/** How far a blast goes each way `t` seconds in. */
export function blastAt(t: number, ufos: number, goats: number): number {
  const size = BY_UFOS[clamp(ufos, 1, 6) - 1]! + BY_GOATS[clamp(goats, 2, 7) - 2]!;
  return (12 + (7 * Math.min(RUN, t)) / RUN) * size;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const herd = (s: SaucerState) => s.goats.filter((g) => !g.gone);
export const standing = (s: SaucerState) => herd(s).filter((g) => !g.out);
const flying = (s: SaucerState) => s.ufos.filter((u) => !u.gone);

/** Counts a phone's presses: true while a new one is still good. */
function pressed(m: { heard: number; early: number }, i: PadInput | null, good: number): boolean {
  m.early = Math.max(0, m.early - 1 / LIVE_HZ);
  const n = i?.n ?? m.heard;
  if (n > m.heard) m.early = good;
  m.heard = Math.max(m.heard, n);
  return m.early > 0;
}

/** Where a bomb this UFO drops now would land. */
export const landing = (u: Pick<Ufo, 'x' | 'y' | 'vx'>): number => clamp(u.x + u.vx * DRIFT * FALL * Math.sqrt(u.y / FLY_HIGH), 6, FIELD_W - 6);

export const saucerSim: LiveSim<SaucerState, PadInput, SaucerHud> = {
  create({ a, b, seed, hud }, at) {
    const rand = liveRandom(seed);
    // The herd starts evenly along the ground, in an order of its own each game.
    const places = b.map((_, i) => i);
    for (let i = places.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [places[i], places[j]] = [places[j]!, places[i]!];
    }
    const rows = rowsFor(b.length);
    const goats = b.map((seat, i): GroundGoat => {
      const n = places[i]!;
      const x = 16 + ((FIELD_W - 32) * (n + 0.5)) / b.length;
      return { seat, x, y: 0, vx: 0, vy: 0, winded: 0, row: n % rows, face: x > FIELD_W / 2 ? -1 : 1, heard: 0, early: 0, out: hud.out.includes(seat), gone: false };
    });
    const ufos = a.map((seat, i): Ufo => ({ seat, x: (FIELD_W * (i + 1)) / (a.length + 1), y: FLY_HIGH - (i % 2) * 8, vx: 0, vy: 0, wait: SAFE * 0.5 + i * 0.3, reload: SAFE * 0.5 + i * 0.3, heard: 0, early: 0, gone: false }));
    return { at, safeTill: at + SAFE * LIVE_HZ, rows, goats, ufos, bombs: [], out: hud.out.filter((k) => b.includes(k)), nextBomb: 1, blasts: [], flung: [], did: { drops: 0, blasts: 0, hits: 0, jumps: 0 } };
  },

  step(s, input) {
    s.at++;
    const t = s.at / LIVE_HZ;
    const dt = 1 / LIVE_HZ;
    s.did = { drops: 0, blasts: 0, hits: 0, jumps: 0 };
    const up = standing(s);
    for (const g of up) {
      const i = input(g.seat);
      const grounded = g.y <= 0;
      g.vx += ((i?.x ?? 0) * GOAT_SPEED - g.vx) * (grounded ? 0.22 : 0.08);
      if (Math.abs(g.vx) > 3) g.face = g.vx > 0 ? 1 : -1;
      if (grounded) g.winded = Math.max(0, g.winded - dt);
      if (pressed(g, i, EARLY_JUMP) && grounded && g.winded <= 0) {
        g.early = 0;
        g.vy = JUMP;
        g.winded = WINDED;
        s.did.jumps++;
      }
      g.x = clamp(g.x + g.vx * dt, EDGE, FIELD_W - EDGE);
      g.y = Math.max(0, g.y + g.vy * dt);
      g.vy = g.y > 0 ? g.vy - GRAVITY * dt : 0;
    }
    // Goats standing together in a row edge apart, so everyone's in view.
    for (let i = 0; i < up.length; i++)
      for (let j = i + 1; j < up.length; j++) {
        const [p, q] = [up[i]!, up[j]!];
        const dx = q.x - p.x || 0.01;
        if (p.row !== q.row || Math.abs(dx) > 9 || Math.abs(p.vx) > 6 || Math.abs(q.vx) > 6) continue;
        const push = Math.sign(dx) * 0.1;
        p.x = clamp(p.x - push, EDGE, FIELD_W - EDGE);
        q.x = clamp(q.x + push, EDGE, FIELD_W - EDGE);
      }

    const fleet = flying(s);
    for (const u of fleet) {
      const i = input(u.seat);
      u.vx += ((i?.x ?? 0) * UFO_SPEED - u.vx) * 0.09;
      // The stick's up is less than 0; here up is more.
      u.vy += (-(i?.y ?? 0) * UFO_CLIMB - u.vy) * 0.09;
      u.x = clamp(u.x + u.vx * dt, 6, FIELD_W - 6);
      u.y = clamp(u.y + u.vy * dt, FLY_LOW, FLY_HIGH);
      u.wait = Math.max(0, u.wait - dt);
      if (!pressed(u, i, EARLY) || u.wait > 0) continue;
      u.early = 0;
      u.wait = u.reload = fleet.length / dropsPerSecond(herd(s).length, t);
      const fall = FALL * Math.sqrt(u.y / FLY_HIGH);
      s.bombs.push({ id: s.nextBomb++, seat: u.seat, from: { x: u.x, y: u.y }, x: landing(u), r: blastAt(t, fleet.length, herd(s).length), fall, fuse: fall });
      s.did.drops++;
    }

    // UFOs ease apart, so neither hides the other.
    for (let i = 0; i < fleet.length; i++)
      for (let j = i + 1; j < fleet.length; j++) {
        const [p, q] = [fleet[i]!, fleet[j]!];
        const dx = q.x - p.x || 0.01;
        if (Math.abs(dx) > 18 || Math.abs(q.y - p.y) > 12) continue;
        const push = Math.sign(dx) * 0.2;
        p.x = clamp(p.x - push, 6, FIELD_W - 6);
        q.x = clamp(q.x + push, 6, FIELD_W - 6);
      }

    for (const b of s.bombs) {
      b.fuse -= dt;
      if (b.fuse > 0) continue;
      s.did.blasts++;
      s.blasts.push({ x: b.x, r: b.r, at: s.at });
      if (s.at < s.safeTill) continue;
      for (const g of standing(s)) {
        if (g.y > CLEAR || Math.abs(g.x - b.x) > b.r) continue;
        g.out = true;
        s.out.push(g.seat);
        s.flung.push({ seat: g.seat, x: g.x, y: g.y, row: g.row, dx: g.x >= b.x ? 1 : -1, at: s.at });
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
      if (out && !g.out) s.flung.push({ seat: g.seat, x: g.x, y: g.y, row: g.row, dx: 1, at: s.at });
      g.out = out;
    }
  },

  spots: (s) => spotsOf([...herd(s), ...flying(s)]),
  place: (s, spots) => placeAll([...herd(s), ...flying(s)], spots, 12),

  winner(s) {
    if (standing(s).length < goatsToLast(herd(s).length)) return 'a';
    if (s.ufos.every((u) => u.gone) || s.at >= RUN * LIVE_HZ) return 'b';
    return null;
  },
};

export const saucer = liveGame<SaucerHud>({
  id: 'saucer',
  name: 'Saucer Attack',
  how: 'UFOs, bomb the goats. Goats, run clear of the red marks or jump the blasts, and last 45 seconds.',
  controls: 'Stick to move. Tap to drop, or to jump',
  tips: [
    'A red mark on the ground is where a bomb will land. Run left or right, out of it.',
    'Goats, jump just before a bomb lands and the blast goes under you. Then you need a moment before the next jump.',
    'The goats win if enough of them last till time runs out. The TV says how many.',
    'UFOs, your bombs keep some of your speed, so swing them ahead of the goats.',
    'Bombs come faster and blow up bigger as time goes on.',
    'Two UFOs reload at half the speed. Trap goats between you.',
  ],
  sides: {
    shape: 'few',
    a: { one: 'UFO', many: 'UFOs', how: 'Fly over the goats and bomb them before time runs out.' },
    b: { one: 'Goat', many: 'Goats', how: 'Run left and right, out of the red marks, till time runs out. Trapped? Jump just before the bomb lands!' },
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
