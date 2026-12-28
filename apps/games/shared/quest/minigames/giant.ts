/**
 * Sleeping Giant (docs/quest.md, "Two sides"): one or two giants against everyone else, live
 * on the TV (kits/live.ts). Red light, green light, with a person as the light.
 *
 * - **Goats** creep from the left to the giant's marbles, each along a path of its own. Their
 *   phone is one button: held, the goat goes (the stick pushed right, to the rules); let go,
 *   it stops, near enough at once.
 * - **Giants** only pretend to sleep. Look! makes one stir (`STIR`), then open its eyes
 *   (`LOOK`), then rest a while (`restOf`), never quite as long as the last time. A press while
 *   it rests counts as soon as it's rested. A push of the stick is a fake: the same stir, but
 *   its eyes stay shut.
 * - **Caught:** a goat still going when any eyes have been open a moment (`GRACE`, time for the
 *   phone's word to reach the TV) goes back to the start. A goat that let go during the stir is
 *   never caught. One that's been caught waits for its button to be let go before it goes again,
 *   so a thumb still down isn't caught twice. Nobody's ever out.
 * - **The end:** the goats win once a third of them (at least one) have reached the marbles.
 *   At time up the giants do.
 *
 * One giant hardly rests between looks; two or more share them, so each rests longer. No React.
 */
import { LIVE_HZ, liveGame, liveRandom, type LiveSim, type PadInput } from '../kits/live';

export const GIANT_RUN_MS = 60_000;
/** How far the marbles are, in units, and a goat's speed, units a second. */
export const PATH = 100;
export const GOAT_RUN = 6;
/** Seconds a goat takes to stop once let go, and to get going. */
export const SKID = 0.12;
const START_UP = 0.25;
/** Seconds of stirring before the eyes open, and seconds they're open. */
export const STIR = 0.5;
export const LOOK = 1.7;
/** Seconds of eyes open before anyone's caught: for the picture to reach the room, and a let-go to reach the TV. */
export const GRACE = 0.15;
/** Slower than this is standing still. */
const STILL = 0.6;
/** Seconds before a caught goat can set off again. */
export const DAZED = 1;
/** A goat's path in parts the rules hear of, for a TV that takes over. */
export const PARTS = 4;

const DT = 1 / LIVE_HZ;
const LAST = (GIANT_RUN_MS * LIVE_HZ) / 1000;

export interface GiantHud {
  /** Who's reached the marbles, first first. */
  home: string[];
  /** How many times each goat's been caught. */
  caught: Record<string, number>;
  /** The last quarter of the path each goat has reached. */
  at: Record<string, number>;
}

export interface Creeper {
  seat: string;
  /** How far along, 0 to PATH, and how fast. */
  x: number;
  v: number;
  home: boolean;
  caught: number;
  /** Seconds till it can set off again, and whether it's waiting for its button to be let go first. */
  dazed: number;
  letGo?: boolean;
  /** Where it was last caught, and the step, for the TV. */
  from: number;
  caughtAt: number;
  homeAt: number;
  gone: boolean;
}

export interface Giant {
  seat: string;
  is: 'rest' | 'stir' | 'fake' | 'look';
  /** Seconds left of that (a rest may be over: 0). */
  left: number;
  /** Look! pressed while it couldn't yet. */
  wants: boolean;
  /** Presses heard so far, or null before the first word from this phone, and whether its stick is pushed. */
  heard: number | null;
  pushed: boolean;
  gone: boolean;
}

export interface GiantState {
  /** Steps since GO. */
  t: number;
  rand: () => number;
  goats: Creeper[];
  giants: Giant[];
  home: string[];
  /** What this step did, for its sounds. */
  did: { stirs: number; looks: number; caught: number; home: number };
}

/** How many goats must reach the marbles, of this many: a third, at least one. */
export const goatsToReach = (goats: number): number => Math.max(1, Math.ceil(goats / 3));

const herd = (s: GiantState) => s.goats.filter((g) => !g.gone);
const awake = (s: GiantState) => s.giants.filter((g) => !g.gone);
export const looking = (s: GiantState): boolean => awake(s).some((g) => g.is === 'look');

