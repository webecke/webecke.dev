/**
 * Gatecrash's levels: each one is made from its number, so every phone gets the same
 * road. Later levels are longer and quicker, bring in new things one at a time (spikes
 * from level 2, crates from 3, gates that grow when you shoot them from 4, three gates in
 * a row from 5, swinging blades from 6), and make the Gatekeeper a closer match. Speed,
 * length and the Gatekeeper's share stop climbing after the early levels; more levels
 * keep coming after that, with no last one. Levels 1 to 40 stay as they first shipped.
 *
 * Each level is checked before anyone plays it: the computer player (`autoplay`, which
 * always takes the gate that leaves the biggest band) has to reach the Gatekeeper, and
 * the Gatekeeper's strength is set from how that went. So picking the best gate every
 * time always wins, with room to spare on early levels and less later on; picking badly
 * loses. Upgrades make up for a few wrong picks.
 */
import { MAX_BAND, ROAD, applyGate, autoplay, makeRng, type GateOp, type LevelPlan, type ThingSpec } from './game';

/** The first stretch of levels, kept exactly as they shipped. Later levels use the same generator. */
export const FIRST_LEVELS = 40;
/** Archers at the start, before upgrades. */
export const START_BAND = 3;

/** A level number the generator and the pages will accept. */
export const isLevelNumber = (n: number) => Number.isSafeInteger(n) && n >= 1;

/** How much of the best band the Gatekeeper needs, by level: a gentle start, a closer fight later. */
export function bossShare(level: number): number {
  return Math.min(0.82, 0.45 + 0.012 * (level - 1));
}

export const levelSpeed = (level: number) => 8 + Math.min(3, (level - 1) * 0.08);
export const levelLength = (level: number) => Math.min(430, 230 + (level - 1) * 6);

const cache = new Map<number, LevelPlan>();

/** Level n's plan (n from 1 up, with no last level), or undefined. */
export function levelPlan(n: number): LevelPlan | undefined {
  if (!isLevelNumber(n)) return undefined;
  const hit = cache.get(n);
  if (hit) return hit;
  let plan: LevelPlan | null = null;
  for (let attempt = 0; attempt < 40 && !plan; attempt++) plan = tryLevel(n, attempt);
  // Every level finds one well before this; a plain road is the last resort.
  plan ??= tryLevel(n, 0, true);
  if (!plan) return undefined;
  cache.set(n, plan);
  return plan;
}

const BIG = 1_000_000;

function tryLevel(level: number, attempt: number, plain = false): LevelPlan | null {
  const rand = makeRng(level * 1009 + attempt * 7 + 1);
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
  const between = (a: number, b: number) => a + rand() * (b - a);
  const int = (a: number, b: number) => Math.floor(between(a, b + 1));

  const length = levelLength(level);
  const speed = levelSpeed(level);
  const things: ThingSpec[] = [];
  /** The band if every pick so far was the best one: the next gates are sized to it. */
  let e = START_BAND;
  let z = 16;
  let lastWasGates = false;
  let bandits = 0;

  while (z < length - 26) {
    const kinds: { kind: ThingSpec['kind']; w: number }[] = [{ kind: 'gates', w: lastWasGates ? 1 : 5 }];
    if (!plain) {
      kinds.push({ kind: 'bandits', w: lastWasGates ? (level === 1 ? 2 : 3) : 0.6 });
      if (level >= 2) kinds.push({ kind: 'spikes', w: 1.6 });
      if (level >= 3) kinds.push({ kind: 'crate', w: 1.2 });
      if (level >= 6) kinds.push({ kind: 'blade', w: 1.4 });
    }
    const total = kinds.reduce((s, k) => s + k.w, 0);
    let r = rand() * total;
    let kind = kinds[0]!.kind;
    for (const k of kinds) {
      r -= k.w;
      if (r <= 0) {
        kind = k.kind;
        break;
      }
    }
    if (level === 1 && kind === 'bandits' && bandits >= 2) kind = 'gates';

    if (kind === 'gates') {
      // Keep the band near the level's curve: a row that would grow it far past is dealt again.
      const want = curve(level, z / length);
      let row = gateRow(level, e, want, rand, pick, int);
      for (let i = 0; i < 12 && Math.max(...row.map((g) => applyGate(g, e))) > want * 1.5 + 2; i++) row = gateRow(level, e, want, rand, pick, int);
      things.push({ kind: 'gates', z, gates: row });
      e = Math.max(...row.map((g) => applyGate(g, e)));
      z += between(15, 19);
      lastWasGates = true;
    } else if (kind === 'bandits') {
      const share = level === 1 ? between(0.35, 0.55) : between(0.5, 0.7 + Math.min(0.2, level * 0.005));
      const count = Math.max(2, Math.round(e * share));
      things.push({ kind: 'bandits', z: z + 4, x: between(-1.5, 1.5), count });
      // Arrows thin them out on the way in; the rest fall one for one.
      e = Math.max(1, e - Math.max(0, count - Math.round(e * 0.4)));
      bandits++;
      z += between(20, 24);
      lastWasGates = false;
    } else if (kind === 'spikes') {
      const width = between(2.2, 3.4);
      const side = pick(['left', 'right', 'middle'] as const);
      const x0 = side === 'left' ? -ROAD : side === 'right' ? ROAD - width : -width / 2;
      things.push({ kind: 'spikes', z, x0, x1: x0 + width });
      z += between(13, 16);
      lastWasGates = false;
    } else if (kind === 'crate') {
      const recruits = rand() < 0.55;
      const hp = Math.max(2, Math.round(e * 0.25 + 1));
      things.push({
        kind: 'crate',
        z: z + 8,
        x: between(-1.8, 1.8),
        hp,
        prize: recruits ? { recruits: Math.max(2, Math.round(e * between(0.2, 0.35))) } : { coins: 4 + Math.floor(level / 2) },
      });
      z += between(18, 22);
      lastWasGates = false;
    } else {
      things.push({ kind: 'blade', z, cx: 0, amp: between(1.4, 1.9), period: between(1.6, 2.6), phase: rand() });
      z += between(14, 17);
      lastWasGates = false;
    }
  }

  // Try it with the best picks, the Gatekeeper too strong to beat, and see how it goes.
  const draft: LevelPlan = { level, length, speed, things, bossHp: BIG };
  const run = autoplay(draft, { band: START_BAND, power: 1 }, { stopAtBoss: true });
  if (run.phase !== 'boss') return null;
  const dealt = BIG - run.boss.hp;
  const reach = run.band + dealt;
  // The curve keeps rising with the level number, but a band never grows past MAX_BAND.
  // Levels 1 to 40 never ask for more than that, so their roads stay the same.
  if (run.band < Math.min(MAX_BAND, Math.max(6, curve(level, 1) * 0.3))) return null;
  const bossHp = Math.max(5, Math.floor(reach * bossShare(level)));
  const plan: LevelPlan = { ...draft, bossHp };
  const check = autoplay(plan, { band: START_BAND, power: 1 });
  return check.phase === 'won' ? plan : null;
}

