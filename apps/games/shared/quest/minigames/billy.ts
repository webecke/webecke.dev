/**
 * Big Billy (docs/quest.md, "Two sides"): one enormous goat, or two big ones, against everyone
 * else on a round mountaintop, live on the TV (kits/live.ts).
 *
 * - **Everyone** runs with the stick, and the button charges: a short burst, then a rest.
 * - **Bumps** go by weight and speed. Billy sends a small goat flying. Small ones only nudge
 *   Billy, but nudges add up, and near the edge one good charge does it. Goats on the same
 *   side only shoulder each other aside.
 * - **Off the edge:** a small goat climbs back up a few seconds later, so nobody sits out. A
 *   Billy who falls is out for good.
 * - **The edge** crumbles away a ring at a time (`edgeAt`), after a warning, and the last
 *   rings leave Billy little room.
 * - **The end:** the goats win when every Billy has fallen. The Billies win only if one is
 *   still up at time. Knocking every goat off at once wins nothing: they climb back up.
 *
 * No React.
 */
import { LIVE_HZ, liveGame, placeAll, spotsOf, type LiveSim, type PadInput } from '../kits/live';

export const BILLY_RUN_MS = 60_000;
/** The mountaintop's radius at GO, in its own units. Its middle is 0,0. */
export const TOP_R = 48;
/** The edge falls in at these seconds, this much each time, and shakes this long before. */
export const CRUMBLES = [14, 26, 38, 50];
export const CRUMBLE_BY = 5;
export const CRUMBLE_WARN = 3;
export const GOAT_R = 3;
/** Seconds till a goat that fell is back up, and how long nobody can bump it then. */
export const BACK = 3.5;
export const FRESH = 1;
/** A press this long before the rest is over still counts, when it is. */
const EARLY = 0.3;
/** Steps from the last fall to saying who won. */
const LAST_LOOK = 65;
/** How bouncy a bump is. */
const BOUNCE = 0.8;

export const GOAT = { speed: 27, dash: 62, dashFor: 0.24, rest: 1.5, grip: 0.16 };
export const BILLY = { speed: 20, dash: 50, dashFor: 0.32, rest: 2.3, grip: 0.07 };

/** A Billy's radius: two are smaller than one. */
export const billySize = (billies: number): number => (billies > 1 ? 6.5 : 8);

/** A Billy's weight in small goats, for how far they fly. */
const WEIGHT = 9;

/** How much harder than even for the computer's goats Billy is to keep up. */
const HARDER = 1.1;

/**
 * How much of a small goat's speed a Billy takes when it's rammed: less against a bigger crowd,
 * so he's heavier. Set so the test's computer goats win about two games in three: people
 * playing Billy found him far too easy when it was even for the computer's.
 */
export function shoveOn(goats: number, billies: number): number {
  const big = Math.max(1, billies);
  return HARDER * ((1.28 / (goats / big) ** 1.19) * (1 + 0.035 * Math.max(0, goats - 7))) / big ** 0.49;
}

/** The mountaintop's radius `t` seconds in. */
export const edgeAt = (t: number): number => TOP_R - CRUMBLE_BY * CRUMBLES.filter((c) => t >= c).length;

export interface BillyHud {
  /** Goats off the top right now, on their way back. */
  down: string[];
  /** Billies who've fallen. */
  out: string[];
}

export interface Bumper {
  seat: string;
  big: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Which way it last ran, for a charge with the stick let go. */
  dx: number;
  dy: number;
  /** Which way it looks: 1 right, -1 left. */
  face: 1 | -1;
  /** Seconds left of a charge, of the rest after it, and of reeling from a bump. */
  dash: number;
  rest: number;
  reel: number;
  /** Presses heard, and seconds an early one is still good for. */
  heard: number;
  early: number;
  /** Off the top. A goat's back in `back` seconds; a Billy isn't. */
  off: boolean;
  back: number;
  /** Seconds left of nobody being able to bump it. */
  fresh: number;
  /** Left the room. */
  gone: boolean;
}

