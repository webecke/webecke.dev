/**
 * Whistle Stop: train tracks crossing each other, and trains waiting at the edges. Tap one to
 * send it across, swipe it to send it faster, and don't let two meet. A train left waiting too
 * long goes by itself. One crash ends the run, and the score is how many trains got across.
 * This file is the rules: the tracks, the trains, what hits what, and the score. No React.
 *
 * It plays like the train mode of an old phone game (Rail Rush, in Traffic Rush), with its own
 * name, map and pictures.
 *
 * The map is WORLD_W wide and WORLD_H tall, in its own units; the page scales it. Every track is
 * a straight line from edge to edge and runs one way (which way comes from the seed). A train is
 * where its nose is along its track (`head`, 0 at the edge it comes in by) and how long it is.
 * Trains on the same track never hit each other: the one behind slows down. Time moves in small
 * fixed steps (STEP_MS), so the same taps at the same moments always play the same run.
 */
import { Dice } from './arcade';

export const WORLD_W = 360;
export const WORLD_H = 480;
export const STEP_MS = 1000 / 120;

/** How far a waiting train's nose pokes in from the edge. */
export const STOP_AT = 26;
/** Half a train's width as the rules see it: a little slimmer than drawn, so near misses are fair. */
export const HALF_W = 7;
/** The space kept between trains on the same track. */
export const GAP = 12;
/** A train rolling up to its stop goes this fast. */
export const ARRIVE_SPEED = 130;
/** A swipe makes a train this much faster. */
export const BOOST = 2.3;
/** How hard trains speed up, in units a second each second. */
const PULL = 420;
/** The last part of a wait, in seconds, when the train whistles that it's about to go. */
export const URGENT = 2.5;

export interface Point {
  x: number;
  y: number;
}

/** A track's two ends, on the edges of the map, and how many trains must be across before it opens. */
interface Line {
  a: Point;
  b: Point;
  opensAt: number;
}

const LINES: readonly Line[] = [
  { a: { x: 0, y: 150 }, b: { x: WORLD_W, y: 150 }, opensAt: 0 },
  { a: { x: 120, y: 0 }, b: { x: 120, y: WORLD_H }, opensAt: 0 },
  { a: { x: 0, y: 330 }, b: { x: WORLD_W, y: 330 }, opensAt: 0 },
  { a: { x: 250, y: 0 }, b: { x: 250, y: WORLD_H }, opensAt: 6 },
  { a: { x: 0, y: 410 }, b: { x: WORLD_W, y: 70 }, opensAt: 18 },
  { a: { x: 0, y: 240 }, b: { x: WORLD_W, y: 240 }, opensAt: 40 },
];
export const TRACKS = LINES.length;

/** A track as this run has it: where trains come in, which way they go, and how long it is. */
export interface Track {
  from: Point;
  to: Point;
  /** The way trains go: one unit long. */
  dir: Point;
  length: number;
  opensAt: number;
}

export type TrainKind = 'shunter' | 'local' | 'express' | 'freight';

/** Each kind's top speed, in units a second, and its cars (the engine is the first). */
export const KINDS: Record<TrainKind, { speed: number; cars: [number, number] }> = {
  shunter: { speed: 95, cars: [1, 2] },
  local: { speed: 115, cars: [3, 3] },
  express: { speed: 200, cars: [3, 4] },
  freight: { speed: 75, cars: [5, 7] },
};
export const CAR_LEN = 26;
export const CAR_GAP = 3;
export const lengthOf = (cars: number) => cars * CAR_LEN + (cars - 1) * CAR_GAP;

export interface Train {
  id: number;
  track: number;
  kind: TrainKind;
  cars: number;
  len: number;
  /** Its nose, along the track. */
  head: number;
  v: number;
  /** Its top speed, before a swipe. */
  top: number;
  state: 'arriving' | 'waiting' | 'going';
  boosted: boolean;
  /** How long it's waited and how long it will, in seconds. */
  waited: number;
  patience: number;
  /** A little variety in how it's drawn (0–3). */
  look: number;
}