/**
 * Seconds a giant rests on average, for near even chances (from the test's games): longer when
 * more than a third must get through (2 of 4), since that's harder. Letting go in the stir is
 * always safe, so a giant alone only half a second or so: the goats lose time to every look.
 * Several share the looks, so each rests for all of them and a little more.
 */
export const restOf = (goats: number, giants: number): number => Math.min(2.3, 2.02 + 2.6 * (goatsToReach(goats) / Math.max(1, goats) - 1 / 3)) * (giants > 1 ? 0.46 * giants * (1 + 0.08 * (giants - 1)) : 0.21);

function rest(s: GiantState, g: Giant, share = 1): void {
  g.is = 'rest';
  g.left = restOf(herd(s).length, awake(s).length) * share * (0.65 + 0.7 * s.rand());
}

function sendBack(s: GiantState, g: Creeper): void {
  g.from = g.x;
  g.caughtAt = s.t;
  g.x = g.v = 0;
  g.dazed = DAZED;
  g.letGo = true;
}

const has = (o: Record<string, number>, k: string) => (Object.hasOwn(o, k) ? o[k]! : 0);
const LONG_AGO = -10_000;
const CODE = ['rest', 'stir', 'fake', 'look'] as const;

export const giantSim: LiveSim<GiantState, PadInput, GiantHud> = {
  create({ a, b, seed, hud }, at) {
    const rand = liveRandom(seed + at);
    return {
      t: at,
      rand,
      goats: b.map((seat): Creeper => {
        const home = hud.home.includes(seat);
        return { seat, x: home ? PATH : (has(hud.at, seat) * PATH) / PARTS, v: 0, home, caught: has(hud.caught, seat), dazed: 0, from: 0, caughtAt: LONG_AGO, homeAt: LONG_AGO, gone: false };
      }),
      giants: a.map((seat): Giant => ({ seat, is: 'rest', left: 1.5, wants: false, heard: null, pushed: false, gone: false })),
      home: hud.home.filter((k) => b.includes(k)),
      did: { stirs: 0, looks: 0, caught: 0, home: 0 },
    };
  },

  step(s, input) {
    s.t++;
    s.did = { stirs: 0, looks: 0, caught: 0, home: 0 };
    for (const g of awake(s)) {
      const i = input(g.seat);
      let fake = false;
      if (i) {
        if (g.heard !== null && i.n > g.heard) g.wants = true;
        g.heard = i.n;
        const far = Math.hypot(i.x, i.y);
        fake = !g.pushed && far > 0.6;
        g.pushed = g.pushed ? far > 0.3 : far > 0.6;
      }
      g.left = Math.max(0, g.left - DT);
      if (g.left > 0) continue;
      if (g.is === 'stir') {
        g.is = 'look';
        g.left = LOOK;
        s.did.looks++;
      } else if (g.is === 'look') rest(s, g);
      // A fake costs a shorter rest.
      else if (g.is === 'fake') rest(s, g, 0.45);
      else if (g.wants || fake) {
        g.is = g.wants ? 'stir' : 'fake';
        g.wants = false;
        g.left = STIR;
        s.did.stirs++;
      }
    }
    const seen = awake(s).some((g) => g.is === 'look' && g.left < LOOK - GRACE);
    for (const g of herd(s)) {
      if (g.home) continue;
      g.dazed = Math.max(0, g.dazed - DT);
      const held = (input(g.seat)?.x ?? 0) >= 0.12;
      if (!held) g.letGo = false;
      const want = g.dazed > 0 || g.letGo || !held ? 0 : GOAT_RUN;
      g.v = want > g.v ? Math.min(want, g.v + (GOAT_RUN / START_UP) * DT) : Math.max(want, g.v - (GOAT_RUN / SKID) * DT);
      g.x += g.v * DT;
      if (g.x >= PATH) {
        Object.assign(g, { x: PATH, v: 0, home: true, homeAt: s.t });
        s.home.push(g.seat);
        s.did.home++;
      } else if (seen && (want > 0 || g.v > STILL)) {
        g.caught++;
        sendBack(s, g);
        s.did.caught++;
      }
    }
  },

  drop(s, seat) {
    for (const m of [...s.goats, ...s.giants]) if (m.seat === seat) m.gone = true;
    s.home = s.home.filter((k) => k !== seat);
  },

  // A TV that isn't running it: who's home and who's been caught is what the running one says.
  sync(s, hud) {
    s.home = hud.home.filter((k) => s.goats.some((g) => g.seat === k && !g.gone));
    for (const g of herd(s)) {
      const home = s.home.includes(g.seat);
      if (home && !g.home) Object.assign(g, { x: PATH, v: 0, homeAt: s.t });
      // Not there yet by the running TV's word: a step short of it.
      if (!home && g.home) g.x = PATH - 1;
      g.home = home;
      const caught = has(hud.caught, g.seat);
      if (caught > g.caught) sendBack(s, g);
      g.caught = caught;
    }
  },

  // Each goat's way along, then each giant's state and how long it has left.
  spots: (s) => [...herd(s).flatMap((g) => [Math.round(g.x * 10) / 10, 0]), ...awake(s).flatMap((g) => [CODE.indexOf(g.is), Math.round(g.left * 10) / 10])],
  place(s, spots) {
    const goats = herd(s);
    const giants = awake(s);
    if (spots.length !== (goats.length + giants.length) * 2) return false;
    goats.forEach((g, i) => {
      if (!g.home && Math.abs(g.x - spots[i * 2]!) > 5) g.x = Math.min(PATH - 0.1, Math.max(0, spots[i * 2]!));
    });
    giants.forEach((g, i) => {
      const [is, left] = [CODE[spots[(goats.length + i) * 2]!], spots[(goats.length + i) * 2 + 1]!];
      // Only when it's well out: the two hear a press a moment apart.
      if (is && (is === g.is ? Math.abs(left - g.left) > 0.5 : left > 0.3 && left < 1.4)) Object.assign(g, { is, left });
    });
    return true;
  },

  hud: (s) => ({
    home: [...s.home],
    caught: Object.fromEntries(herd(s).map((g) => [g.seat, g.caught])),
    at: Object.fromEntries(herd(s).map((g) => [g.seat, g.home ? PARTS : Math.min(PARTS - 1, Math.floor((g.x * PARTS) / PATH))])),
  }),

  winner(s) {
    if (s.home.length >= goatsToReach(herd(s).length) || !awake(s).length) return 'b';
    return s.t >= LAST ? 'a' : null;
  },
};