export interface BillyState {
  /** Steps since GO. */
  at: number;
  all: Bumper[];
  /** The last falls and hard bumps, for the TV to draw (`at`: the step). */
  falls: { seat: string; big: boolean; x: number; y: number; vx: number; vy: number; at: number }[];
  bumps: { x: number; y: number; hard: number; at: number }[];
  /** Decided, and the step it's said: a moment later, so the last fall is seen. */
  over: { winner: 'a' | 'b'; at: number } | null;
  /** What this step did, for its sounds. */
  did: { charges: number; bump: number; falls: number; billyFell: boolean; crumbled: boolean };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const billies = (s: BillyState) => s.all.filter((g) => g.big && !g.gone);
export const goats = (s: BillyState) => s.all.filter((g) => !g.big && !g.gone);
const seconds = (s: BillyState) => s.at / LIVE_HZ;

/** Who's won as it stands, or null. */
function judge(s: BillyState): 'a' | 'b' | null {
  if (billies(s).every((g) => g.off)) return 'b';
  if (seconds(s) >= BILLY_RUN_MS / 1000) return 'a';
  return null;
}

/** Puts one on the top at x, y, standing still. */
function stand(g: Bumper, x: number, y: number) {
  Object.assign(g, { x, y, vx: 0, vy: 0, off: false, back: 0, dash: 0, reel: 0, fresh: FRESH, face: x > 0 ? -1 : 1 });
}

/** Back up on the side away from the Billies, a little apart from any others coming back. */
function climb(s: BillyState, g: Bumper) {
  const up = billies(s).filter((b) => !b.off);
  const mx = up.reduce((n, b) => n + b.x, 0);
  const my = up.reduce((n, b) => n + b.y, 0);
  const away = Math.hypot(mx, my) < 1 ? s.all.indexOf(g) * 2.4 : Math.atan2(-my, -mx);
  const turn = away + (((s.all.indexOf(g) * 0.618) % 1) - 0.5) * 1.6;
  const r = edgeAt(seconds(s)) * 0.68;
  stand(g, Math.cos(turn) * r, Math.sin(turn) * r);
}

export const billySim: LiveSim<BillyState, PadInput, BillyHud> = {
  create({ a, b, seed, hud }, at) {
    const edge = edgeAt(at / LIVE_HZ);
    const turn = ((seed % 1000) / 1000) * Math.PI * 2;
    const one = (seat: string, big: boolean, x: number, y: number, off: boolean): Bumper => ({
      seat, big, x, y, vx: 0, vy: 0, dx: big ? 1 : -Math.sign(x) || 1, dy: 0, face: x > 0 ? -1 : 1,
      dash: 0, rest: 0, reel: 0, heard: 0, early: 0, off, back: off && !big ? BACK : 0, fresh: at > 0 ? FRESH : 0, gone: false,
    });
    const ring = a.length > 1 ? 11 + a.length * 1.5 : 0;
    const all = [
      ...a.map((k, i) => one(k, true, Math.cos((i * Math.PI * 2) / a.length) * ring, Math.sin((i * Math.PI * 2) / a.length) * ring, hud.out.includes(k))),
      ...b.map((k, i) => {
        const angle = turn + (i * Math.PI * 2) / b.length;
        const r = edge * (b.length > 12 && i % 2 ? 0.62 : 0.8);
        return one(k, false, Math.cos(angle) * r, Math.sin(angle) * r, hud.down.includes(k));
      }),
    ];
    return { at, all, falls: [], bumps: [], over: null, did: { charges: 0, bump: 0, falls: 0, billyFell: false, crumbled: false } };
  },

  step(s, input) {
    const dt = 1 / LIVE_HZ;
    const was = edgeAt(seconds(s));
    s.at++;
    const edge = edgeAt(seconds(s));
    s.did = { charges: 0, bump: 0, falls: 0, billyFell: false, crumbled: edge < was };
    const here = s.all.filter((g) => !g.gone);
    for (const g of here) {
      const i = input(g.seat);
      const n = i?.n ?? g.heard;
      g.early = n > g.heard ? EARLY : Math.max(0, g.early - dt);
      g.heard = Math.max(g.heard, n);
      if (g.off) {
        g.early = 0;
        if (!g.big && (g.back -= dt) <= 0) climb(s, g);
        continue;
      }
      const is = g.big ? BILLY : GOAT;
      g.rest = Math.max(0, g.rest - dt);
      g.fresh = Math.max(0, g.fresh - dt);
      const [x, y] = [i?.x ?? 0, i?.y ?? 0];
      const push = Math.hypot(x, y);
      if (push > 0.2) (g.dx = x / push), (g.dy = y / push);
      if (Math.abs(g.dx) > 0.2) g.face = g.dx > 0 ? 1 : -1;
      if (g.early > 0 && g.rest <= 0 && g.reel <= 0) {
        g.early = 0;
        g.dash = is.dashFor;
        g.rest = is.rest;
        g.vx = g.dx * is.dash;
        g.vy = g.dy * is.dash;
        s.did.charges++;
      }
      if (g.dash > 0) g.dash = Math.max(0, g.dash - dt);
      else {
        // Reeling: hardly any grip, so a hard bump carries.
        const grip = g.reel > 0 ? 0.035 : is.grip;
        g.vx += (x * is.speed - g.vx) * grip;
        g.vy += (y * is.speed - g.vy) * grip;
      }
      g.reel = Math.max(0, g.reel - dt);
      g.x += g.vx * dt;
      g.y += g.vy * dt;
    }

    const up = here.filter((g) => !g.off);
    const size = billySize(billies(s).length);
    const shove = shoveOn(goats(s).length, billies(s).length);
    for (let i = 0; i < up.length; i++)
      for (let j = i + 1; j < up.length; j++) {
        const [p, q] = [up[i]!, up[j]!];
        const apart = (p.big ? size : GOAT_R) + (q.big ? size : GOAT_R);
        const dx = q.x - p.x || 0.01;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d >= apart || p.fresh > 0 || q.fresh > 0) continue;
        const [nx, ny] = [dx / d, dy / d];
        const [mp, mq] = [p.big ? WEIGHT : 1, q.big ? WEIGHT : 1];
        const lap = apart - d;
        p.x -= nx * lap * (mq / (mp + mq));
        p.y -= ny * lap * (mq / (mp + mq));
        q.x += nx * lap * (mp / (mp + mq));
        q.y += ny * lap * (mp / (mp + mq));
        const hit = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
        if (p.big === q.big || hit <= 0) continue;
        const large = p.big ? p : q;
        const small = p.big ? q : p;
        // Out from the small one, into the large.
        const way = p.big ? -1 : 1;
        const flung = ((1 + BOUNCE) * hit) / (1 + 1 / WEIGHT);
        small.vx -= nx * way * flung;
        small.vy -= ny * way * flung;
        // What a Billy takes is the ramming goat's own speed: running into one doesn't stop him.
        const rammed = Math.max(0, (small.vx + nx * way * flung) * nx * way + (small.vy + ny * way * flung) * ny * way);
        large.vx += nx * way * rammed * shove;
        large.vy += ny * way * rammed * shove;
        // A charge that lands is spent.
        p.dash = q.dash = 0;
        if (hit < 12) continue;
        small.reel = Math.max(small.reel, clamp(hit / 75, 0.15, 0.75));
        if (rammed > 40) large.reel = Math.max(large.reel, 0.45);
        s.bumps.push({ x: p.x + nx * (p.big ? size : GOAT_R), y: p.y + ny * (p.big ? size : GOAT_R), hard: hit, at: s.at });
        s.did.bump = Math.max(s.did.bump, hit);
      }

    for (const g of up) {
      if (Math.hypot(g.x, g.y) <= edge) continue;
      g.off = true;
      g.back = BACK;
      s.falls.push({ seat: g.seat, big: g.big, x: g.x, y: g.y, vx: g.vx, vy: g.vy, at: s.at });
      s.did.falls++;
      if (g.big) s.did.billyFell = true;
    }
    if (!s.over) {
      const winner = judge(s);
      if (winner) s.over = { winner, at: Math.min(s.at + LAST_LOOK, Math.max(s.at, (BILLY_RUN_MS / 1000) * LIVE_HZ)) };
    }
    s.falls = s.falls.filter((f) => s.at - f.at < 2 * LIVE_HZ);
    s.bumps = s.bumps.filter((b) => s.at - b.at < LIVE_HZ / 2);
  },

