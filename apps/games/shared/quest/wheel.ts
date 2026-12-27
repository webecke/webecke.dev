/**
 * The minigame wheel: after everyone's turn, a big wheel on the TV spins and lands on the
 * round's minigame. The rules pick it first (`pickMinigame`); the wheel only shows that
 * pick. Its slices, how far it spins and where in the slice it stops all come from the
 * round, the pick and when it starts, so every TV draws the same spin, and a TV that opens
 * mid-spin joins it where it is. No React.
 *
 * Slices go clockwise from the top, slice 0 first, with the pointer at the top. The wheel
 * turns clockwise; `wheelAngle` says how far at any moment, and `underPointer` which slice
 * is under the pointer then. It ends exactly on `land`, the pick.
 */
import type { MinigameId } from './minigames/index';

/** How long the wheel has the TV: sweeping in, the spin, then the pick lit up. */
export const WHEEL_MS = 5_000;
/** After the host's "A different minigame": a shorter spin. */
export const WHEEL_AGAIN_MS = 3_200;
/** How many slices, at most and at least (fewer minigames than the least repeat round the wheel). */
export const WHEEL_MOST = 10;
export const WHEEL_LEAST = 8;
/** How long the landed pick stays lit before the intro card. */
export const WHEEL_HOLD_MS = 1_000;
/** How long the wheel takes to sweep in before it spins. */
export const WHEEL_IN_MS = 350;

export interface Wheel {
  /** Round the wheel, clockwise from the top. */
  slices: MinigameId[];
  /** The slice it lands on: the pick. */
  land: number;
  /** When it starts (ms, the server's clock). */
  at: number;
  /** How long the wheel moment is, all told. */
  ms: number;
  /** Whole turns it spins before it settles. */
  turns: number;
  /** Where in the landing slice the pointer stops, from its middle: -0.25 to 0.25 of a slice, clear of its edges. */
  nudge: number;
}

/** A number from text, the same everywhere. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A small seeded random (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * The wheel for a pick: the pick and others from `fits` (the minigames that fit how many
 * play), `WHEEL_MOST` slices when there are that many, every one when there are fewer, and
 * repeated round the wheel to `WHEEL_LEAST` when there are fewer than that. `again`: after
 * the host skipped one, a shorter spin. The pick may then be on more than one slice; it
 * lands on one of them.
 */
export function makeWheel({ pick, fits, round, at, again = false }: { pick: MinigameId; fits: readonly MinigameId[]; round: number; at: number; again?: boolean }): Wheel {
  const rand = seeded(hash(`${round}:${at}:${pick}:${again ? 1 : 0}`));
  const others = shuffle(
    [...new Set(fits)].filter((id) => id !== pick),
    rand,
  ).slice(0, WHEEL_MOST - 1);
  // One of each, in a shuffled ring; repeated round the wheel when there are too few.
  const base = shuffle([pick, ...others], rand);
  let count = Math.max(WHEEL_LEAST, base.length);
  // The last slice is never the first one's twin (they'd sit side by side).
  if (base.length > 1 && (count - 1) % base.length === 0) count++;
  const slices = Array.from({ length: count }, (_, i) => base[i % base.length]!);
  const twins = slices.flatMap((id, i) => (id === pick ? [i] : []));
  const land = twins[Math.floor(rand() * twins.length)]!;
  return {
    slices,
    land,
    at,
    ms: again ? WHEEL_AGAIN_MS : WHEEL_MS,
    turns: again ? 3 : 5 + Math.floor(rand() * 2),
    nudge: (rand() - 0.5) * 0.5,
  };
}

/** What drawing a spin needs: a wheel's shape, whatever its slices are. */
export type Spin = Pick<Wheel, 'land' | 'ms' | 'turns' | 'nudge'> & { slices: readonly unknown[] };

/** How long it spins, from when it starts turning until it stops. */
export const spinMs = (w: Pick<Wheel, 'ms'>) => w.ms - WHEEL_IN_MS - WHEEL_HOLD_MS;
/** When it stops, from the start of the moment. */
export const landsAt = (w: Pick<Wheel, 'ms'>) => w.ms - WHEEL_HOLD_MS;

/** Degrees a slice takes. */
export const sliceDeg = (w: Pick<Spin, 'slices'>) => 360 / Math.max(1, w.slices.length);

/** Where the wheel ends up, in degrees turned clockwise from where it started. */
export function endAngle(w: Spin): number {
  return 360 * w.turns - (w.land + 0.5 + w.nudge) * sliceDeg(w);
}

/**
 * Slows like a real wheel against its peg, the same drag all the way: fastest out of the
 * gate, then slower and slower, still ticking slices past until the very end. `x` from 0 to 1.
 */
export function spinEase(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - (1 - c) ** 2;
}

/** How fast it starts, as a multiple of its average speed (the slope of `spinEase` at 0). */
export const SPIN_KICK = 2;

/** How far the wheel has turned (degrees, clockwise) `t` ms into the moment. */
export function wheelAngle(w: Spin, t: number): number {
  const end = endAngle(w);
  if (t <= WHEEL_IN_MS) return 0;
  return end * spinEase((t - WHEEL_IN_MS) / spinMs(w));
}

/** Pegs closer together than this (ms) click as one. */
const PEG_GAP_MS = 32;

/**
 * When each peg passes the pointer, in ms from the start of the moment, and how fast the
 * wheel turns then (0 to 1, of its fastest): `wheelAngle` the other way round, so each
 * click can be set before its peg gets there.
 */
export function pegTimes(w: Spin): { at: number; speed: number }[] {
  const end = endAngle(w);
  const out: { at: number; speed: number }[] = [];
  for (let k = 0; k * sliceDeg(w) < end; k++) {
    const speed = Math.sqrt(1 - (k * sliceDeg(w)) / end);
    const at = WHEEL_IN_MS + spinMs(w) * (1 - speed);
    if (!out.length || at - out.at(-1)!.at > PEG_GAP_MS) out.push({ at, speed });
  }
  return out;
}

/** The slice under the pointer when the wheel has turned `angle` degrees. */
export function underPointer(w: Pick<Spin, 'slices'>, angle: number): number {
  const s = sliceDeg(w);
  const at = (((-angle % 360) + 360) % 360) / s;
  return Math.min(w.slices.length - 1, Math.floor(at));
}
