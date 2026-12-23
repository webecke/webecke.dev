/**
 * Puppy Patch: a merge tower-defense of baby puppies in a backyard meadow.
 * Pure rules, no React or DOM. The page (src/games/puppatch/) runs `step` and draws.
 *
 * A winding dirt path runs from the top-right spawn gate to the Cozy Doghouse.
 * Puppies sit on circular garden spots, shoot pests on the path, and chip locked
 * baskets when nothing is in range. Two puppies of the same breed and level merge
 * into the next level, up to 6.
 */

import { Dice } from './arcade';

export const WORLD_W = 390;
export const WORLD_H = 760;
export const BASE_HP = 100;
export const MAX_LEVEL = 6;
export const SPOT_R = 16;
export const PATH_HALF = 16;

export const BREEDS = ['pip', 'mochi', 'ember', 'clover'] as const;
export type Breed = (typeof BREEDS)[number];

export const BREED_NAMES: Record<Breed, string> = {
  pip: 'Pip',
  mochi: 'Mochi',
  ember: 'Ember',
  clover: 'Clover',
};

export const ENEMY_KINDS = ['squirrel', 'chipmunk', 'raccoon', 'hedgehog', 'king'] as const;
export type EnemyKind = (typeof ENEMY_KINDS)[number];

export type Pocket = 'upper' | 'middle' | 'lower';

export interface Spot {
  id: number;
  x: number;
  y: number;
  pocket: Pocket;
}

export interface Puppy {
  id: number;
  breed: Breed;
  level: number;
  spot: number;
  cooldown: number;
}

export interface Basket {
  id: number;
  spot: number;
  hp: number;
  maxHp: number;
  breed: Breed;
  level: number;
  /** Opening this basket unlocks its breed for summoning. */
  unlock: boolean;
  mystery: boolean;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  /** Distance along the path, from the spawn gate. */
  dist: number;
  speed: number;
  slow: number;
  leak: number;
}

export type PupEvent =
  | { type: 'shot'; from: number; x: number; y: number; tx: number; ty: number; breed: Breed }
  | { type: 'hit'; x: number; y: number; splash?: boolean }
  | { type: 'kill'; x: number; y: number; kind: EnemyKind }
  | { type: 'merge'; spot: number; level: number }
  | { type: 'move'; from: number; to: number }
  | { type: 'rescue'; spot: number; breed: Breed; name: string }
  | { type: 'leak'; damage: number }
  | { type: 'wave'; wave: number }
  | { type: 'summon'; spot: number; breed: Breed }
  | { type: 'toast'; text: string }
  | { type: 'over' };

export interface Game {
  seed: number;
  t: number;
  wave: number;
  score: number;
  treats: number;
  baseHp: number;
  phase: 'ready' | 'play' | 'over';
  puppies: Puppy[];
  baskets: Basket[];
  enemies: Enemy[];
  unlocked: Breed[];
  rescued: number;
  highestLevel: number;
  summons: number;
  focusBasket: number | null;
  nextId: number;
  spawnLeft: number;
  spawnWait: number;
  waveGap: number;
  mysteryIn: number;
  queue: EnemyKind[];
  events: PupEvent[];
}

/** Waypoints of the dirt path, spawn first, doghouse last. */
export const PATH: { x: number; y: number }[] = [
  { x: 350, y: 22 },
  { x: 350, y: 122 },
  { x: 48, y: 122 },
  { x: 48, y: 352 },
  { x: 300, y: 352 },
  { x: 350, y: 352 },
  { x: 350, y: 404 },
];

const SEG: { x: number; y: number; len: number; dx: number; dy: number }[] = [];
export const PATH_LEN = (() => {
  let total = 0;
  for (let i = 0; i < PATH.length - 1; i++) {
    const a = PATH[i]!;
    const b = PATH[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    SEG.push({ x: a.x, y: a.y, len, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len });
    total += len;
  }
  return total;
})();

export function pathPoint(dist: number): { x: number; y: number } {
  let d = Math.max(0, Math.min(PATH_LEN, dist));
  for (const s of SEG) {
    if (d <= s.len) return { x: s.x + s.dx * d, y: s.y + s.dy * d };
    d -= s.len;
  }
  const last = PATH[PATH.length - 1]!;
  return { x: last.x, y: last.y };
}

function grid(pocket: Pocket, cols: number, rows: number, x0: number, y0: number, dx: number, dy: number, startId: number): Spot[] {
  const out: Spot[] = [];
  let id = startId;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) out.push({ id: id++, x: x0 + c * dx, y: y0 + r * dy, pocket });
  }
  return out;
}

/** 10 upper + 8 middle + 15 lower = 33 garden spots. */
export const SPOTS: Spot[] = [
  ...grid('upper', 5, 2, 68, 34, 50, 36, 0),
  ...grid('middle', 4, 2, 118, 188, 56, 64, 10),
  ...grid('lower', 5, 3, 46, 430, 58, 70, 18),
];

