/**
 * Hiding in the Herd (docs/quest.md, "Two sides"): one or two hunters against everyone else,
 * live on the TV (kits/live.ts).
 *
 * - **The herd:** a field of goats that all look the same. Most are the computer's, walking a
 *   way and stopping to graze (`wander`, all from the seed). The sneaks each steer one. A
 *   sneak's goat walks just as the computer's do: one speed, eight directions, and a direction
 *   kept for a moment (`stride`), so only how it's steered can give it away.
 * - **Sneaks** visit all three flags. A flag rings a few seconds after it's reached, never at
 *   once, and that's when the hud hears of it too, so neither points at a goat. A sneak's last
 *   flag is different: it rings at once, and that goat is shown to everyone (`done`), but no
 *   balloon can touch it now.
 * - **Hunters** each steer a crosshair and throw water balloons, few of them (`balloonsFor`). One
 *   splashes every goat inside the crosshair's ring: a sneak is out, a computer goat runs off.
 * - **The end:** it goes on till every sneak is splashed or safe. All splashed, the hunters win;
 *   the sneaks win if enough are safe (`sneaksNeeded`, two in three, so all of them when nobody's
 *   splashed). Out of balloons with a sneak still out there, the sneaks win, however many are
 *   splashed. Time up, anyone still out there counts as splashed.
 * - **Points:** each sneak earns marbles of their own besides their side's (`sneakBonus`): one
 *   for each flag, and more for not being splashed.
 * - **Finding yourself:** nothing on the TV says which goat is whose. Each sneak's own phone
 *   shows the herd as it stands before GO with their goat marked, and after GO works out about
 *   where they are from their own stick (`Me`). Another TV hears where the sneaks are from the one
 *   running it (`spots`). One that takes over without knowing (a reload) puts them back where they
 *   started, and says so (`takes`), so the phones agree.
 *
 * No React.
 */
import { LIVE_HZ, liveGame, liveRandom, placeAll, spotsOf, type LiveSim, type PadInput } from '../kits/live';

/** The field, in its own units. */
export const HERD_W = 160;
export const HERD_H = 88;
export const HERD_RUN_MS = 120_000;
/** How fast every goat walks, units a second. */
export const HERD_WALK = 9;
/** This near a flag's foot counts as reaching it (the ring drawn round it). */
export const FLAG_R = 7;
/** A balloon splashes every goat this near: the crosshair's ring. */
export const SPLASH_R = 6;
export const CROSSHAIR_SPEED = 62;
/** Steps between a hunter's throws. */
export const THROW_STEPS = 75;
/** A goat keeps its way (or stands) at least this many steps. */
const KEEP = 15;
/** A flag rings this many steps after it's reached, and up to as many again. */
const RING = 120;
/** The step of a splash nobody on this TV saw. */
export const LONG_AGO = -10_000;
/** How long the last splash is on screen before it's over. */
const OVER = 75;
/** The last step. */
const LAST = (HERD_RUN_MS * LIVE_HZ) / 1000;

export const ALL_FLAGS = 7;
export interface Spot {
  x: number;
  y: number;
}

/** How many computer goats stand among this many sneaks. */
export const computerGoats = (sneaks: number): number => 15 + Math.round(sneaks * 1.1);
/** Water balloons in all, shared between the hunters: enough to splash every sneak, and miss a few. */
export const balloonsFor = (sneaks: number): number => sneaks + 4;
/** A sneak's own marbles at the end: one a flag, and this many more for not being splashed. */
export const SAFE_BONUS = 2;
export const sneakBonus = (flags: number, safe: boolean): number => flags + (safe ? SAFE_BONUS : 0);

export interface HerdHud {
  /** Every sneak at the start, in order, leavers too: the herd is dealt from this and the seed. */
  cast: string[];
  /** Splashed sneaks. */
  out: string[];
  /** The flags each sneak is known to have reached, a bit each. */
  got: Record<string, number>;
  /** Balloons each hunter has left. */
  left: Record<string, number>;
  /** Computer goats that ran off, by number. */
  gone: number[];
  /** How many times a TV has taken over: the sneaks were put back where they started. */
  takes: number;
}