export type StopEvent =
  | { type: 'go'; train: number; track: number; byItself: boolean }
  | { type: 'boost'; train: number; track: number }
  | { type: 'urgent'; train: number; track: number }
  | { type: 'across'; track: number; kind: TrainKind }
  | { type: 'opened'; track: number }
  | { type: 'crash'; at: Point };

export interface StopState {
  seed: number;
  phase: 'ready' | 'play' | 'over';
  /** Time since the run started, in ms. */
  t: number;
  /** Time since the page opened, in ms, for things that just move. */
  clock: number;
  tracks: Track[];
  /** How many of the tracks are open, from the first. */
  open: number;
  trains: Train[];
  nextId: number;
  /** Seconds until the next train rolls up. */
  nextIn: number;
  /** Trains across. */
  score: number;
  crash: { at: Point; trains: [number, number] } | null;
  events: StopEvent[];
  acc: number;
}

/** How hard it is after `score` trains, from 0 to 1. */
export const heat = (score: number) => 1 - Math.exp(-score / 55);
/** Seconds between trains, how long they wait, and how much faster they all run. */
export const spawnGap = (score: number) => 2.4 - 1.25 * heat(score);
export const patienceAt = (score: number) => 8 - 2.8 * heat(score);
export const paceAt = (score: number) => 1 + 0.25 * heat(score);
/** The shortest time there can ever be between two trains, in seconds (the leaderboard's check uses it). */
export const MIN_SPAWN_GAP = (2.4 - 1.25) * 0.8;

export function newRun(seed: number): StopState {
  const s: StopState = { seed, phase: 'ready', t: 0, clock: 0, tracks: [], open: 0, trains: [], nextId: 1, nextIn: 0.2, score: 0, crash: null, events: [], acc: 0 };
  const dice = new Dice(s);
  s.tracks = LINES.map((l) => {
    const [from, to] = dice.chance(0.5) ? [l.a, l.b] : [l.b, l.a];
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    return { from, to, length, dir: { x: (to.x - from.x) / length, y: (to.y - from.y) / length }, opensAt: l.opensAt };
  });
  s.open = openAt(0);
  return s;
}

const openAt = (score: number) => LINES.filter((l) => l.opensAt <= score).length;

/** The place `d` along a track. */
export const pointAt = (t: Track, d: number): Point => ({ x: t.from.x + t.dir.x * d, y: t.from.y + t.dir.y * d });

export const tailOf = (t: Pick<Train, 'head' | 'len'>) => t.head - t.len;

/** Seconds left before a waiting train goes by itself. */
export const waitLeft = (t: Train) => t.patience - t.waited;

export function start(s: StopState) {
  if (s.phase === 'ready') s.phase = 'play';
}

const find = (s: StopState, id: number) => (s.phase === 'play' ? s.trains.find((t) => t.id === id) : undefined);

/** A tap: sends a train that's waiting, or just rolling up. True if it did. */
export function send(s: StopState, id: number, byItself = false): boolean {
  const t = find(s, id);
  if (!t || t.state === 'going' || t.head <= 0) return false;
  t.state = 'going';
  s.events.push({ type: 'go', train: id, track: t.track, byItself });
  return true;
}

/** A swipe: makes a train run faster, sending it first if it's waiting. Once a train. True if it did. */
export function boost(s: StopState, id: number): boolean {
  const t = find(s, id);
  if (!t || t.boosted || t.head <= 0) return false;
  if (t.state !== 'going') send(s, id);
  t.boosted = true;
  s.events.push({ type: 'boost', train: id, track: t.track });
  return true;
}

/** How far a point is from a train's body: the part of it on the map. */
export function distanceTo(s: StopState, t: Train, p: Point): number {
  const track = s.tracks[t.track]!;
  const along = (p.x - track.from.x) * track.dir.x + (p.y - track.from.y) * track.dir.y;
  // A waiting train is mostly off the map, so the track just ahead of its nose counts as it too.
  const front = t.state === 'going' ? t.head : t.head + 24;
  const on = pointAt(track, Math.max(Math.max(0, tailOf(t)), Math.min(front, along)));
  return Math.hypot(p.x - on.x, p.y - on.y);
}