export const spotById = (id: number): Spot | undefined => SPOTS[id];

const BREED_BASE: Record<Breed, { damage: number; interval: number; range: number; splash: number; slow: number; shots: number }> = {
  pip: { damage: 7, interval: 0.55, range: 78, splash: 0, slow: 0, shots: 1 },
  mochi: { damage: 6, interval: 0.72, range: 74, splash: 28, slow: 1.4, shots: 1 },
  ember: { damage: 14, interval: 0.95, range: 86, splash: 36, slow: 0, shots: 1 },
  clover: { damage: 4, interval: 0.42, range: 80, splash: 0, slow: 0, shots: 3 },
};

export function puppyDamage(breed: Breed, level: number): number {
  return BREED_BASE[breed].damage * 2.2 ** (level - 1);
}

export function puppyInterval(breed: Breed, level: number): number {
  return BREED_BASE[breed].interval * 0.94 ** (level - 1);
}

export function puppyRange(breed: Breed, level: number): number {
  return BREED_BASE[breed].range * (1 + 0.06 * (level - 1));
}

export function summonCost(summons: number): number {
  return 8 + summons * 3;
}

const ENEMY: Record<EnemyKind, { hp: number; speed: number; leak: number; treats: number; score: number }> = {
  squirrel: { hp: 16, speed: 42, leak: 6, treats: 2, score: 12 },
  chipmunk: { hp: 10, speed: 68, leak: 4, treats: 2, score: 10 },
  raccoon: { hp: 28, speed: 36, leak: 8, treats: 3, score: 18 },
  hedgehog: { hp: 40, speed: 28, leak: 10, treats: 4, score: 24 },
  king: { hp: 160, speed: 24, leak: 22, treats: 12, score: 80 },
};

function nid(g: Game): number {
  return g.nextId++;
}

function occupied(g: Game, spot: number): boolean {
  return g.puppies.some((p) => p.spot === spot) || g.baskets.some((b) => b.spot === spot);
}

export function puppyAt(g: Game, spot: number): Puppy | undefined {
  return g.puppies.find((p) => p.spot === spot);
}

export function basketAt(g: Game, spot: number): Basket | undefined {
  return g.baskets.find((b) => b.spot === spot);
}

export function emptySpots(g: Game): Spot[] {
  return SPOTS.filter((s) => !occupied(g, s.id));
}

function bumpLevel(g: Game, level: number) {
  if (level > g.highestLevel) g.highestLevel = level;
}

function placePuppy(g: Game, breed: Breed, level: number, spot: number): Puppy {
  const p: Puppy = { id: nid(g), breed, level, spot, cooldown: 0.2 };
  g.puppies.push(p);
  bumpLevel(g, level);
  return p;
}

function placeBasket(g: Game, spot: number, breed: Breed, level: number, hp: number, unlock: boolean, mystery: boolean): Basket {
  const b: Basket = { id: nid(g), spot, hp, maxHp: hp, breed, level, unlock, mystery };
  g.baskets.push(b);
  return b;
}

/** A fresh run: two Pip pups, a starter basket, and three locked breed baskets. */
export function createGame(seed: number): Game {
  const g: Game = {
    seed: seed | 0,
    t: 0,
    wave: 0,
    score: 0,
    treats: 10,
    baseHp: BASE_HP,
    phase: 'ready',
    puppies: [],
    baskets: [],
    enemies: [],
    unlocked: ['pip'],
    rescued: 0,
    highestLevel: 1,
    summons: 0,
    focusBasket: null,
    nextId: 1,
    spawnLeft: 0,
    spawnWait: 0,
    waveGap: 0,
    mysteryIn: 3,
    queue: [],
    events: [],
  };
  placePuppy(g, 'pip', 1, 0);
  placePuppy(g, 'pip', 1, 1);
  placeBasket(g, 10, 'pip', 1, 6, false, false);
  placeBasket(g, 17, 'mochi', 1, 30, true, false);
  placeBasket(g, 24, 'ember', 1, 85, true, false);
  placeBasket(g, 32, 'clover', 1, 175, true, false);
  return g;
}

export function startRun(g: Game) {
  if (g.phase !== 'ready') return;
  g.phase = 'play';
  beginWave(g, 1);
}

function wavePlan(wave: number): { kind: EnemyKind; n: number }[] {
  const plan: { kind: EnemyKind; n: number }[] = [];
  plan.push({ kind: 'squirrel', n: 3 + Math.min(8, wave) });
  if (wave >= 2) plan.push({ kind: 'chipmunk', n: 2 + Math.floor(wave / 2) });
  if (wave >= 3) plan.push({ kind: 'raccoon', n: 1 + Math.floor(wave / 3) });
  if (wave >= 4) plan.push({ kind: 'hedgehog', n: Math.floor(wave / 4) + 1 });
  if (wave % 5 === 0) plan.push({ kind: 'king', n: 1 });
  return plan;
}