/** A goat's walk: where it is, its way (0 to 7, eighths of a turn from right), whether it's walking, and since when. */
export interface Walk extends Spot {
  dir: number;
  going: boolean;
  /** Steps since it last changed its way, or stopped. */
  held: number;
  /** Which way it faces: vertical ways keep the last. */
  face: 1 | -1;
}

export interface HerdGoat extends Walk {
  seat: string | null;
  /** The computer's plan: where to, and steps left of this leg or rest. */
  to: Spot | null;
  wait: number;
  /** Splashed: the step it was. A computer goat runs off; a sneak's sits down. */
  hit: number | null;
}

export interface HerdHunter extends Spot {
  seat: string;
  left: number;
  /** Presses heard so far, or null before the first word from this phone. */
  n: number | null;
  /** The step of the last throw. */
  threw: number;
}

export type HerdEvent = { t: 'throw' } | { t: 'splash'; sneak: boolean } | { t: 'miss' } | { t: 'ring'; flag: number } | { t: 'safe' } | { t: 'done' };

export interface HerdState {
  /** Steps since GO. */
  t: number;
  rand: () => number;
  flags: Spot[];
  goats: HerdGoat[];
  hunters: HerdHunter[];
  /** Everyone sneaking who's still in the room, splashed or not. */
  sneaks: string[];
  cast: string[];
  /** Flags reached (the truth), and those that have rung (what's told). */
  reached: Record<string, number>;
  got: Record<string, number>;
  ringing: { seat: string; flag: number; at: number }[];
  /** When each flag last rang. */
  rang: (number | null)[];
  /** Each balloon that landed: where, when, and the goats it splashed (by number) where they stood. */
  splashes: (Spot & { at: number; goats: (Spot & { goat: number })[] })[];
  gone: number[];
  takes: number;
  over: { winner: 'a' | 'b'; at: number } | null;
  /** What happened this step, for sounds. */
  events: HerdEvent[];
}

const TURN = Math.PI / 4;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const near = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** One step of a goat's walk, wanting to go `dir` (or stand, null). The same for everyone's. */
export function stride(g: Walk, dir: number | null): void {
  const same = dir === null ? !g.going : g.going && g.dir === dir;
  if (!same && g.held >= KEEP) {
    g.going = dir !== null;
    if (dir !== null) g.dir = dir;
    g.held = 0;
  }
  g.held++;
  if (!g.going) return;
  const c = Math.cos(g.dir * TURN);
  g.x = clamp(g.x + (c * HERD_WALK) / LIVE_HZ, 4, HERD_W - 4);
  g.y = clamp(g.y + (Math.sin(g.dir * TURN) * HERD_WALK) / LIVE_HZ, 7, HERD_H - 3);
  if (Math.abs(c) > 0.1) g.face = c > 0 ? 1 : -1;
}

/** A stick's way, or null when it's hardly pushed. */
export const wayOf = (i: Pick<PadInput, 'x' | 'y'> | null): number | null => (!i || Math.hypot(i.x, i.y) < 0.35 ? null : (Math.round(Math.atan2(i.y, i.x) / TURN) + 8) % 8);

const toward = (from: Spot, to: Spot): number => (Math.round(Math.atan2(to.y - from.y, to.x - from.x) / TURN) + 8) % 8;

/** The three flags: far left, far right and the middle, one of the ways up. */
function plant(rand: () => number): Spot[] {
  const up = rand() < 0.5;
  const j = () => (rand() - 0.5) * 10;
  const low = HERD_H - 18;
  return [
    { x: 27 + j(), y: (up ? 24 : low) + j() / 2 },
    { x: HERD_W / 2 + j(), y: (up ? low : 24) + j() / 2 },
    { x: HERD_W - 27 + j(), y: (up ? 24 : low) + j() / 2 },
  ];
}

