/**
 * Puppy Patch: a merge tower-defense of baby puppies in a backyard meadow.
 * Pure rules, no React or DOM. The page (src/games/puppatch/) runs `step` and draws.
 *
 * Each level has its own dirt path from a spawn gate to the Cozy Doghouse.
 * Puppies sit on circular garden spots, shoot pests on the path, and chip locked
 * baskets when nothing is in range. Two puppies of the same breed and level merge
 * into the next level, up to 6. Clear every wave to finish the level.
 */

import { Dice } from './arcade';
import { layoutOf, levelInfo, pathPointOn, starsFor, type Layout, type Spot } from './puppatch-levels';

export {
  FIRST_LEVELS,
  LEVELS_AHEAD,
  LEVELS_SHOWN,
  MAX_LEVEL as MAX_STAGE,
  MAX_SPOT_GAP,
  MIN_SPOT_GAP,
  PATH_HALF,
  SPOT_GAP,
  SPOT_R,
  WORLD_H,
  WORLD_W,
  isLevelNumber,
  layoutOf,
  levelInfo,
  levelsListed,
  nearestPathDist,
  pathPointOn,
  spotPathGap,
  starsFor,
  type Layout,
  type LevelInfo,
  type Pocket,
  type Spot,
} from './puppatch-levels';

export const BASE_HP = 100;
export const MAX_LEVEL = 6;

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
  | { type: 'won'; stars: 1 | 2 | 3 }
  | { type: 'over' };