/** The train a finger at `p` means: the nearest within `reach`, of those `wanted` says yes to. */
export function trainNear(s: StopState, p: Point, reach: number, wanted: (t: Train) => boolean = () => true): Train | null {
  let best: Train | null = null;
  let bestAt = reach;
  for (const t of s.trains) {
    if (t.head <= 0 || !wanted(t)) continue;
    const d = distanceTo(s, t, p);
    if (d <= bestAt) [best, bestAt] = [t, d];
  }
  return best;
}

/** Moves the game on by `ms` milliseconds, in fixed steps. */
export function step(s: StopState, ms: number) {
  s.acc += Math.max(0, Math.min(100, ms));
  while (s.acc >= STEP_MS) {
    s.acc -= STEP_MS;
    tick(s, STEP_MS / 1000);
  }
}

function tick(s: StopState, dt: number) {
  s.clock += dt * 1000;
  if (s.phase !== 'play') return;
  s.t += dt * 1000;

  s.nextIn -= dt;
  if (s.nextIn <= 0) addTrain(s);

  for (const t of s.trains) move(s, t, dt);

  const hit = findCrash(s);
  if (hit) {
    s.phase = 'over';
    s.crash = hit;
    s.events.push({ type: 'crash', at: hit.at });
    return;
  }

  s.trains = s.trains.filter((t) => {
    if (tailOf(t) < s.tracks[t.track]!.length) return true;
    s.score += 1;
    s.events.push({ type: 'across', track: t.track, kind: t.kind });
    return false;
  });
  const open = openAt(s.score);
  while (s.open < open) s.events.push({ type: 'opened', track: s.open++ });
}

/** The train just in front of `t` on its own track. Trains on a track stay in the order they came. */
function ahead(s: StopState, t: Train): Train | null {
  let found: Train | null = null;
  for (const o of s.trains) if (o.track === t.track && o.id < t.id && (!found || o.id > found.id)) found = o;
  return found;
}

function move(s: StopState, t: Train, dt: number) {
  const front = ahead(s, t);
  if (t.state === 'waiting') {
    const before = waitLeft(t);
    t.waited += dt;
    if (before > URGENT && waitLeft(t) <= URGENT) s.events.push({ type: 'urgent', train: t.id, track: t.track });
    if (waitLeft(t) <= 0) send(s, t.id, true);
    return;
  }
  const want = t.state === 'arriving' ? ARRIVE_SPEED : t.top * (t.boosted ? BOOST : 1);
  // A swipe has to feel quick, so it pulls harder.
  t.v = t.v < want ? Math.min(want, t.v + PULL * (t.boosted ? 2.5 : 1) * dt) : want;
  let next = t.head + t.v * dt;
  if (front) {
    const most = tailOf(front) - GAP;
    if (next > most) {
      next = Math.max(t.head, most);
      t.v = Math.min(t.v, front.v);
    }
  }
  if (t.state === 'arriving' && next >= STOP_AT) {
    next = STOP_AT;
    t.v = 0;
    t.state = 'waiting';
  }
  t.head = next;
}

/** The next train, from the seed: which track, what kind, how long. */
function addTrain(s: StopState) {
  const waiting = (track: number) => s.trains.filter((t) => t.track === track && t.state !== 'going').length;
  const tracks = Array.from({ length: s.open }, (_, i) => i);
  // An empty platform first; at most one more queues behind a waiting train.
  const free = tracks.filter((i) => waiting(i) === 0);
  const choice = free.length ? free : tracks.filter((i) => waiting(i) === 1);
  if (!choice.length) return;

  const dice = new Dice(s);
  const track = dice.pick(choice);
  const kind = kindFor(s.score, dice.next());
  const [least, most] = KINDS[kind].cars;
  const cars = least + dice.int(most - least + 1);
  const look = dice.int(4);
  const spread = 0.8 + dice.next() * 0.4;
  let head = -4;
  for (const o of s.trains) if (o.track === track) head = Math.min(head, tailOf(o) - GAP);
  s.trains.push({ id: s.nextId++, track, kind, cars, len: lengthOf(cars), head, v: ARRIVE_SPEED, top: KINDS[kind].speed * paceAt(s.score), state: 'arriving', boosted: false, waited: 0, patience: patienceAt(s.score), look });
  s.nextIn = spawnGap(s.score) * spread;
}