  drop(s, seat) {
    for (const g of s.all) if (g.seat === seat) g.gone = true;
  },

  hud: (s) => ({ down: goats(s).filter((g) => g.off).map((g) => g.seat), out: billies(s).filter((g) => g.off).map((g) => g.seat) }),

  // A TV that isn't running it: who's off is what the running one says.
  sync(s, hud) {
    const edge = edgeAt(seconds(s));
    s.over = null;
    for (const g of s.all) {
      if (g.gone) continue;
      const off = (g.big ? hud.out : hud.down).includes(g.seat);
      if (off && !g.off) {
        Object.assign(g, { off, back: BACK });
        const r = Math.max(1, Math.hypot(g.x, g.y));
        s.falls.push({ seat: g.seat, big: g.big, x: (g.x / r) * edge, y: (g.y / r) * edge, vx: (g.x / r) * 20, vy: (g.y / r) * 20, at: s.at });
      } else if (!off && g.off) {
        // Just inside the edge till it hears where.
        const r = Math.max(1, Math.hypot(g.x, g.y));
        const k = Math.min(1, (edge * 0.8) / r);
        stand(g, g.x * k, g.y * k);
      } else if (off && !g.big) g.back = Math.max(g.back, 0.2);
    }
  },

  spots: (s) => spotsOf(s.all.filter((g) => !g.gone)),
  place: (s, spots) => placeAll(s.all.filter((g) => !g.gone), spots, 6),

