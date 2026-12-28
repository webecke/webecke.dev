/**
 * The live kit (docs/quest.md, "Two sides"): a minigame of two sides that happens on the TV
 * as you watch, with phones as controllers, like Goat Royale. No React.
 *
 * - **Where it runs:** the lead TV runs the game (`LiveSim`, plain functions a fixed 60 times
 *   a second) from the seed, hears every phone's stick on the stream, and draws it. What's on
 *   that TV is what happened.
 * - **What the rules keep:** who's on each side, the seed, when it starts, the game's `hud`
 *   (a few numbers for the phones, such as who's out), and which side won, all from the TV
 *   (`{ t: 'hud', hud }`, `{ t: 'over', winner, hud }`), checked by the game.
 * - **Presses** reach a sim as a count that starts at 0 at GO (`countPresses`), whatever a
 *   phone's own count is, so nothing goes off by itself when a phone or a TV is reloaded.
 * - **A TV that goes:** the next one (or the same one, reloaded) builds the game again from
 *   the seed, the hud and how long it's been going. If none comes, time runs out and
 *   `onTime` wins.
 * - **Leaving:** someone who leaves is out; a side with nobody left loses.
 */
import type { ActivityChange, ActivityCtx } from '../../party/activity';
import { sidePlaces, type Minigame, type SideRole, type SidesShape } from '../minigame';

/** The sides on screen and a 3, 2, 1 before GO. */
export const LIVE_COUNT_MS = 5_000;
/** Who won, before the payout. */
export const LIVE_END_MS = 5_000;
/** How long past the end of time the rules wait to hear from the TV. */
export const LIVE_GRACE_MS = 4_000;
/** Steps a second. */
export const LIVE_HZ = 60;

export interface LiveData<H> {
  a: string[];
  b: string[];
  seed: number;
  phase: 'play' | 'end' | 'done';
  /** GO (ms). */
  goAt: number;
  until: number;
  hud: H;
  winner: 'a' | 'b' | null;
}

export interface LiveView<H> {
  phase: LiveData<H>['phase'];
  a: string[];
  b: string[];
  seed: number;
  hud: H;
  winner: 'a' | 'b' | null;
  /** ms until GO; below 0 once it's going. */
  goIn: number;
  /** How long a game lasts, ms. */
  runMs: number;
  /** ms until this phase ends. */
  endsIn: number;
}

/** What a sim starts from. */
export interface LiveStart<H> {
  a: string[];
  b: string[];
  seed: number;
  hud: H;
}

/**
 * A live game: a state the page steps and draws. Everything it does comes from the seed and
 * the inputs, and `Math.random` and clocks stay out, so tests can play it.
 */
export interface LiveSim<S, I, H> {
  /** The game `at` steps in (0 at GO; more when a TV takes over mid-game, with the hud so far). */
  create(start: LiveStart<H>, at: number): S;
  /**
   * One step of 1/LIVE_HZ seconds, changing `s`. `input(seat)`: that phone's latest, or null.
   * `s` keeps its own count of time.
   */
  step(s: S, input: (seat: string) => I | null): void;
  /** Someone left. */
  drop(s: S, seat: string): void;
  /** On a TV that isn't running the game: what the running one says goes (who's out). */
  sync?(s: S, hud: H): void;
  /** Where everyone is, for other TVs: x and y of each in turn, whole numbers or a decimal place. */
  spots?(s: S): number[];
  /** On a TV that isn't running it: puts those far from where the running one has them right. False if it's not about these people. */
  place?(s: S, spots: number[]): boolean;
  hud(s: S): H;
  /** The side that's won, or null while it's going. It must say by the end of `runMs`. */
  winner(s: S): 'a' | 'b' | null;
}

