/**
 * Pulse's charts: the notes you play, cut from a song's own notes (songs.ts), one chart
 * for each of four levels. The melody makes most notes, and goes round the ring as it
 * rises and falls; the drums fill the gaps, long melody notes become holds, and the busy
 * parts add pairs (two pads at once). The same song and level always make the same chart.
 * No React.
 */
import { STEPS_PER_BAR, compose, type Score, type Song } from './songs';

export const LANES = 8;

export const DIFFICULTIES = ['easy', 'normal', 'hard', 'master'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_INFO: Record<Difficulty, { name: string; blurb: string; color: string }> = {
  easy: { name: 'Easy', blurb: 'On the beat, one pad at a time.', color: '#3fbf7f' },
  normal: { name: 'Normal', blurb: 'More of the tune, some holds and pairs.', color: '#3e9cff' },
  hard: { name: 'Hard', blurb: 'Off-beats, bigger jumps, pairs in the chorus.', color: '#ff8a3d' },
  master: { name: 'Master', blurb: 'Every note and drum, both hands at once.', color: '#d34cff' },
};

export interface ChartNote {
  id: number;
  /** When it reaches the ring, in seconds from the song's start. */
  time: number;
  /** Which pad, 0 at the top, going clockwise. */
  lane: number;
  kind: 'tap' | 'hold';
  /** When a hold lets go (a tap's is its time). */
  end: number;
  /** One of two notes at the same moment. */
  pair: boolean;
}

export interface Chart {
  song: Song;
  difficulty: Difficulty;
  notes: ChartNote[];
  /** How hard it is, 1 to 15, from how many notes come each second. */
  level: number;
  /** When the last note ends. */
  length: number;
}

interface Rules {
  /** Notes only on steps that divide by this (4: on the beat; 2: eighths; 1: anywhere). */
  grid: number;
  /** The least time between two notes, in seconds. */
  minGap: number;
  /** A melody note at least this long, in seconds, becomes a hold. */
  holdFor: number;
  /** The most pads one note moves from the one before. */
  maxJump: number;
  /** Which drum beats can be notes, where the melody leaves room. */
  drums: 'downbeats' | 'kicks-snares';
  /** How far (in steps) a drum note keeps from the melody. */
  drumRoom: number;
  /** In the busy parts: pairs every this many steps (0 for none). */
  pairEvery: number;
  /** Other notes can come while a hold is held (in other pads). */
  notesInHolds: boolean;
}

const RULES: Record<Difficulty, Rules> = {
  easy: { grid: 4, minGap: 0.7, holdFor: 0.9, maxJump: 1, drums: 'downbeats', drumRoom: 8, pairEvery: 0, notesInHolds: false },
  normal: { grid: 2, minGap: 0.3, holdFor: 0.7, maxJump: 2, drums: 'kicks-snares', drumRoom: 4, pairEvery: 16, notesInHolds: false },
  hard: { grid: 1, minGap: 0.12, holdFor: 0.55, maxJump: 3, drums: 'kicks-snares', drumRoom: 3, pairEvery: 8, notesInHolds: true },
  master: { grid: 1, minGap: 0.09, holdFor: 0.5, maxJump: 4, drums: 'kicks-snares', drumRoom: 2, pairEvery: 4, notesInHolds: true },
};

const EPS = 1e-6;
const mod = (n: number, m: number) => ((n % m) + m) % m;

interface Candidate {
  step: number;
  /** A melody note's scale step; null for a drum. */
  degree: number | null;
  length: number;
}

/** The chart for a song at a level. */
export function makeChart(song: Song, difficulty: Difficulty, score: Score = compose(song)): Chart {
  const r = RULES[difficulty];
  const sec = score.stepSec;

  // Candidates: the melody, then drums where the melody leaves room.
  const melodySteps = score.melody.map((m) => m.step);
  const roomAt = (step: number) => !melodySteps.some((m) => Math.abs(m - step) < r.drumRoom);
  const cands: Candidate[] = score.melody.map((m) => ({ step: m.step, degree: m.degree, length: m.length }));
  const drumSteps = new Set<number>();
  if (r.drums === 'downbeats') {
    for (const k of score.kicks) if (k.step % 8 === 0) drumSteps.add(k.step);
  } else {
    for (const k of [...score.kicks, ...score.snares]) drumSteps.add(k.step);
  }
  for (const step of drumSteps) if (roomAt(step)) cands.push({ step, degree: null, length: 1 });
  cands.sort((a, b) => a.step - b.step || (a.degree === null ? 1 : 0) - (b.degree === null ? 1 : 0));

  const peakAt = (step: number) => score.sections.some((s) => s.peak && step >= s.step && step < s.step + s.steps);
  const sectionAt = (step: number) => score.sections.findIndex((s) => step >= s.step && step < s.step + s.steps);

  const notes: Omit<ChartNote, 'id'>[] = [];
  let lastTime = -Infinity;
  let lastStep = -Infinity;
  let lastDegree: number | null = null;
  let lane = 0;
  let dir = 1;
  let section = -1;
  let flip = 1;
  // The hold being held, if any: its pad and when it lets go.
  let hold: { lane: number; end: number } | null = null;

  const onGrid = cands.filter((c) => c.step % r.grid === 0);
  // How strong a step is: the bar's start, then beats, then eighths.
  const strength = (step: number) => (step % 16 === 0 ? 3 : step % 4 === 0 ? 2 : step % 2 === 0 ? 1 : 0);
  for (let i = 0; i < onGrid.length; i++) {
    const c = onGrid[i]!;
    const time = c.step * sec;
    if (time - lastTime < r.minGap - EPS) continue;
    // Too close to a stronger beat just after: leave room for that one instead.
    const after = onGrid.slice(i + 1, i + 4).find((n) => n.step > c.step);
    if (after && (after.step - c.step) * sec < r.minGap - EPS && strength(after.step) > strength(c.step)) continue;
    if (c.step === lastStep) continue;
    if (hold && time > hold.end + EPS) hold = null;
    if (hold && !r.notesInHolds) continue;

    // Each section turns the other way round the ring.
    const si = sectionAt(c.step);
    if (si !== section) {
      section = si;
      dir = si % 2 === 0 ? 1 : -1;
    }

    // Where it goes: with the melody's rise and fall, or on round the ring for a drum.
    const gap = c.step - lastStep;
    let move: number;
    if (!Number.isFinite(lastStep)) move = 0;
    else if (c.degree !== null && lastDegree !== null) {
      const d = c.degree - lastDegree;
      if (d === 0) {
        // The same note again: the same pad if there's time, or the next one along.
        if (gap >= 4) move = 0;
        else {
          flip = -flip;
          move = flip;
        }
      } else move = Math.sign(d) * Math.min(Math.abs(d), r.maxJump);
    } else move = dir * Math.min(2, r.maxJump);
    // Quick notes stay close.
    if (gap <= 1 && Math.abs(move) !== 1) move = move < 0 ? -1 : 1;
    let next = mod(lane + move, LANES);
    if (hold && next === hold.lane) next = mod(next + (move < 0 ? -1 : 1), LANES);
    lane = next;

    // A long melody note is a hold.
    const isHold: boolean = c.degree !== null && (c.length - 1) * sec >= r.holdFor - EPS && !hold;
    const end: number = isHold ? time + (c.length - 1) * sec : time;
    const pair = r.pairEvery > 0 && !isHold && !hold && peakAt(c.step) && c.step % r.pairEvery === 0;
    notes.push({ time, lane, kind: isHold ? 'hold' : 'tap', end, pair });
    if (pair) {
      let other = difficulty === 'master' ? mod(LANES - lane, LANES) : mod(lane + 4, LANES);
      if (Math.abs(mod(other - lane + 4, LANES) - 4) < 2) other = mod(lane + 4, LANES);
      notes.push({ time, lane: other, kind: 'tap', end: time, pair: true });
    }
    if (isHold) hold = { lane, end };
    lastTime = time;
    lastStep = c.step;
    if (c.degree !== null) lastDegree = c.degree;
  }

  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  const withIds = notes.map((n, id) => ({ id, ...n }));
  const length = withIds.reduce((m, n) => Math.max(m, n.end), 0);
  return { song, difficulty, notes: withIds, level: levelOf(withIds), length };
}

/** How hard a chart is, 1 to 15: mostly its notes a second, with a little for holds and pairs. */
export function levelOf(notes: ChartNote[]): number {
  if (notes.length < 2) return 1;
  const span = notes[notes.length - 1]!.time - notes[0]!.time || 1;
  const nps = notes.length / span;
  const pairs = notes.filter((n) => n.pair).length / notes.length;
  return Math.max(1, Math.min(15, Math.round(nps * 2.4 + pairs * 3 - 0.5)));
}

/** Every chart of a song, made once. */
export function chartsFor(song: Song): Record<Difficulty, Chart> {
  const score = compose(song);
  return Object.fromEntries(DIFFICULTIES.map((d) => [d, makeChart(song, d, score)])) as Record<Difficulty, Chart>;
}

/** Bars in a chart's song (for the song list). */
export function barsOf(score: Score): number {
  return score.steps / STEPS_PER_BAR;
}