  winner: (s) => (s.over && s.at >= s.over.at ? s.over.winner : null),
};

const names = (raw: unknown, here: string[]): string[] | null =>
  // Someone who has just left may still be on the TV's list.
  Array.isArray(raw) && raw.every((k) => typeof k === 'string') ? here.filter((k) => raw.includes(k)) : null;

export const billy = liveGame<BillyHud>({
  id: 'billy',
  name: 'Big Billy',
  how: 'Billy is huge. Goats, shove Billy off the mountain together before the minute is up.',
  controls: 'Stick to run. Tap Charge to ram',
  tips: [
    'One goat hardly moves Billy. Everyone charging at once does.',
    'Goats who fall climb back up a few seconds later. Billy doesn’t.',
    'Billy, stay near the middle. The edge crumbles as time goes on.',
    'Get between Billy and the middle, then charge.',
    'Billy, the last minute leaves hardly any room. Save a charge for it.',
  ],
  sides: {
    shape: 'few',
    a: { one: 'Big Billy', many: 'Big Billies', how: 'You’re huge. Stay on the mountain till the minute is up.' },
    b: { one: 'Goat', many: 'Goats', how: 'Charge together and shove Billy over the edge. Fall off and you climb back up.' },
  },
  min: 3,
  runMs: BILLY_RUN_MS,
  onTime: 'a',
  hud: () => ({ down: [], out: [] }),
  parseHud(raw, d) {
    const m = raw as Partial<BillyHud> | null;
    const down = names(m?.down, d.b);
    const out = names(m?.out, d.a);
    return down && out && { down, out };
  },
});