export interface LiveRules<H> {
  id: string;
  name: string;
  how: string;
  controls: string;
  tips: string[];
  sides: { shape: SidesShape; a: SideRole; b: SideRole };
  min: number;
  runMs: number;
  /** The side that wins if time runs out (and the TV never said). */
  onTime: 'a' | 'b';
  /** The hud before anything's happened. */
  hud(a: string[], b: string[]): H;
  /** The TV's hud, checked and cleaned, or null to refuse it. */
  parseHud(raw: unknown, d: { a: string[]; b: string[] }): H | null;
  /** Marbles of their own for some players, on top of their side's, from the last hud (Hiding in the Herd's flags). */
  bonus?(hud: H, d: { a: string[]; b: string[] }): Record<string, number>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function liveGame<H>(g: LiveRules<H>): Minigame<LiveData<H>, never> {
  const end = (d: LiveData<H>, winner: 'a' | 'b', now: number): LiveData<H> => ({ ...d, phase: 'end', winner, until: now + LIVE_END_MS });
  return {
    id: g.id,
    name: g.name,
    how: g.how,
    controls: g.controls,
    tips: g.tips,
    players: { min: g.min, max: 24 },
    round: false,
    duel: false,
    sides: g.sides,
    runsOn: 'tv',

    start(players, ctx, sides) {
      const keys = players.map((p) => p.key);
      const a = sides?.a ?? keys.slice(0, 1);
      const b = sides?.b ?? keys.slice(1);
      const goAt = ctx.now.getTime() + LIVE_COUNT_MS;
      return { a, b, seed: Math.floor(ctx.rand() * 2 ** 31), phase: 'play', goAt, until: goAt + g.runMs + LIVE_GRACE_MS, hud: g.hud(a, b), winner: null };
    },

    // Phones send only their controls, on the stream.
    parse: () => null,
    apply: () => ({ error: 'That didn’t make sense.' }),

    runner(d, raw, ctx: ActivityCtx): ActivityChange<LiveData<H>> {
      const now = ctx.now.getTime();
      if (d.phase !== 'play' || now < d.goAt) return { data: d };
      const m = raw as { t?: unknown; hud?: unknown; winner?: unknown } | null;
      const over = m?.t === 'over' && (m.winner === 'a' || m.winner === 'b') ? m.winner : null;
      if (!m || (m.t !== 'hud' && !over)) return { error: 'That didn’t make sense.' };
      const hud = g.parseHud(m.hud, d);
      if (hud === null) return { error: 'That didn’t make sense.' };
      if (over) return { data: end({ ...d, hud }, over, now) };
      return { data: same(hud, d.hud) ? d : { ...d, hud } };
    },

    leave(d, seat, ctx) {
      const next = { ...d, a: d.a.filter((k) => k !== seat), b: d.b.filter((k) => k !== seat) };
      if (d.phase !== 'play' || (next.a.length && next.b.length)) return next;
      return end(next, next.a.length ? 'a' : 'b', ctx.now.getTime());
    },

    deadline: (d) => (d.phase === 'done' ? null : d.until),

    timeout(d, ctx) {
      const now = ctx.now.getTime();
      if (d.phase === 'done' || now < d.until) return null;
      return d.phase === 'play' ? end(d, g.onTime, now) : { ...d, phase: 'done' };
    },

    view: (d, looking): LiveView<H> => ({
      phase: d.phase,
      a: d.a,
      b: d.b,
      seed: d.seed,
      hud: d.hud,
      winner: d.winner,
      goIn: d.goAt - looking.now,
      runMs: g.runMs,
      endsIn: d.phase === 'done' ? 0 : Math.max(0, d.until - looking.now),
    }),

    result: (d) => (d.phase === 'done' && d.winner ? { ...sidePlaces(d, d.winner), ...(g.bonus && { bonus: g.bonus(d.hud, d) }) } : null),
  };
}

/** Where everyone is, as the lead TV streams it to the others. */
export interface LiveSpots {
  seed: number;
  at: number[];
}

export function parseSpots(raw: unknown): LiveSpots | null {
  const m = raw as Partial<LiveSpots> | null;
  if (!m || typeof m !== 'object' || !Number.isInteger(m.seed) || !Array.isArray(m.at) || m.at.length > 60 || !m.at.every((n) => Number.isFinite(n))) return null;
  return { seed: m.seed!, at: m.at };
}

/** `spots` for these, in turn. */
export const spotsOf = (all: { x: number; y: number }[]): number[] => all.flatMap((o) => [Math.round(o.x * 10) / 10, Math.round(o.y * 10) / 10]);

/** `place` for these: moves any more than `far` off (nearer is only the stream's delay). */
export function placeAll(all: { x: number; y: number }[], spots: number[], far: number): boolean {
  if (spots.length !== all.length * 2) return false;
  all.forEach((o, i) => {
    const [x, y] = [spots[i * 2]!, spots[i * 2 + 1]!];
    if (Math.hypot(o.x - x, o.y - y) > far) (o.x = x), (o.y = y);
  });
  return true;
}

/** A small seeded random (mulberry32), for a sim. */
export function liveRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A phone's stick (-1 to 1 each way) and how many times its button has been pressed, so a lost message never loses a press. */
export interface PadInput {
  x: number;
  y: number;
  n: number;
}

/** A pad's stream message, or null for junk. */
export function parsePad(raw: unknown): PadInput | null {
  const m = raw as Partial<PadInput> | null;
  if (!m || typeof m !== 'object' || !Number.isFinite(m.x) || !Number.isFinite(m.y) || !Number.isInteger(m.n)) return null;
  const len = Math.max(1, Math.hypot(m.x!, m.y!));
  return { x: m.x! / len, y: m.y! / len, n: m.n! };
}

/** What a TV has heard from one phone: its own count last time, and the presses counted for the game. */
export interface PressCount {
  heard: number;
  presses: number;
}

/** More presses than this between two messages is a phone that started counting again, not a person. */
const MOST_PRESSES = 8;

/**
 * Counts a phone's presses for the game from the count it sends. The first message, or one
 * that jumps (the phone was reloaded and counts from somewhere else), is only a place to count
 * from.
 */
export function countPresses(prev: PressCount | undefined, n: number): PressCount {
  const more = prev ? n - prev.heard : 0;
  return { heard: n, presses: (prev?.presses ?? 0) + (more > 0 && more <= MOST_PRESSES ? more : 0) };
}