function beginWave(g: Game, wave: number) {
  g.wave = wave;
  const plan = wavePlan(wave);
  g.spawnLeft = plan.reduce((n, p) => n + p.n, 0);
  g.spawnWait = 0.35;
  g.queue = plan.flatMap((p) => Array.from({ length: p.n }, () => p.kind));
  g.events.push({ type: 'wave', wave });
}

function spawnOne(g: Game) {
  const kind = g.queue.shift() ?? 'squirrel';
  const spec = ENEMY[kind];
  const scale = 1 + (g.wave - 1) * 0.18;
  const hp = Math.round(spec.hp * scale);
  g.enemies.push({
    id: nid(g),
    kind,
    hp,
    maxHp: hp,
    dist: 0,
    speed: spec.speed * (1 + (g.wave - 1) * 0.03),
    slow: 0,
    leak: spec.leak,
  });
  g.spawnLeft = Math.max(0, g.spawnLeft - 1);
}

function maybeMystery(g: Game) {
  if (g.wave < 3 || g.wave % 3 !== 0) return;
  if (g.mysteryIn > 0) return;
  const open = emptySpots(g);
  if (!open.length) return;
  const dice = new Dice(g);
  const spot = dice.pick(open);
  const breed = dice.pick(BREEDS);
  const level = g.wave >= 8 && dice.chance(0.4) ? 2 : 1;
  const hp = 18 + g.wave * 8;
  placeBasket(g, spot.id, breed, level, hp, !g.unlocked.includes(breed), true);
  g.mysteryIn = 3;
  g.events.push({ type: 'toast', text: 'A mystery basket appeared!' });
}

/**
 * Move a puppy onto an empty spot, or merge it onto another of the same breed and
 * level. Returns false if the move isn't allowed.
 */
export function movePuppy(g: Game, from: number, to: number): boolean {
  if (g.phase === 'over' || from === to) return false;
  const pup = puppyAt(g, from);
  if (!pup) return false;
  if (basketAt(g, to)) return false;
  const other = puppyAt(g, to);
  if (!other) {
    if (!spotById(to)) return false;
    pup.spot = to;
    g.events.push({ type: 'move', from, to });
    return true;
  }
  if (other.breed !== pup.breed || other.level !== pup.level || pup.level >= MAX_LEVEL) return false;
  g.puppies = g.puppies.filter((p) => p.id !== pup.id);
  other.level += 1;
  bumpLevel(g, other.level);
  g.score += 8 * other.level;
  g.events.push({ type: 'merge', spot: to, level: other.level });
  return true;
}

/** Tap a locked basket to focus nearby puppies on it. */
export function focusBasket(g: Game, spot: number): boolean {
  const b = basketAt(g, spot);
  if (!b) {
    g.focusBasket = null;
    return false;
  }
  g.focusBasket = b.id;
  return true;
}