/** Where everyone stands at GO, all from the seed: apart from each other and off the flags. The sneaks are anywhere in it. */
export function lineup(start: { cast: string[]; seed: number }): { flags: Spot[]; goats: (Spot & { seat: string | null; face: 1 | -1 })[]; rand: () => number } {
  const rand = liveRandom(start.seed);
  const flags = plant(rand);
  const total = start.cast.length + computerGoats(start.cast.length);
  const spots: Spot[] = [];
  for (let i = 0; i < total; i++) {
    let best: Spot = { x: HERD_W / 2, y: HERD_H / 2 };
    let room = -1;
    for (let k = 0; k < 12; k++) {
      const s = { x: 8 + rand() * (HERD_W - 16), y: 10 + rand() * (HERD_H - 16) };
      const r = Math.min(...spots.map((o) => near(o, s)), ...flags.map((f) => near(f, s) - FLAG_R));
      if (r > room) (room = r), (best = s);
    }
    spots.push(best);
  }
  // The first ones stand furthest apart: shuffle, so a sneak's spot says nothing.
  const seats: (string | null)[] = Array.from({ length: total }, (_, i) => start.cast[i] ?? null);
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [seats[i], seats[j]] = [seats[j]!, seats[i]!];
  }
  return { flags, goats: spots.map((s, i) => ({ ...s, seat: seats[i]!, face: rand() < 0.5 ? 1 : -1 })), rand };
}

const standing = (s: Spot & { face: 1 | -1 }): Walk => ({ x: s.x, y: s.y, face: s.face, dir: 0, going: false, held: KEEP });

/** The computer's goats: walk a while toward somewhere (now and then a flag), stop a while, and again. */
function wander(g: HerdGoat, flags: Spot[], rand: () => number): void {
  if (g.wait > 0) {
    g.wait--;
    stride(g, g.going ? g.dir : null);
    return;
  }
  if (g.going) {
    // A rest: mostly short, sometimes a long graze.
    g.wait = Math.floor((rand() < 0.2 ? 2.5 + rand() * 4 : 0.35 + rand() * 1.6) * LIVE_HZ);
    stride(g, null);
    return;
  }
  if (!g.to || near(g, g.to) < 5) {
    const f = flags[Math.floor(rand() * flags.length)]!;
    g.to = rand() < 0.3 ? { x: f.x + (rand() - 0.5) * 8, y: f.y + (rand() - 0.5) * 8 } : { x: 8 + rand() * (HERD_W - 16), y: 10 + rand() * (HERD_H - 16) };
  }
  g.wait = Math.floor((0.6 + rand() * 2.2) * LIVE_HZ);
  // Now and then not quite the straightest way.
  stride(g, (toward(g, g.to) + (rand() < 0.15 ? 1 : 0) + (rand() < 0.15 ? 7 : 0)) % 8);
}

const has = (o: Record<string, number>, k: string) => (Object.hasOwn(o, k) ? o[k]! : 0);
const outNow = (s: HerdState) => s.goats.flatMap((g) => (g.seat !== null && g.hit !== null && s.sneaks.includes(g.seat) ? [g.seat] : []));

/** Balloons shared out, the first hunter getting any odd one. */
function shareOut(hunters: string[], sneaks: number): Record<string, number> {
  const n = balloonsFor(sneaks);
  return Object.fromEntries(hunters.map((k, i) => [k, Math.floor(n / hunters.length) + (i < n % hunters.length ? 1 : 0)]));
}

function finish(s: HerdState, winner: 'a' | 'b', soon = false): void {
  if (s.over) return;
  // Every flag reached rings now, so the points are right.
  for (const r of s.ringing) if (s.sneaks.includes(r.seat)) s.got[r.seat] = has(s.got, r.seat) | (1 << r.flag);
  s.ringing = [];
  s.over = { winner, at: soon ? s.t : Math.min(s.t + OVER, Math.max(s.t, LAST)) };
  s.events.push({ t: 'done' });
}

