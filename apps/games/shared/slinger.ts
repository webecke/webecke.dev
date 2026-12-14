/**
 * Spell Slinger's rules (no React): you're a mage at the bottom of the field, and
 * creatures march down at you, each carrying a stack of runes. Cast a rune by drawing
 * its shape, and every creature whose front rune matches loses it.
 * Strip all of a creature's runes and it's gone. One that reaches you costs a heart.
 * A cast that hits nothing misfires and leaves you dazed for a moment, so spamming
 * doesn't work. Clear a wave to pick a boon.
 *
 * Score: 10 for every rune stripped, times the number of creatures that one cast hit,
 * plus 20 × the wave for each creature beaten. `reached` on the leader birds is the wave.
 *
 * The field is FIELD_W × FIELD_H units; the page scales it to fit. Like Parry's, these
 * functions change the state they're given; `events` holds what happened in the last call.
 */
import { Dice, type Boon } from './arcade';

export const FIELD_W = 600;
export const FIELD_H = 900;
export const MAGE = { x: 300, y: 820 };
/** How close a creature gets before it hits you. */
export const REACH = 64;
export const DAZE_MS = 650;
export const MAX_HEARTS = 6;
export const BREATHER_MS = 1200;
export const GLORY_POINTS = 500;

/** Fire is a line, frost a circle, storm a V. */
export type Rune = 'line' | 'circle' | 'vee';
export const RUNES: readonly Rune[] = ['line', 'circle', 'vee'];
export const RUNE_NAMES: Record<Rune, string> = { line: 'Fire', circle: 'Frost', vee: 'Storm' };

export interface Creature {
  id: number;
  x: number;
  y: number;
  runes: Rune[];
  /** Units a second, before Heavy air. */
  speed: number;
}

export type BoonId = 'mend' | 'vigor' | 'slow' | 'nova' | 'push' | 'ward' | 'calm' | 'scholar' | 'glory';

export const BOONS: Record<BoonId, Omit<Boon<BoonId>, 'id'>> = {
  mend: { name: 'Second wind', text: 'Get a heart back.' },
  vigor: { name: 'Tough', text: 'One more heart, and it’s full.' },
  slow: { name: 'Heavy air', text: 'Creatures march a little slower.' },
  nova: { name: 'Nova', text: 'A spell that strips the front rune off everything. Use it any time.' },
  push: { name: 'Force', text: 'Every rune you strip knocks its creature back.' },
  ward: { name: 'Ward', text: 'Blocks the next creature that reaches you.' },
  calm: { name: 'Calm mind', text: 'A spell that misses doesn’t daze you.' },
  scholar: { name: 'Scholar', text: 'A quarter more points for everything.' },
  glory: { name: 'Glory', text: `${GLORY_POINTS} points, right now.` },
};

export type SlingerEvent =
  | { type: 'strip'; id: number; x: number; y: number; rune: Rune; killed: boolean; points: number }
  | { type: 'cast'; rune: Rune | 'nova'; hits: number }
  | { type: 'misfire'; rune: Rune }
  | { type: 'hurt'; x: number }
  | { type: 'blocked'; x: number }
  | { type: 'cleared'; wave: number };

export interface SlingerState {
  seed: number;
  /** Milliseconds of play so far. */
  t: number;
  wave: number;
  /** Creatures still to come this wave, and when the next one does. */
  toSpawn: number;
  nextSpawnAt: number;
  creatures: Creature[];
  nextId: number;
  hearts: number;
  maxHearts: number;
  score: number;
  kills: number;
  dazedUntil: number;
  slow: number;
  novas: number;
  push: number;
  ward: number;
  calm: boolean;
  scholar: number;
  phase: 'play' | 'boon' | 'dead';
  offer: BoonId[];
  events: SlingerEvent[];
}

export function newRun(seed: number): SlingerState {
  const s: SlingerState = {
    seed,
    t: 0,
    wave: 0,
    toSpawn: 0,
    nextSpawnAt: 0,
    creatures: [],
    nextId: 1,
    hearts: 3,
    maxHearts: 3,
    score: 0,
    kills: 0,
    dazedUntil: 0,
    slow: 0,
    novas: 0,
    push: 0,
    ward: 0,
    calm: false,
    scholar: 0,
    phase: 'play',
    offer: [],
    events: [],
  };
  startWave(s);
  return s;
}

export const waveSize = (wave: number) => 4 + 2 * wave;
export const spawnGapMs = (wave: number) => Math.max(420, 1600 - 150 * wave);
/** The most runes a creature carries in a wave. */
export const maxRunes = (wave: number) => Math.min(5, 1 + Math.floor((wave + 1) / 2));
/** Units a second a creature marches in a wave, before its own ±15%. */
export const marchSpeed = (wave: number) => 50 + 8 * wave;

function startWave(s: SlingerState) {
  s.wave += 1;
  s.toSpawn = waveSize(s.wave);
  s.nextSpawnAt = s.t + (s.wave === 1 ? 600 : BREATHER_MS);
}