export interface Game {
  seed: number;
  level: number;
  waves: number;
  t: number;
  wave: number;
  score: number;
  treats: number;
  baseHp: number;
  phase: 'ready' | 'play' | 'won' | 'over';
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

export function gameLayout(g: Game): Layout {
  return layoutOf(g.level);
}

export function gameSpots(g: Game): Spot[] {
  return gameLayout(g).spots;
}

export function pathPoint(g: Game, dist: number): { x: number; y: number } {
  return pathPointOn(gameLayout(g), dist);
}

export function spotById(g: Game, id: number): Spot | undefined {
  return gameSpots(g)[id];
}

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
  squirrel: { hp: 36, speed: 46, leak: 8, treats: 2, score: 12 },
  chipmunk: { hp: 22, speed: 70, leak: 6, treats: 2, score: 10 },
  raccoon: { hp: 58, speed: 38, leak: 11, treats: 3, score: 18 },
  hedgehog: { hp: 84, speed: 29, leak: 14, treats: 4, score: 24 },
  king: { hp: 560, speed: 25, leak: 34, treats: 12, score: 80 },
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
  return gameSpots(g).filter((s) => !occupied(g, s.id));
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

function pickSpot(spots: Spot[], used: Set<number>, index: number): number {
  const clamped = Math.max(0, Math.min(spots.length - 1, index));
  for (let i = 0; i < spots.length; i++) {
    const id = (clamped + i) % spots.length;
    if (!used.has(id)) {
      used.add(id);
      return id;
    }
  }
  return spots[0]!.id;
}

/** A fresh level: two Pip pups, a starter basket, and three locked breed baskets. */
export function createGame(seed: number, level = 1): Game {
  const info = levelInfo(level) ?? levelInfo(1)!;
  const spots = info.layout.spots;
  const n = spots.length;
  const used = new Set<number>();
  const g: Game = {
    seed: seed | 0,
    level: info.level,
    waves: info.waves,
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
  const extra = Math.min(12, Math.max(0, info.level - 1));
  placePuppy(g, 'pip', 1, pickSpot(spots, used, 0));
  placePuppy(g, 'pip', 1, pickSpot(spots, used, 1));
  placeBasket(g, pickSpot(spots, used, 2), 'pip', 1, 6, false, false);
  placeBasket(g, pickSpot(spots, used, Math.floor(n * 0.35)), 'mochi', 1, 30 + extra * 6, true, false);
  placeBasket(g, pickSpot(spots, used, Math.floor(n * 0.62)), 'ember', 1, 85 + extra * 10, true, false);
  placeBasket(g, pickSpot(spots, used, n - 1), 'clover', 1, 175 + extra * 14, true, false);
  return g;
}

export function startRun(g: Game) {
  if (g.phase !== 'ready') return;
  g.phase = 'play';
  beginWave(g, 1);
}

function wavePlan(g: Game, wave: number): { kind: EnemyKind; n: number }[] {
  const plan: { kind: EnemyKind; n: number }[] = [];
  const bump = Math.floor((Math.min(g.level, 12) - 1) / 4) + Math.floor(Math.max(0, g.level - 12) / 12);
  plan.push({ kind: 'squirrel', n: 4 + Math.min(8, wave) + bump });
  if (wave >= 2) plan.push({ kind: 'chipmunk', n: 2 + Math.floor(wave / 2) + Math.floor(bump / 2) });
  if (wave >= 3 || g.level >= 3) plan.push({ kind: 'raccoon', n: 1 + Math.floor(wave / 3) });
  if (wave >= 4 || g.level >= 5) plan.push({ kind: 'hedgehog', n: Math.floor(wave / 4) + 1 });
  if (wave === g.waves) {
    plan.push({ kind: 'squirrel', n: 2 + Math.floor(Math.min(g.level, 16) / 4) });
    if (g.level >= 3) plan.push({ kind: 'raccoon', n: 1 });
  }
  const info = levelInfo(g.level);
  if (info?.boss && wave === g.waves) {
    if (g.level <= 12) plan.push({ kind: 'hedgehog', n: 1 });
    plan.push({ kind: 'king', n: 1 });
  } else if (wave === g.waves && g.level >= 8) plan.push({ kind: 'king', n: 1 });
  return plan;
}

function beginWave(g: Game, wave: number) {
  g.wave = wave;
  const plan = wavePlan(g, wave);
  g.spawnLeft = plan.reduce((n, p) => n + p.n, 0);
  g.spawnWait = 0.35;
  g.queue = plan.flatMap((p) => Array.from({ length: p.n }, () => p.kind));
  g.events.push({ type: 'wave', wave });
}

function spawnOne(g: Game) {
  const kind = g.queue.shift() ?? 'squirrel';
  const spec = ENEMY[kind];
  const over = Math.max(0, g.level - 12);
  const scale = 1 + (g.wave - 1) * 0.22 + (Math.min(g.level, 12) - 1) * 0.055 + over * 0.005;
  const hp = Math.round(spec.hp * scale);
  g.enemies.push({
    id: nid(g),
    kind,
    hp,
    maxHp: hp,
    dist: 0,
    speed: spec.speed * (1 + (g.wave - 1) * 0.04 + (Math.min(g.level, 12) - 1) * 0.01 + over * 0.0015),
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
  const hp = 18 + g.wave * 8 + g.level * 4;
  placeBasket(g, spot.id, breed, level, hp, !g.unlocked.includes(breed), true);
  g.mysteryIn = 3;
  g.events.push({ type: 'toast', text: 'A mystery basket appeared!' });
}

/**
 * Move a puppy onto an empty spot, or merge it onto another of the same breed and
 * level. Returns false if the move isn't allowed.
 */
export function movePuppy(g: Game, from: number, to: number): boolean {
  if (g.phase === 'over' || g.phase === 'won' || from === to) return false;
  const pup = puppyAt(g, from);
  if (!pup) return false;
  if (basketAt(g, to)) return false;
  const other = puppyAt(g, to);
  if (!other) {
    if (!spotById(g, to)) return false;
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
  if (g.phase === 'over' || g.phase === 'won') return false;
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
  const s = spotById(g, pup.spot)!;
  const r = puppyRange(pup.breed, pup.level);
  const r2 = r * r;
  return g.enemies.filter((e) => {
    const p = pathPoint(g, e.dist);
    return dist2(s.x, s.y, p.x, p.y) <= r2;
  });
}

function basketsInRange(g: Game, pup: Puppy): Basket[] {
  const s = spotById(g, pup.spot)!;
  const r = puppyRange(pup.breed, pup.level) + 10;
  const r2 = r * r;
  return g.baskets.filter((b) => {
    const t = spotById(g, b.spot)!;
    return dist2(s.x, s.y, t.x, t.y) <= r2;
  });
}

function hurtEnemy(e: Enemy, dmg: number, slow: number) {
  e.hp -= dmg;
  if (slow > 0) e.slow = Math.max(e.slow, slow);
}

function killEnemy(g: Game, e: Enemy) {
  const spec = ENEMY[e.kind];
  const p = pathPoint(g, e.dist);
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
  const s = spotById(g, pup.spot)!;
  const spec = BREED_BASE[pup.breed];
  const dmg = puppyDamage(pup.breed, pup.level);
  const inRange = enemiesInRange(g, pup);
  if (inRange.length) {
    inRange.sort((a, b) => b.dist - a.dist);
    const targets = inRange.slice(0, spec.shots);
    for (const e of targets) {
      const p = pathPoint(g, e.dist);
      g.events.push({ type: 'shot', from: pup.id, x: s.x, y: s.y, tx: p.x, ty: p.y, breed: pup.breed });
      if (spec.splash > 0) {
        const splash2 = spec.splash * spec.splash;
        for (const o of g.enemies) {
          const q = pathPoint(g, o.dist);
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
  const t = spotById(g, target.spot)!;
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
  const pathLen = gameLayout(g).pathLen;

  if (g.spawnLeft > 0) {
    g.spawnWait -= dt;
    while (g.spawnLeft > 0 && g.spawnWait <= 0) {
      spawnOne(g);
      g.spawnWait += Math.max(0.24, 0.6 - g.wave * 0.024);
    }
  }

  for (const e of g.enemies) {
    if (e.slow > 0) e.slow = Math.max(0, e.slow - dt);
    const mul = e.slow > 0 ? 0.55 : 1;
    e.dist += e.speed * mul * dt;
  }

  const leaked = g.enemies.filter((e) => e.dist >= pathLen);
  for (const e of leaked) {
    g.baseHp = Math.max(0, g.baseHp - e.leak);
    g.events.push({ type: 'leak', damage: e.leak });
  }
  if (leaked.length) g.enemies = g.enemies.filter((e) => e.dist < pathLen);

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
      if (g.wave >= g.waves) {
        g.phase = 'won';
        g.events.push({ type: 'won', stars: starsFor(g.baseHp) });
        return;
      }
      g.mysteryIn -= 1;
      maybeMystery(g);
      beginWave(g, g.wave + 1);
    }
  } else {
    g.waveGap = 0;
  }
}

/** Nearest spot to a world point, or null if none is close. */
export function spotNear(g: Game, x: number, y: number, max = 22): Spot | null {
  let best: Spot | null = null;
  let bestD = max * max;
  for (const s of gameSpots(g)) {
    const d = dist2(s.x, s.y, x, y);
    if (d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}
