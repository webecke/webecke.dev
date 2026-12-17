/**
 * Playing a Pulse chart: judging each press against the notes, holds, combo, the score
 * and the grade. Times are in seconds on the song's own clock (the page works that out
 * from the audio clock, less the player's timing offset). No React.
 */
import type { Chart, ChartNote } from './chart';

export type Judgement = 'perfect' | 'great' | 'good' | 'miss';
export const JUDGEMENTS: Judgement[] = ['perfect', 'great', 'good', 'miss'];

/** How far off a press can be, either way, in seconds. */
export const WINDOWS = { perfect: 0.045, great: 0.09, good: 0.135 } as const;
/** A hold let go this close to its end counts as held all the way. */
export const HOLD_GRACE = 0.12;

const WORTH: Record<Judgement, number> = { perfect: 1, great: 0.75, good: 0.4, miss: 0 };

export interface Judged {
  note: ChartNote;
  judgement: Judgement;
  /** Seconds early (negative) or late (positive), when pressed. */
  offset: number | null;
  /** When it was decided. */
  at: number;
}

export interface Run {
  chart: Chart;
  /** Each note's judgement, by id, once decided. */
  done: Map<number, Judged>;
  /** Holds being held: the pad, the note, and how it was pressed. */
  holding: Map<number, { note: ChartNote; judgement: Judgement; offset: number }>;
  /** Index of the first note not yet decided, to start looking from. */
  cursor: number;
  combo: number;
  maxCombo: number;
  counts: Record<Judgement, number>;
  early: number;
  late: number;
}

export function newRun(chart: Chart): Run {
  return { chart, done: new Map(), holding: new Map(), cursor: 0, combo: 0, maxCombo: 0, counts: { perfect: 0, great: 0, good: 0, miss: 0 }, early: 0, late: 0 };
}

export function judgementFor(offset: number): Judgement | null {
  const a = Math.abs(offset);
  if (a <= WINDOWS.perfect) return 'perfect';
  if (a <= WINDOWS.great) return 'great';
  if (a <= WINDOWS.good) return 'good';
  return null;
}

function decide(run: Run, note: ChartNote, judgement: Judgement, offset: number | null, at: number): Judged {
  const j: Judged = { note, judgement, offset, at };
  run.done.set(note.id, j);
  run.counts[judgement]++;
  if (judgement === 'miss') run.combo = 0;
  else {
    run.combo++;
    run.maxCombo = Math.max(run.maxCombo, run.combo);
  }
  if (offset !== null && judgement !== 'perfect' && judgement !== 'miss') {
    if (offset < 0) run.early++;
    else run.late++;
  }
  const notes = run.chart.notes;
  while (run.cursor < notes.length && run.done.has(notes[run.cursor]!.id)) run.cursor++;
  return j;
}

/**
 * A press on a pad at time `t`: it takes the nearest note on that pad still waiting, if
 * one is close enough. A press with no note near does nothing. Returns what it judged:
 * a tap at once; a hold's judgement waits until it's let go or done (see `release`, `tick`).
 */
export function press(run: Run, lane: number, t: number): { note: ChartNote; judgement: Judgement; offset: number; held: boolean } | null {
  if (run.holding.has(lane)) return null;
  const notes = run.chart.notes;
  let best: ChartNote | null = null;
  for (let i = run.cursor; i < notes.length; i++) {
    const n = notes[i]!;
    if (n.time > t + WINDOWS.good) break;
    if (n.lane !== lane || run.done.has(n.id) || [...run.holding.values()].some((h) => h.note.id === n.id)) continue;
    if (Math.abs(n.time - t) > WINDOWS.good) continue;
    if (!best || Math.abs(n.time - t) < Math.abs(best.time - t)) best = n;
  }
  if (!best) return null;
  const offset = t - best.time;
  const judgement = judgementFor(offset)!;
  if (best.kind === 'hold') {
    run.holding.set(lane, { note: best, judgement, offset });
    return { note: best, judgement, offset, held: true };
  }
  decide(run, best, judgement, offset, t);
  return { note: best, judgement, offset, held: false };
}

const WORSE: Record<Judgement, Judgement> = { perfect: 'great', great: 'good', good: 'miss', miss: 'miss' };

/** Letting go of a pad: a hold let go early loses a grade, or misses if let go well before its end. */
export function release(run: Run, lane: number, t: number): Judged | null {
  const h = run.holding.get(lane);
  if (!h) return null;
  run.holding.delete(lane);
  const { note } = h;
  if (t >= note.end - HOLD_GRACE) return decide(run, note, h.judgement, h.offset, t);
  const held = (t - note.time) / Math.max(0.001, note.end - note.time);
  return decide(run, note, held >= 0.75 ? WORSE[h.judgement] : 'miss', h.offset, t);
}

/** The clock moves on to `t`: notes gone past without a press miss, and holds held to the end finish. */
export function tick(run: Run, t: number): Judged[] {
  const out: Judged[] = [];
  for (const [lane, h] of run.holding) {
    if (t >= h.note.end) {
      run.holding.delete(lane);
      out.push(decide(run, h.note, h.judgement, h.offset, h.note.end));
    }
  }
  const notes = run.chart.notes;
  for (let i = run.cursor; i < notes.length; i++) {
    const n = notes[i]!;
    if (n.time + WINDOWS.good >= t) break;
    if (run.done.has(n.id) || [...run.holding.values()].some((h) => h.note.id === n.id)) continue;
    out.push(decide(run, n, 'miss', null, n.time + WINDOWS.good));
  }
  return out;
}

/** Every note decided. */
export function finished(run: Run): boolean {
  return run.done.size === run.chart.notes.length;
}

export const GRADES = ['S+', 'S', 'A', 'B', 'C', 'D'] as const;
export type Grade = (typeof GRADES)[number];

const GRADE_AT: [Grade, number][] = [
  ['S+', 990_000],
  ['S', 950_000],
  ['A', 900_000],
  ['B', 800_000],
  ['C', 700_000],
];

export function gradeFor(score: number): Grade {
  return GRADE_AT.find(([, at]) => score >= at)?.[0] ?? 'D';
}

export interface Result {
  /** Out of 1,000,000: 90% for how close each note was, 10% for the longest combo. */
  score: number;
  /** Percent, 0 to 100, for how close each note was. */
  accuracy: number;
  grade: Grade;
  maxCombo: number;
  counts: Record<Judgement, number>;
  early: number;
  late: number;
  fullCombo: boolean;
  allPerfect: boolean;
}

/** The score so far (notes not yet decided count as nothing), or at the end. */
export function resultOf(run: Run): Result {
  const total = run.chart.notes.length || 1;
  let worth = 0;
  for (const j of run.done.values()) worth += WORTH[j.judgement];
  const accuracy = (100 * worth) / total;
  const score = Math.round(900_000 * (worth / total) + 100_000 * (run.maxCombo / total));
  const complete = finished(run);
  return {
    score,
    accuracy,
    grade: gradeFor(score),
    maxCombo: run.maxCombo,
    counts: { ...run.counts },
    early: run.early,
    late: run.late,
    fullCombo: complete && run.counts.miss === 0,
    allPerfect: complete && run.counts.perfect === run.chart.notes.length,
  };
}

/** Accuracy so far, over the notes decided (100 before any). */
export function liveAccuracy(run: Run): number {
  if (!run.done.size) return 100;
  let worth = 0;
  for (const j of run.done.values()) worth += WORTH[j.judgement];
  return (100 * worth) / run.done.size;
}

/** The middle value, for the timing check: one wild tap doesn't move it. */
export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return 0;
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