const counts = (o: unknown, max: number): o is Record<string, number> => !!o && typeof o === 'object' && !Array.isArray(o) && Object.values(o).every((n) => Number.isInteger(n) && n >= 0 && n <= max);

export const giant = liveGame<GiantHud>({
  id: 'giant',
  name: 'Sleeping Giant',
  how: 'Goats, creep up and take the marbles, but freeze when the giant looks. Giants, catch them moving.',
  controls: 'Hold to creep, let go to stop. Giants, tap Look!',
  tips: [
    'The giant always stirs just before its eyes open. Let go right then and you’re safe.',
    'Hold the button to creep. Let go and you stop at once.',
    'Caught moving? It’s back to the start, but you’re never out. Let go, then hold again.',
    'Giants: flick the stick to stir without looking. It fools them every time.',
    'The goats win when a third of them reach the marbles. Time’s up? The giants win.',
  ],
  sides: {
    shape: 'few',
    a: { one: 'Giant', many: 'Giants', how: 'Pretend to sleep, then tap Look! to catch goats moving. Flick the stick to fake a stir.' },
    b: { one: 'Goat', many: 'Goats', how: 'Hold to creep to the marbles. Let go when the giant stirs: if it sees you move, you start again.' },
  },
  min: 3,
  runMs: GIANT_RUN_MS,
  onTime: 'a',

  hud: (_a, b) => ({ home: [], caught: Object.fromEntries(b.map((k) => [k, 0])), at: Object.fromEntries(b.map((k) => [k, 0])) }),

  parseHud(raw, d) {
    const m = raw as Partial<GiantHud> | null;
    if (!m || typeof m !== 'object' || !Array.isArray(m.home) || !m.home.every((k) => typeof k === 'string') || !counts(m.caught, 1000) || !counts(m.at, PARTS)) return null;
    const { caught, at } = m;
    // Only those still here.
    return { home: [...new Set(m.home)].filter((k) => d.b.includes(k)), caught: Object.fromEntries(d.b.map((k) => [k, has(caught, k)])), at: Object.fromEntries(d.b.map((k) => [k, has(at, k)])) };
  },
});