/** A sneak who's been to every flag: shown to all, and no balloon can touch them. */
export const isDone = (s: Pick<HerdState, 'reached'>, seat: string): boolean => has(s.reached, seat) === ALL_FLAGS;

/** How many sneaks must end up safe for the sneaks to win: two in three (both, of two). */
export const sneaksNeeded = (sneaks: number): number => Math.max(1, Math.ceil((sneaks * 2) / 3));

/** Who's won: the sneaks if enough are safe, the hunters if not. */
const ahead = (s: HerdState, safe: (k: string) => boolean): 'a' | 'b' => (s.sneaks.filter(safe).length >= sneaksNeeded(s.sneaks.length) ? 'b' : 'a');

/** Whether it's decided: once every sneak is splashed or safe, by how many are safe; or the sneaks', once the hunters are out of balloons. */
function judge(s: HerdState): void {
  if (s.over) return;
  const out = outNow(s);
  if (s.sneaks.every((k) => out.includes(k) || has(s.got, k) === ALL_FLAGS)) finish(s, ahead(s, (k) => has(s.got, k) === ALL_FLAGS));
  // After the last balloon has landed, so one that splashes the last sneak still counts.
  else if (s.hunters.length && s.hunters.every((h) => h.left <= 0)) finish(s, 'b');
}

function throwAt(s: HerdState, h: HerdHunter): void {
  h.left--;
  h.threw = s.t;
  s.events.push({ t: 'throw' });
  // Everyone whose middle, a little above the feet, is inside the ring; but a safe sneak stays dry.
  const wet = s.goats.flatMap((g, i) => (g.hit === null && !(g.seat !== null && isDone(s, g.seat)) && Math.hypot(g.x - h.x, g.y - 3 - h.y) < SPLASH_R ? [{ g, i }] : []));
  s.splashes.push({ x: h.x, y: h.y, at: s.t, goats: wet.map(({ g, i }) => ({ x: g.x, y: g.y, goat: i })) });
  if (!wet.length) return void s.events.push({ t: 'miss' });
  for (const { g, i } of wet) {
    g.hit = s.t;
    if (g.seat === null) s.gone.push(i);
  }
  s.events.push({ t: 'splash', sneak: wet.some(({ g }) => g.seat !== null) });
}

