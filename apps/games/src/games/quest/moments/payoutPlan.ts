/**
 * When each marble of a payout lands (Payout.tsx): the last places first and the winner
 * last, each person's marbles one after another. The purse's count and the TV's standings
 * both read it, so they tick up with the marbles, one landing at a time, and agree. Then
 * the standings slide to their new order. No React, so the tests can check it.
 */

/** The most marbles drawn falling into one purse; past that, each is worth more than one. */
export const MAX_DROPS = 10;
/** A marble's fall (`.quest-drop` in styles.css): how long it takes, and when in it it lands in the purse. */
export const DROP_MS = 700;
export const LAND_AT = 0.88;
/** From a marble setting off to it landing, in seconds. */
export const FALL = (DROP_MS / 1000) * LAND_AT;
/** Seconds between one person's marbles. */
export const DROP_GAP = 0.12;
/** When each step of the podium starts: 3rd, then 2nd, then the winner. People below it go first. */
const STEP_AT: Record<number, number> = { 3: 1.2, 2: 1.9, 1: 2.6 };
const REST_AT = 0.7;
const REST_GAP = 0.12;
/** People who tied on a step start a moment apart, left to right. */
const TIE_GAP = 0.15;
/** After the last marble lands, the standings wait this long, then slide to their new order. */
export const SETTLE = 0.5;
/** How long the slide takes, in ms. */
export const SLIDE_MS = 650;

export interface PlanRow {
  key: string;
  /** 1 for first; people who tied share one. */
  place: number;
  marbles: number;
}

export interface Planned {
  /** When their first marble sets off, in seconds from the start. */
  start: number;
  /** Each marble: when it lands, and how many have landed with it. */
  drops: { at: number; total: number }[];
}

export interface PayoutPlan {
  rows: Record<string, Planned>;
  /** When the last marble lands. */
  done: number;
  /** When the standings slide to their new order. */
  settle: number;
}

/** What each marble drawn is worth: as even as can be, adding up to `marbles`. */
export function dropsFor(marbles: number): number[] {
  const n = Math.min(MAX_DROPS, Math.max(0, Math.floor(marbles)));
  return Array.from({ length: n }, (_, i) => Math.floor(((i + 1) * marbles) / n) - Math.floor((i * marbles) / n));
}

export function payoutPlan(rows: readonly PlanRow[]): PayoutPlan {
  const sorted = [...rows].sort((a, b) => a.place - b.place);
  const out: Record<string, Planned> = {};
  let done = 0;
  let rest = 0;
  const tied = new Map<number, number>();
  for (const r of sorted) {
    let start: number;
    if (r.place <= 3) {
      const k = tied.get(r.place) ?? 0;
      tied.set(r.place, k + 1);
      start = STEP_AT[r.place]! + k * TIE_GAP;
    } else start = REST_AT + rest++ * REST_GAP;
    let total = 0;
    const drops = dropsFor(r.marbles).map((worth, i) => ({ at: start + i * DROP_GAP + FALL, total: (total += worth) }));
    out[r.key] = { start, drops };
    done = Math.max(done, drops.at(-1)?.at ?? start);
  }
  return { rows: out, done, settle: done + SETTLE };
}

/** When marbles land, for the clinks: every landing in order, those within 30 ms of each other as one. */
export function clinksOf(plan: PayoutPlan): number[] {
  const all = Object.values(plan.rows)
    .flatMap((r) => r.drops.map((d) => d.at))
    .sort((a, b) => a - b);
  const out: number[] = [];
  for (const at of all) if (!out.length || at - out.at(-1)! > 0.03) out.push(at);
  return out;
}

/** How many of someone's marbles have landed `t` seconds in. */
export function landed(p: Planned | undefined, t: number): number {
  if (!p) return 0;
  let n = 0;
  for (const d of p.drops) if (d.at <= t) n = d.total;
  return n;
}

/** How many marbles have landed in this purse, or null before its first lands (a payout of 0 shows from its turn). */
export function purseAt(p: Planned | undefined, t: number): number | null {
  if (!p) return null;
  if (!p.drops.length) return t >= p.start + FALL ? 0 : null;
  return t >= p.drops[0]!.at ? landed(p, t) : null;
}

/**
 * The standings as the TV has shown them: most Boxes, then most marbles (the rules'
 * `standings`), from counts that may lag the game's. `order` is who's where, top first
 * (ties in piece order); `place` is each piece's place, ties sharing one.
 */
export function standingsOf(counts: readonly { boxes: number; marbles: number }[]): { order: number[]; place: number[] } {
  const order = counts.map((_, i) => i).sort((a, b) => counts[b]!.boxes - counts[a]!.boxes || counts[b]!.marbles - counts[a]!.marbles || a - b);
  const place: number[] = [];
  order.forEach((i, k) => {
    const prev = order[k - 1];
    const same = prev !== undefined && counts[prev]!.boxes === counts[i]!.boxes && counts[prev]!.marbles === counts[i]!.marbles;
    place[i] = same ? place[prev]! : k + 1;
  });
  return { order, place };
}

/**
 * Each piece's marbles on the TV's standings `t` seconds into a payout: what they had
 * before it, plus what has landed in their purse.
 */
export function payoutTotals(plan: PayoutPlan, after: readonly number[], earned: readonly number[], t: number): number[] {
  return after.map((m, i) => Math.max(0, m - (earned[i] ?? 0)) + landed(plan.rows[String(i)], t));
}
