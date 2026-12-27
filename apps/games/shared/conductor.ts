/**
 * Conductor: train tracks crossing each other, and trains waiting at the edges. Tap one to
 * send it across, swipe it to send it faster, and don't let two meet. A train left waiting too
 * long goes by itself. One crash ends the run, and the score is how many trains got across.
 * This file is the rules: the trains, what hits what, and the score. The tracks are the maps'
 * (shared/conductor-maps.ts). No React.
 *
 * It plays like the train mode of an old phone game (Rail Rush, in Traffic Rush), with its own
 * name, maps and pictures.
 *
 * A map is WORLD_W wide and WORLD_H tall, in its own units; the page scales it. Every track runs
 * from edge to edge, one way (which way comes from the seed). A train is where its nose is along
 * its track (`head`, 0 at the edge it comes in by) and how long it is; each of its cars is a box
 * that turns with the track, and two trains crash when their boxes touch. A bridge keeps what's
 * on it apart from what's under it. Trains on the same track never hit each other: the one
 * behind slows down. Time moves in small fixed steps (STEP_MS), so the same taps at the same
 * moments always play the same run.
 */
import { Dice, type ConductorMap } from './arcade';
import { DECK, MAPS, WORLD_H, WORLD_W, decksOf, dirAt, pathOf, pointAt, type Path, type Point } from './conductor-maps';

export { WORLD_H, WORLD_W, dirAt, pointAt, type Path, type Point } from './conductor-maps';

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
  map: ConductorMap;
  /** Which tracks run from their last point to their first. */
  flips: boolean[];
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

export function newRun(map: ConductorMap, seed: number): StopState {
  const s: StopState = { seed, phase: 'ready', t: 0, clock: 0, map, flips: [], open: 0, trains: [], nextId: 1, nextIn: 0.2, score: 0, crash: null, events: [], acc: 0 };
  const dice = new Dice(s);
  s.flips = MAPS[map].lines.map(() => dice.chance(0.5));
  s.open = openAt(map, 0);
  return s;
}

const openAt = (map: ConductorMap, score: number) => MAPS[map].lines.filter((l) => l.opensAt <= score).length;

/** A track of this run, from where its trains come in. */
export const trackOf = (s: Pick<StopState, 'map' | 'flips'>, track: number): Path => pathOf(s.map, track, s.flips[track]!);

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
  const track = trackOf(s, t.track);
  // A waiting train is mostly off the map, so the track just ahead of its nose counts as it too.
  const front = Math.min(track.length, t.state === 'going' ? t.head : t.head + 24);
  let best = Infinity;
  for (let d = Math.max(0, tailOf(t)); ; d = Math.min(front, d + 5)) {
    const on = pointAt(track, d);
    best = Math.min(best, Math.hypot(p.x - on.x, p.y - on.y));
    if (d >= front) return best;
  }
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
    if (tailOf(t) < trackOf(s, t.track).length) return true;
    s.score += 1;
    s.events.push({ type: 'across', track: t.track, kind: t.kind });
    return false;
  });
  const open = openAt(s.map, s.score);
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

/** A train's car: the middle of its box, which way it points, and how far along the track it is. */
export interface Car {
  x: number;
  y: number;
  dir: Point;
  d: number;
}

/** Each car of a train, the engine first. */
export function carsOf(s: Pick<StopState, 'map' | 'flips'>, t: Pick<Train, 'track' | 'head' | 'cars'>): Car[] {
  const track = trackOf(s, t.track);
  return Array.from({ length: t.cars }, (_, i) => {
    const d = t.head - CAR_LEN / 2 - i * (CAR_LEN + CAR_GAP);
    return { ...pointAt(track, d), dir: dirAt(track, d), d };
  });
}

const onMap = (c: Car) => c.x > 0 && c.x < WORLD_W && c.y > 0 && c.y < WORLD_H;

function findCrash(s: StopState): StopState['crash'] {
  const decks = decksOf(s.map, s.flips);
  const cars = s.trains.map((t) => (t.head > 0 ? carsOf(s, t).filter(onMap) : []));
  for (let i = 0; i < s.trains.length; i++) {
    for (let j = i + 1; j < s.trains.length; j++) {
      const [a, b] = [s.trains[i]!, s.trains[j]!];
      if (a.track === b.track) continue;
      const over = decks.filter((d) => (d.over === a.track && d.under === b.track) || (d.over === b.track && d.under === a.track));
      for (const p of cars[i]!) {
        for (const q of cars[j]!) {
          if (Math.abs(p.x - q.x) > 32 || Math.abs(p.y - q.y) > 32) continue;
          // One's on a bridge over the other.
          if (over.some((d) => Math.abs((d.over === a.track ? p : q).d - d.d) < DECK)) continue;
          if (touching(p, q)) return { at: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, trains: [a.id, b.id] };
        }
      }
    }
  }
  return null;
}

/** Whether two cars' boxes overlap: they're apart if any side's direction has a gap between them. */
function touching(a: Car, b: Car): boolean {
  const reach = (c: Car, nx: number, ny: number) => (CAR_LEN / 2) * Math.abs(c.dir.x * nx + c.dir.y * ny) + HALF_W * Math.abs(-c.dir.y * nx + c.dir.x * ny);
  const apart = (nx: number, ny: number) => Math.abs((b.x - a.x) * nx + (b.y - a.y) * ny) >= reach(a, nx, ny) + reach(b, nx, ny);
  return !(apart(a.dir.x, a.dir.y) || apart(-a.dir.y, a.dir.x) || apart(b.dir.x, b.dir.y) || apart(-b.dir.y, b.dir.x));
}

/**
 * How many seconds until something crashes if nobody touches anything more, looking at most
 * `seconds` ahead, after `first`. For the tests' bot.
 */
export function clearTime(s: StopState, seconds: number, first?: (copy: StopState) => void): number {
  const copy = structuredClone(s);
  copy.nextIn = Infinity;
  first?.(copy);
  // Coarser steps than a real run: it only has to look ahead.
  for (let t = 0; t < seconds && copy.trains.length; t += 1 / 20) {
    tick(copy, 1 / 20);
    if (copy.phase === 'over') return t;
  }
  return seconds;
}