export const herdSim: LiveSim<HerdState, PadInput, HerdHud> = {
  create(start, at) {
    const { flags, goats, rand } = lineup({ cast: start.hud.cast, seed: start.seed });
    const hud = start.hud;
    const s: HerdState = {
      t: 0,
      rand,
      flags,
      goats: goats.map((g) => ({ ...standing(g), seat: g.seat, to: null, wait: g.seat === null ? Math.floor(rand() * 2 * LIVE_HZ) : 0, hit: null })),
      hunters: start.a.map((seat, i) => ({ seat, x: (HERD_W * (i + 1)) / (start.a.length + 1), y: HERD_H / 2, left: has(hud.left, seat), n: null, threw: -THROW_STEPS })),
      sneaks: [...start.b],
      cast: hud.cast,
      reached: { ...hud.got },
      got: { ...hud.got },
      ringing: [],
      rang: [null, null, null],
      splashes: [],
      gone: [...hud.gone],
      takes: hud.takes + (at > 0 ? 1 : 0),
      over: null,
      events: [],
    };
    // Out, or left, before this TV: not drawn at all.
    for (const g of s.goats) if (g.seat !== null && (hud.out.includes(g.seat) || !start.b.includes(g.seat))) g.hit = LONG_AGO;
    // The computer's goats go only by the seed, so the herd is where it would be by now.
    for (; s.t < at; s.t++) for (const g of s.goats) if (g.seat === null) wander(g, flags, rand);
    s.gone.forEach((i) => s.goats[i] && (s.goats[i]!.hit = LONG_AGO));
    return s;
  },

  step(s, input) {
    s.t++;
    s.events = [];
    for (const g of s.goats) {
      if (g.seat === null) {
        // A splashed one still walks its hidden way, so the rest of the herd never changes with who's hit.
        wander(g, s.flags, s.rand);
        continue;
      }
      if (g.hit !== null || !s.sneaks.includes(g.seat)) continue;
      stride(g, wayOf(input(g.seat)));
      s.flags.forEach((f, i) => {
        if (near(g, f) > FLAG_R || has(s.reached, g.seat!) & (1 << i)) return;
        s.reached[g.seat!] = has(s.reached, g.seat!) | (1 << i);
        if (isDone(s, g.seat!)) {
          // The last one: shown at once, and safe from now on, so every flag of theirs rings now.
          for (const r of s.ringing) if (r.seat === g.seat) r.at = s.t;
          s.ringing.push({ seat: g.seat!, flag: i, at: s.t });
          s.events.push({ t: 'safe' });
          return;
        }
        // The wait hangs on the seat and step, not the herd's dice, so the herd stays the seed's.
        const late = liveRandom(s.t * 31 + s.goats.indexOf(g))() * RING;
        s.ringing.push({ seat: g.seat!, flag: i, at: s.t + RING + Math.floor(late) });
      });
    }
    s.ringing = s.ringing.filter((r) => {
      if (r.at > s.t) return true;
      if (s.sneaks.includes(r.seat)) {
        s.got[r.seat] = has(s.got, r.seat) | (1 << r.flag);
        s.rang[r.flag] = s.t;
        s.events.push({ t: 'ring', flag: r.flag });
      }
      return false;
    });
    for (const h of s.hunters) {
      const i = input(h.seat);
      if (!i) continue;
      h.x = clamp(h.x + (i.x * CROSSHAIR_SPEED) / LIVE_HZ, 0, HERD_W);
      h.y = clamp(h.y + (i.y * CROSSHAIR_SPEED) / LIVE_HZ, 0, HERD_H);
      const pressed = h.n !== null && i.n > h.n && i.n <= h.n + 3;
      h.n = i.n;
      if (pressed && !s.over && h.left > 0 && s.t - h.threw >= THROW_STEPS) throwAt(s, h);
    }
    judge(s);
    // Time's up: a sneak still out there counts as splashed.
    if (!s.over && s.t >= LAST) finish(s, ahead(s, (k) => isDone(s, k)), true);
  },

  drop(s, seat) {
    s.sneaks = s.sneaks.filter((k) => k !== seat);
    // Their goat goes off with the hunted ones.
    for (const g of s.goats) if (g.seat === seat) g.hit ??= s.t;
    const h = s.hunters.find((x) => x.seat === seat);
    if (h) {
      s.hunters = s.hunters.filter((x) => x !== h);
      // The other hunter gets their balloons.
      if (s.hunters[0]) s.hunters[0].left += h.left;
    }
  },

  sync(s, hud) {
    // The running TV's word on who's splashed; the rest plays along from the same sticks.
    for (const [i, g] of s.goats.entries()) {
      const hit = g.seat === null ? hud.gone.includes(i) : hud.out.includes(g.seat);
      if (hit) g.hit ??= s.t;
      else if (g.hit !== null && (g.seat === null || s.sneaks.includes(g.seat)) && s.t - g.hit > LIVE_HZ) g.hit = null;
    }
    s.gone = [...hud.gone];
    s.takes = hud.takes;
    for (const k of s.sneaks) {
      s.got[k] = has(hud.got, k);
      s.reached[k] = has(s.reached, k) | s.got[k]!;
    }
    for (const h of s.hunters) h.left = has(hud.left, h.seat);
  },

  spots: (s) => spotsOf([...s.goats.filter((g) => g.seat !== null), ...s.hunters]),
  place: (s, spots) => placeAll([...s.goats.filter((g) => g.seat !== null), ...s.hunters], spots, 3),

  hud: (s) => ({ cast: s.cast, out: outNow(s), got: Object.fromEntries(s.sneaks.map((k) => [k, has(s.got, k)])), left: Object.fromEntries(s.hunters.map((h) => [h.seat, h.left])), gone: [...s.gone], takes: s.takes }),

  winner: (s) => (s.over && s.t >= s.over.at ? s.over.winner : null),
};