/** Points after Scholar. */
const worth = (s: SlingerState, points: number) => Math.round(points * (1 + 0.25 * s.scholar));

/** Moves time on by `ms`: creatures appear and march. */
export function step(s: SlingerState, ms: number) {
  s.events = [];
  if (s.phase !== 'play') return;
  s.t += ms;
  const dice = new Dice(s);

  while (s.toSpawn > 0 && s.t >= s.nextSpawnAt) {
    s.toSpawn -= 1;
    // Later waves carry longer stacks more often.
    const count = 1 + Math.floor(dice.next() ** Math.max(0.9, 1.6 - 0.1 * s.wave) * maxRunes(s.wave));
    s.creatures.push({
      id: s.nextId++,
      x: 70 + dice.next() * (FIELD_W - 140),
      y: -30,
      runes: Array.from({ length: Math.min(count, maxRunes(s.wave)) }, () => dice.pick(RUNES)),
      speed: marchSpeed(s.wave) * (0.85 + dice.next() * 0.3),
    });
    s.nextSpawnAt += spawnGapMs(s.wave) * (0.7 + dice.next() * 0.6);
  }

  const slowBy = 1 + 0.12 * s.slow;
  for (const c of [...s.creatures]) {
    const dx = MAGE.x - c.x;
    const dy = MAGE.y - c.y;
    const d = Math.hypot(dx, dy);
    if (d <= REACH) {
      s.creatures = s.creatures.filter((x) => x !== c);
      if (s.ward > 0) {
        s.ward -= 1;
        s.events.push({ type: 'blocked', x: c.x });
        continue;
      }
      s.hearts -= 1;
      s.events.push({ type: 'hurt', x: c.x });
      if (s.hearts <= 0) {
        s.hearts = 0;
        s.phase = 'dead';
        return;
      }
      continue;
    }
    const move = Math.min(d - REACH + 0.01, (c.speed / slowBy) * (ms / 1000));
    c.x += (dx / d) * move;
    c.y += (dy / d) * move;
  }
  checkCleared(s);
}

function checkCleared(s: SlingerState) {
  if (s.phase === 'play' && s.toSpawn === 0 && s.creatures.length === 0) {
    s.events.push({ type: 'cleared', wave: s.wave });
    s.phase = 'boon';
    s.offer = new Dice(s).sample(availableBoons(s), 3);
  }
}

/** Whether you can cast right now (not dazed from a misfire). */
export function canCast(s: SlingerState): boolean {
  return s.phase === 'play' && s.t >= s.dazedUntil;
}

/** Cast a rune: every creature with it at the front loses it. */
export function cast(s: SlingerState, rune: Rune) {
  s.events = [];
  if (!canCast(s)) return;
  const hit = s.creatures.filter((c) => c.runes[0] === rune);
  if (!hit.length) {
    if (!s.calm) s.dazedUntil = s.t + DAZE_MS;
    s.events.push({ type: 'misfire', rune });
    return;
  }
  s.events.push({ type: 'cast', rune, hits: hit.length });
  strip(s, hit, hit.length);
}

/** Nova: the front rune off everything, if you have one. */
export function nova(s: SlingerState) {
  s.events = [];
  if (s.phase !== 'play' || s.novas <= 0 || !s.creatures.length) return;
  s.novas -= 1;
  s.events.push({ type: 'cast', rune: 'nova', hits: s.creatures.length });
  strip(s, [...s.creatures], 1);
}

function strip(s: SlingerState, hit: Creature[], times: number) {
  for (const c of hit) {
    const rune = c.runes.shift()!;
    const killed = c.runes.length === 0;
    const points = worth(s, 10 * times + (killed ? 20 * s.wave : 0));
    s.score += points;
    s.events.push({ type: 'strip', id: c.id, x: c.x, y: c.y, rune, killed, points });
    if (killed) {
      s.kills += 1;
      s.creatures = s.creatures.filter((x) => x !== c);
    } else if (s.push > 0) {
      // Knocked back, away from you.
      const dx = c.x - MAGE.x;
      const dy = c.y - MAGE.y;
      const d = Math.hypot(dx, dy) || 1;
      c.x = Math.min(FIELD_W - 30, Math.max(30, c.x + (dx / d) * 30 * s.push));
      c.y = Math.max(-30, c.y + (dy / d) * 30 * s.push);
    }
  }
  checkCleared(s);
}

function availableBoons(s: SlingerState): BoonId[] {
  return (Object.keys(BOONS) as BoonId[]).filter((b) => {
    if (b === 'mend') return s.hearts < s.maxHearts;
    if (b === 'vigor') return s.maxHearts < MAX_HEARTS;
    if (b === 'slow') return s.slow < 4;
    if (b === 'push') return s.push < 3;
    if (b === 'ward') return s.ward < 3;
    if (b === 'calm') return !s.calm;
    if (b === 'scholar') return s.scholar < 4;
    return true;
  });
}