/** Short, easy trains first; then expresses, then long freights. */
function kindFor(score: number, r: number): TrainKind {
  const table: [TrainKind, number][] =
    score < 4
      ? [['local', 0.6], ['shunter', 0.4]]
      : score < 12
        ? [['local', 0.4], ['shunter', 0.25], ['express', 0.35]]
        : [['local', 0.3], ['shunter', 0.18], ['express', 0.27], ['freight', 0.25]];
  let sum = 0;
  for (const [kind, p] of table) {
    sum += p;
    if (r < sum) return kind;
  }
  return 'local';
}

/** Where two tracks cross: how far along each, or null if they don't on the map. */
export function crossing(a: Track, b: Track): { a: number; b: number; at: Point } | null {
  const det = a.dir.x * b.dir.y - a.dir.y * b.dir.x;
  if (Math.abs(det) < 1e-6) return null;
  const dx = b.from.x - a.from.x;
  const dy = b.from.y - a.from.y;
  const da = (dx * b.dir.y - dy * b.dir.x) / det;
  const db = (dx * a.dir.y - dy * a.dir.x) / det;
  if (da < 0 || da > a.length || db < 0 || db > b.length) return null;
  return { a: da, b: db, at: pointAt(a, da) };
}

/** Only this much of each train either side of a crossing can touch the other. */
const NEAR = 45;

function findCrash(s: StopState): StopState['crash'] {
  for (let i = 0; i < s.trains.length; i++) {
    for (let j = i + 1; j < s.trains.length; j++) {
      const [a, b] = [s.trains[i]!, s.trains[j]!];
      if (a.track === b.track) continue;
      const x = crossing(s.tracks[a.track]!, s.tracks[b.track]!);
      if (x && touching(s, a, b, x)) return { at: x.at, trains: [a.id, b.id] };
    }
  }
  return null;
}

/** Whether two trains' bodies overlap at the crossing `x`: two thin boxes at an angle. */
function touching(s: StopState, a: Train, b: Train, x: { a: number; b: number }): boolean {
  const [a0, a1] = [Math.max(tailOf(a), x.a - NEAR), Math.min(a.head, x.a + NEAR)];
  const [b0, b1] = [Math.max(tailOf(b), x.b - NEAR), Math.min(b.head, x.b + NEAR)];
  if (a0 >= a1 || b0 >= b1) return false;
  const [ta, tb] = [s.tracks[a.track]!, s.tracks[b.track]!];
  const [ca, cb] = [pointAt(ta, (a0 + a1) / 2), pointAt(tb, (b0 + b1) / 2)];
  const [ha, hb] = [(a1 - a0) / 2, (b1 - b0) / 2];
  const d = { x: cb.x - ca.x, y: cb.y - ca.y };
  // They're apart if any side's direction has a gap between them.
  for (const n of [ta.dir, { x: -ta.dir.y, y: ta.dir.x }, tb.dir, { x: -tb.dir.y, y: tb.dir.x }]) {
    const reach = (dir: Point, half: number) => half * Math.abs(dir.x * n.x + dir.y * n.y) + HALF_W * Math.abs(-dir.y * n.x + dir.x * n.y);
    if (Math.abs(d.x * n.x + d.y * n.y) >= reach(ta.dir, ha) + reach(tb.dir, hb)) return false;
  }
  return true;
}

/** Whether nothing would crash in the next `seconds` if nobody touched anything. For the tests' bot. */
export function clearFor(s: StopState, seconds: number, first?: (copy: StopState) => void): boolean {
  const copy = structuredClone(s);
  copy.nextIn = Infinity;
  first?.(copy);
  // Coarser steps than a real run: it only has to look ahead.
  for (let t = 0; t < seconds; t += 1 / 30) {
    tick(copy, 1 / 30);
    if (copy.phase === 'over') return false;
  }
  return true;
}