const count = (n: unknown, max: number): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= max;

export const herd = liveGame<HerdHud>({
  id: 'herd',
  name: 'Hiding in the Herd',
  how: 'Sneaks look like every other goat. Visit all three flags without being spotted. Hunters, splash every goat that isn’t what it seems.',
  controls: 'Drag to walk or aim. Hunters tap to throw',
  tips: [
    'Sneaks: your phone shows which goat is yours. Find it before GO!',
    'Act like the herd: walk, stop and graze. A flag rings a few seconds after you get there.',
    'Visit all three and you’re shown to everyone, but no balloon can touch you.',
    'Each flag earns you a marble, and not being splashed earns two more.',
    'A balloon splashes every goat in its ring, so don’t bunch up with the other sneaks.',
    'The sneaks win if two in three are safe, or if the hunters run out of balloons.',
  ],
  sides: {
    shape: 'few',
    a: { one: 'Hunter', many: 'Hunters', how: 'Some of those goats are people. Splash every one before they reach all three flags. Run out of balloons first and you lose!' },
    b: { one: 'Sneak', many: 'Sneaks', how: 'Blend in and visit all three flags: a marble each, and two more if you’re never splashed. Your phone shows which goat is you.' },
  },
  min: 3,
  runMs: HERD_RUN_MS,
  onTime: 'a',

  hud: (a, b) => ({ cast: b, out: [], got: Object.fromEntries(b.map((k) => [k, 0])), left: shareOut(a, b.length), gone: [], takes: 0 }),

  bonus: (hud, d) => Object.fromEntries(d.b.map((k) => [k, sneakBonus([0, 1, 2].filter((i) => has(hud.got, k) & (1 << i)).length, !hud.out.includes(k))])),

  parseHud(raw, d) {
    const m = raw as Partial<HerdHud> | null;
    if (!m || typeof m !== 'object' || !Array.isArray(m.cast) || !Array.isArray(m.out) || !Array.isArray(m.gone) || !m.got || typeof m.got !== 'object' || !m.left || typeof m.left !== 'object' || !count(m.takes, 1000)) return null;
    const { got, left } = m;
    if (!m.out.every((k) => typeof k === 'string') || m.gone.length > 200 || !m.gone.every((i) => count(i, 200))) return null;
    if (!Object.values(got).every((n) => count(n, ALL_FLAGS)) || !Object.values(left).every((n) => count(n, 100))) return null;
    const cast = m.cast;
    if (cast.length > 24 || !cast.every((k) => typeof k === 'string' && k.length <= 100) || !d.b.every((k) => cast.includes(k))) return null;
    // Only those still here, but for who began (the herd is dealt from them).
    return {
      cast,
      out: d.b.filter((k) => m.out!.includes(k)),
      got: Object.fromEntries(d.b.map((k) => [k, has(got, k)])),
      left: Object.fromEntries(d.a.map((k) => [k, has(left, k)])),
      gone: m.gone,
      takes: m.takes,
    };
  },
});

/** Your goat as your own phone works it out: from where it stood at GO and your stick, stepped as the TV steps it. */
export interface Me extends Walk {
  t: number;
}
export function meAt(start: { cast: string[]; seed: number }, seat: string, at = 0): Me | null {
  const g = lineup(start).goats.find((x) => x.seat === seat);
  return g ? { ...standing(g), t: at } : null;
}