export function callPuppy(g: Game): boolean {
  if (g.phase === 'over') return false;
  const cost = summonCost(g.summons);
  if (g.treats < cost) return false;
  const open = emptySpots(g);
  if (!open.length) return false;
  const dice = new Dice(g);
  const breed = dice.pick(g.unlocked);
  const spot = dice.pick(open);
  g.treats -= cost;
  g.summons += 1;
  placePuppy(g, breed, 1, spot.id);
  g.events.push({ type: 'summon', spot: spot.id, breed });
  return true;
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function enemiesInRange(g: Game, pup: Puppy): Enemy[] {
  const s = spotById(pup.spot)!;
  const r = puppyRange(pup.breed, pup.level);
  const r2 = r * r;
  return g.enemies.filter((e) => {
    const p = pathPoint(e.dist);
    return dist2(s.x, s.y, p.x, p.y) <= r2;
  });
}

function basketsInRange(g: Game, pup: Puppy): Basket[] {
  const s = spotById(pup.spot)!;
  const r = puppyRange(pup.breed, pup.level) + 10;
  const r2 = r * r;
  return g.baskets.filter((b) => {
    const t = spotById(b.spot)!;
    return dist2(s.x, s.y, t.x, t.y) <= r2;
  });
}

function hurtEnemy(e: Enemy, dmg: number, slow: number) {
  e.hp -= dmg;
  if (slow > 0) e.slow = Math.max(e.slow, slow);
}

function killEnemy(g: Game, e: Enemy) {
  const spec = ENEMY[e.kind];
  const p = pathPoint(e.dist);
  g.enemies = g.enemies.filter((x) => x.id !== e.id);
  g.treats += spec.treats;
  g.score += spec.score + g.wave * 2;
  g.events.push({ type: 'kill', x: p.x, y: p.y, kind: e.kind });
}

function openBasket(g: Game, b: Basket) {
  g.baskets = g.baskets.filter((x) => x.id !== b.id);
  if (g.focusBasket === b.id) g.focusBasket = null;
  placePuppy(g, b.breed, b.level, b.spot);
  g.rescued += 1;
  if (!g.unlocked.includes(b.breed)) g.unlocked.push(b.breed);
  const name = BREED_NAMES[b.breed];
  g.events.push({ type: 'rescue', spot: b.spot, breed: b.breed, name });
  g.events.push({ type: 'toast', text: `Rescued ${name}!` });
  g.score += 20 + b.level * 10;
}

function shoot(g: Game, pup: Puppy) {
  const s = spotById(pup.spot)!;
  const spec = BREED_BASE[pup.breed];
  const dmg = puppyDamage(pup.breed, pup.level);
  const inRange = enemiesInRange(g, pup);
  if (inRange.length) {
    inRange.sort((a, b) => b.dist - a.dist);
    const targets = inRange.slice(0, spec.shots);
    for (const e of targets) {
      const p = pathPoint(e.dist);
      g.events.push({ type: 'shot', from: pup.id, x: s.x, y: s.y, tx: p.x, ty: p.y, breed: pup.breed });
      if (spec.splash > 0) {
        const splash2 = spec.splash * spec.splash;
        for (const o of g.enemies) {
          const q = pathPoint(o.dist);
          if (dist2(p.x, p.y, q.x, q.y) <= splash2) hurtEnemy(o, dmg, spec.slow);
        }
        g.events.push({ type: 'hit', x: p.x, y: p.y, splash: true });
      } else {
        hurtEnemy(e, dmg, spec.slow);
        g.events.push({ type: 'hit', x: p.x, y: p.y });
      }
    }
    for (const e of [...g.enemies]) if (e.hp <= 0) killEnemy(g, e);
    return;
  }
  const baskets = basketsInRange(g, pup);
  if (!baskets.length) return;
  const focused = g.focusBasket != null ? baskets.find((b) => b.id === g.focusBasket) : undefined;
  const target = focused ?? baskets.sort((a, b) => a.hp - b.hp)[0]!;
  const t = spotById(target.spot)!;
  g.events.push({ type: 'shot', from: pup.id, x: s.x, y: s.y, tx: t.x, ty: t.y, breed: pup.breed });
  target.hp -= dmg;
  g.events.push({ type: 'hit', x: t.x, y: t.y });
  if (target.hp <= 0) openBasket(g, target);
}

/** Advance the run by `dt` seconds. Safe to call with 0. */
export function step(g: Game, dt: number) {
  if (g.phase !== 'play' || dt <= 0) return;
  const slice = Math.min(0.05, dt);
  let left = dt;
  while (left > 0 && g.phase === 'play') {
    const h = Math.min(slice, left);
    tick(g, h);
    left -= h;
  }
}

function tick(g: Game, dt: number) {
  g.t += dt;

  if (g.spawnLeft > 0) {
    g.spawnWait -= dt;
    while (g.spawnLeft > 0 && g.spawnWait <= 0) {
      spawnOne(g);
      g.spawnWait += Math.max(0.28, 0.7 - g.wave * 0.02);
    }
  }

  for (const e of g.enemies) {
    if (e.slow > 0) e.slow = Math.max(0, e.slow - dt);
    const mul = e.slow > 0 ? 0.55 : 1;
    e.dist += e.speed * mul * dt;
  }

  const leaked = g.enemies.filter((e) => e.dist >= PATH_LEN);
  for (const e of leaked) {
    g.baseHp = Math.max(0, g.baseHp - e.leak);
    g.events.push({ type: 'leak', damage: e.leak });
  }
  if (leaked.length) g.enemies = g.enemies.filter((e) => e.dist < PATH_LEN);

  for (const pup of g.puppies) {
    pup.cooldown -= dt;
    if (pup.cooldown <= 0) {
      shoot(g, pup);
      pup.cooldown += puppyInterval(pup.breed, pup.level);
    }
  }

  if (g.baseHp <= 0) {
    g.phase = 'over';
    g.events.push({ type: 'over' });
    return;
  }

  if (g.spawnLeft <= 0 && g.enemies.length === 0) {
    g.waveGap += dt;
    if (g.waveGap >= 1.6) {
      g.waveGap = 0;
      g.mysteryIn -= 1;
      maybeMystery(g);
      beginWave(g, g.wave + 1);
    }
  } else {
    g.waveGap = 0;
  }
}

/** Nearest spot to a world point, or null if none is close. */
export function spotNear(x: number, y: number, max = 22): Spot | null {
  let best: Spot | null = null;
  let bestD = max * max;
  for (const s of SPOTS) {
    const d = dist2(s.x, s.y, x, y);
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