/** The band the level means you to have at a point (0 to 1) along the road, picking well. */
export function curve(level: number, at: number): number {
  const peak = 24 + level * 4;
  return START_BAND + (peak - START_BAND) * Math.pow(Math.max(0, Math.min(1, at)), 0.8);
}

/**
 * A row of gates for a band of about e. Usually one is best, but not by much, and which
 * it is takes a moment's sums: +8 or ×2? Early rows are easy calls (a plus beside a minus).
 */
function gateRow(level: number, e: number, want: number, rand: () => number, pick: <T>(xs: readonly T[]) => T, int: (a: number, b: number) => number): GateOp[] {
  const add = (n: number, charge = false): GateOp => ({ op: 'add', amount: n, ...(charge ? { charge: true } : {}) });
  // Room to grow before the band runs past the curve.
  const room = Math.max(3, Math.min(Math.round(e * 1.2), Math.round(want * 1.4 - e)));
  const grow = () => Math.max(2, int(Math.min(room, Math.round(e * 0.5)), room));
  const shrink = () => Math.max(2, int(Math.round(e * 0.25), Math.max(3, Math.round(e * 0.6))));
  const behind = e < want * 0.8;
  const types: ('easy' | 'close' | 'lesser' | 'charge')[] = ['easy'];
  if (level >= 2 && e * 2 <= want * 1.5 + 2) types.push('close', 'close');
  if (behind) types.push('close', 'easy');
  if (level >= 4) types.push('charge');
  if (level >= 7 && e > want * 1.1) types.push('lesser');
  let row: GateOp[];
  switch (level <= 1 ? 'easy' : pick(types)) {
    case 'easy':
      row = [rand() < 0.5 || e < 3 || e * 2 > want * 1.5 ? add(grow()) : { op: 'mul', factor: 2 }, rand() < 0.5 ? add(-shrink()) : { op: 'div', divisor: 2 }];
      break;
    case 'close': {
      // A plus close to doubling, beside the doubling (or tripling a small band).
      const factor = e <= 6 && rand() < 0.4 ? 3 : 2;
      const near = Math.max(2, Math.round(e * (factor - 1) * (0.7 + rand() * 0.6)));
      row = [add(near), { op: 'mul', factor }];
      break;
    }
    case 'lesser':
      // Both cost something: lose the fewest.
      row = [add(-shrink()), { op: 'div', divisor: pick([2, 3]) }];
      break;
    case 'charge':
      // A small minus that grows past the plus if you keep shooting it.
      row = [add(Math.max(2, Math.round(e * 0.4))), add(-int(2, 6), true)];
      break;
  }
  if (level >= 5 && rand() < 0.35) row.push(rand() < 0.5 ? add(-shrink()) : add(Math.max(1, Math.round(e * 0.3))));
  // Shuffle, so the best isn't always on one side.
  for (let i = row.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [row[i], row[j]] = [row[j]!, row[i]!];
  }
  return row;
}

/** Stars for a won level, from how many archers were left over the Gatekeeper's strength. */
export function starsFor(leftover: number, bossHp: number): 1 | 2 | 3 {
  const share = leftover / Math.max(1, bossHp);
  return share >= 0.6 ? 3 : share >= 0.25 ? 2 : 1;
}