/** Take a boon and start the next wave. */
export function choose(s: SlingerState, boon: BoonId) {
  s.events = [];
  if (s.phase !== 'boon' || !s.offer.includes(boon)) return;
  if (boon === 'mend') s.hearts = Math.min(s.maxHearts, s.hearts + 1);
  if (boon === 'vigor') {
    s.maxHearts += 1;
    s.hearts = s.maxHearts;
  }
  if (boon === 'slow') s.slow += 1;
  if (boon === 'nova') s.novas += 1;
  if (boon === 'push') s.push += 1;
  if (boon === 'ward') s.ward += 1;
  if (boon === 'calm') s.calm = true;
  if (boon === 'scholar') s.scholar += 1;
  if (boon === 'glory') s.score += GLORY_POINTS;
  s.offer = [];
  s.phase = 'play';
  s.dazedUntil = 0;
  startWave(s);
}

// ---------------------------------------------------------------------------------------
// Reading a drawn rune: a line, a circle, or a V (at any angle: ^, <, > work too).

export interface Point {
  x: number;
  y: number;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

function pathLength(points: Point[], from = 0, to = points.length - 1): number {
  let n = 0;
  for (let i = from + 1; i <= to; i++) n += dist(points[i - 1]!, points[i]!);
  return n;
}

/** How far p is from the line through a and b. */
function offLine(p: Point, a: Point, b: Point): number {
  const len = dist(a, b);
  if (len === 0) return dist(p, a);
  return Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / len;
}

/** The stroke as `n` points evenly spaced along it, which smooths out a finger's jitter. */
function resample(points: Point[], n: number): Point[] {
  const step = pathLength(points) / (n - 1);
  if (step === 0) return points;
  const out: Point[] = [points[0]!];
  let carried = 0;
  let prev = points[0]!;
  for (let i = 1; i < points.length; i++) {
    let next = points[i]!;
    let d = dist(prev, next);
    while (carried + d >= step && out.length < n) {
      const t = (step - carried) / d;
      const p = { x: prev.x + (next.x - prev.x) * t, y: prev.y + (next.y - prev.y) * t };
      out.push(p);
      prev = p;
      d = dist(prev, next);
      carried = 0;
    }
    carried += d;
    prev = next;
    next = points[i]!;
  }
  while (out.length < n) out.push(points[points.length - 1]!);
  return out;
}

function roundish(points: Point[]): boolean {
  const cx = points.reduce((n, p) => n + p.x, 0) / points.length;
  const cy = points.reduce((n, p) => n + p.y, 0) / points.length;
  const radii = points.map((p) => Math.hypot(p.x - cx, p.y - cy));
  const mean = radii.reduce((a, b) => a + b, 0) / radii.length;
  const spread = Math.sqrt(radii.reduce((n, r) => n + (r - mean) ** 2, 0) / radii.length) / (mean || 1);
  let turning = 0;
  let total = 0;
  for (let i = 2; i < points.length; i++) {
    const a = Math.atan2(points[i - 1]!.y - points[i - 2]!.y, points[i - 1]!.x - points[i - 2]!.x);
    const b = Math.atan2(points[i]!.y - points[i - 1]!.y, points[i]!.x - points[i - 1]!.x);
    let turn = b - a;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    turning += turn;
    total += Math.abs(turn);
  }
  return spread < 0.3 && Math.abs(turning) > 0.65 * total;
}

/** Which rune a stroke looks like, or null for a tap or a scribble. `minSize` is in the stroke's own units. */
export function readRune(drawn: Point[], minSize = 30): Rune | null {
  if (drawn.length < 4) return null;
  const points = resample(drawn, 32);
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const big = Math.max(w, h);
  if (big < minSize) return null;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const length = pathLength(points);
  const chord = dist(first, last);

  if (chord / length > 0.9) return 'line';

  // Ends near where it started, having gone a long way round, turning one way all along,
  // and keeping about the same distance from its middle.
  if (chord < 0.5 * big && length > 2.2 * big && Math.min(w, h) > 0.45 * big && roundish(points)) return 'circle';

  // One sharp corner, with fairly straight strokes either side.
  let corner = 0;
  let far = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = offLine(points[i]!, first, last);
    if (d > far) {
      far = d;
      corner = i;
    }
  }
  if (corner > 0) {
    const tip = points[corner]!;
    const a = dist(first, tip);
    const b = dist(tip, last);
    const straightA = a / (pathLength(points, 0, corner) || 1);
    const straightB = b / (pathLength(points, corner) || 1);
    // The angle at the tip, from the law of cosines.
    const angle = Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - chord * chord) / (2 * a * b || 1))));
    const balanced = Math.min(a, b) > 0.3 * Math.max(a, b);
    if (straightA > 0.82 && straightB > 0.82 && balanced && angle < (120 * Math.PI) / 180 && angle > (10 * Math.PI) / 180) return 'vee';
  }
  return null;
}
