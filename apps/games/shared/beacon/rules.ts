/**
 * Beacon's rules: a lighthouse on a rock in a storm. Shades come out of the dark from
 * every side; the light shoots at the nearest ones, each one it puts out drops sparks,
 * and when the shades put the light out the run is over. Sparks are only spent between
 * runs: in the workshop on upgrades that last, and in the Armory on gear (gear.ts).
 *
 * A run is either Endless (waves until the light goes out) or a campaign level
 * (campaign.ts: a set number of waves; clear the last one to win).
 *
 * Everything fights on its own: the light shoots, abilities go off when they'd help, and
 * augments (sentries, thorns, orbs, kites, a seawall, mines, a mortar, a spire) attack.
 *
 * No React and no page: the run is a plain object that `step` moves on in fixed ticks
 * (`DT`), from a seed, so the same seed, upgrades and gear always play the same. The world is a square 1000 units across with the beacon at (0, 0).
 */
import { levelAt, starsFor, type Level } from './campaign';
import {
  ABILITY_EVERY,
  BURN_SECS,
  BURN_STACKS,
  CHAIN_FALLOFF,
  CHAIN_REACH,
  FROST_SECS,
  HALO_DPS,
  HALO_ORB,
  HALO_R,
  HALO_SPIN,
  KITE_DMG,
  KITE_R,
  KITE_RATE,
  KITE_REACH,
  KITE_SPIN,
  MINE_BLAST,
  MINE_DMG,
  MINE_EVERY,
  MINE_RING,
  MINE_TOUCH,
  MORTAR_BLAST,
  MORTAR_DMG,
  MORTAR_FLIGHT,
  MORTAR_REACH,
  SENTRY_DMG,
  SENTRY_R,
  SENTRY_RATE,
  SENTRY_REACH,
  SPIRE_DMG,
  SPIRE_REACH,
  THORN_DPS,
  THORN_R,
  WALL_DPS,
  WALL_R,
  abilityPowerAt,
  abilityWaitAt,
  augmentPowerAt,
  chainJumpsAt,
  emberBurnAt,
  flareRadiusAt,
  freshGear,
  freshLoadout,
  frostSlowAt,
  haloCountAt,
  kindleHealAt,
  kiteCountAt,
  lensAt,
  mineCountAt,
  mortarEveryAt,
  sentryCountAt,
  spireEveryAt,
  spireJumpsAt,
  stormStrikesAt,
  surgeSecsAt,
  tideSecsAt,
  wallHpAt,
  wallRebuildAt,
  wardSecsAt,
  type AbilityId,
  type AugmentId,
  type GearLevels,
  type LensId,
  type Loadout,
} from './gear';

/** Half the world's width: shades come from beyond it. */
export const ARENA = 500;
/** Shades come out of the storm this far from the beacon. */
export const SPAWN_R = 530;
/** The rock the beacon stands on: a shade touching it is attacking. */
export const TOWER_R = 36;
/** One tick, in seconds. */
export const DT = 1 / 60;
const BOLT_SPEED = 560;
const SPIT_SPEED = 190;
/** Seconds a wave spends sending its shades. */
export const SPAWN_SECS = 12;
/** The longest a wave lasts before the next one comes anyway. */
export const WAVE_SECS = 22;
/** The pause between a cleared wave and the next. */
const BREAK_SECS = 2;

/* ---------------------------------------------------------------------------------- */
/* Upgrades                                                                            */
/* ---------------------------------------------------------------------------------- */

export const BRANCHES = ['attack', 'defense', 'fortune'] as const;
export type Branch = (typeof BRANCHES)[number];
export const BRANCH_NAMES: Record<Branch, string> = { attack: 'Light', defense: 'Rock', fortune: 'Sparks' };

/** `flare` is Focus now (it was Flare's charge before abilities); the id stays so saves carry over. */
export const UPGRADE_IDS = ['power', 'speed', 'reach', 'crit', 'split', 'walls', 'mend', 'shell', 'flare', 'bounty', 'tribute', 'luck'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];
export type Levels = Record<UpgradeId, number>;

export interface Upgrade {
  id: UpgradeId;
  branch: Branch;
  name: string;
  blurb: string;
  max: number;
  /** The first level's price; each level after costs `growth` times more. */
  cost: number;
  growth: number;
  /** The best wave you need to have reached before it can be bought (0: from the start). */
  unlock: number;
  /** What it does at a level, in a few words ("12 damage"). */
  effect: (level: number) => string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const one = (n: number) => (Math.round(n * 10) / 10).toString();

export const UPGRADES: Record<UpgradeId, Upgrade> = {
  power: { id: 'power', branch: 'attack', name: 'Power', blurb: 'Each shot hits harder.', max: 150, cost: 6, growth: 1.2, unlock: 0, effect: (l) => `${fmt(damageAt(l))} damage` },
  speed: { id: 'speed', branch: 'attack', name: 'Speed', blurb: 'The light fires more often.', max: 30, cost: 8, growth: 1.24, unlock: 0, effect: (l) => `${one(fireRateAt(l))} shots a second` },
  reach: { id: 'reach', branch: 'attack', name: 'Reach', blurb: 'The light reaches further into the dark.', max: 25, cost: 10, growth: 1.25, unlock: 0, effect: (l) => `reaches ${170 + 8 * l}` },
  crit: { id: 'crit', branch: 'attack', name: 'Glint', blurb: 'A chance for a shot to do triple damage.', max: 15, cost: 40, growth: 1.3, unlock: 4, effect: (l) => `${pct(0.04 * l)} chance` },
  split: { id: 'split', branch: 'attack', name: 'Prism', blurb: 'More shots at once, each at a different shade.', max: 4, cost: 150, growth: 4, unlock: 8, effect: (l) => `${1 + l} shot${l ? 's' : ''} at a time` },
  walls: { id: 'walls', branch: 'defense', name: 'Stone', blurb: 'The beacon can take more before it goes dark.', max: 150, cost: 6, growth: 1.2, unlock: 0, effect: (l) => `${fmt(maxHpAt(l))} health` },
  mend: { id: 'mend', branch: 'defense', name: 'Mend', blurb: 'The beacon heals itself as it burns.', max: 25, cost: 12, growth: 1.27, unlock: 0, effect: (l) => `${one(0.1 * l)}% health a second` },
  shell: { id: 'shell', branch: 'defense', name: 'Shell', blurb: 'Every hit on the beacon does less.', max: 30, cost: 25, growth: 1.28, unlock: 3, effect: (l) => `${pct(armorAt(l))} less damage` },
  flare: { id: 'flare', branch: 'defense', name: 'Focus', blurb: 'Every ability charges faster and hits harder.', max: 20, cost: 30, growth: 1.35, unlock: 2, effect: (l) => `${pct(1 - abilityWaitAt(1, l))} faster, ${pct(0.05 * l)} stronger` },
  bounty: { id: 'bounty', branch: 'fortune', name: 'Bounty', blurb: 'More sparks from every shade.', max: 40, cost: 10, growth: 1.32, unlock: 0, effect: (l) => `${pct(1 + 0.1 * l)} sparks` },
  tribute: { id: 'tribute', branch: 'fortune', name: 'Tribute', blurb: 'Sparks for every wave you clear.', max: 30, cost: 20, growth: 1.32, unlock: 3, effect: (l) => (l ? `${one(l / 2)} × the wave, each wave` : 'nothing yet') },
  luck: { id: 'luck', branch: 'fortune', name: 'Luck', blurb: 'A chance a shade drops double sparks.', max: 20, cost: 50, growth: 1.35, unlock: 6, effect: (l) => `${pct(0.03 * l)} chance` },
};

export const upgradesIn = (branch: Branch) => UPGRADE_IDS.filter((id) => UPGRADES[id].branch === branch);

export const noLevels = (): Levels => Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Levels;

/** What the next level of an upgrade costs, or null at its top level. */
export function costOf(id: UpgradeId, level: number): number | null {
  const u = UPGRADES[id];
  if (level >= u.max) return null;
  return Math.round(u.cost * Math.pow(u.growth, level));
}

export const isUnlocked = (id: UpgradeId, bestWave: number) => bestWave >= UPGRADES[id].unlock;

export const damageAt = (l: number) => 10 * Math.pow(1.15, l);
export const fireRateAt = (l: number) => 1.2 + 0.12 * l;
export const maxHpAt = (l: number) => 100 * Math.pow(1.14, l);
export const armorAt = (l: number) => 0.02 * l;

/* ---------------------------------------------------------------------------------- */
/* A beacon's numbers, from upgrades and gear                                          */
/* ---------------------------------------------------------------------------------- */

export interface AbilityStats {
  id: AbilityId;
  level: number;
  /** Seconds between uses. */
  every: number;
  /** Times stronger than level 1 with no Focus. */
  power: number;
}

export interface Stats {
  /** A plain bolt's damage from upgrades, before the lens. */
  baseDamage: number;
  /** A shot's damage, with the lens. */
  damage: number;
  /** Shots a second, with the lens. */
  fireRate: number;
  range: number;
  /** Shades aimed at in a volley. */
  bolts: number;
  crit: number;
  maxHp: number;
  /** Health a second. */
  regen: number;
  /** The share of each hit taken off. */
  armor: number;
  bounty: number;
  tribute: number;
  luck: number;
  lens: LensId;
  lensLevel: number;
  chainJumps: number;
  frostSlow: number;
  emberBurn: number;
  abilities: AbilityStats[];
  /** Each augment's level in the loadout (0: not taken). */
  augments: Record<AugmentId, number>;
}

const noAugments = (): Record<AugmentId, number> => ({ sentry: 0, thorns: 0, halo: 0, kite: 0, seawall: 0, mines: 0, mortar: 0, spire: 0 });

/** The beacon's numbers from your upgrades, and the gear in your loadout. */
export function statsFor(levels: Levels, gear: GearLevels = freshGear(), loadout: Loadout = freshLoadout()): Stats {
  const augments = noAugments();
  for (const a of loadout.augments) augments[a] = Math.max(0, gear[a] ?? 0);
  const lensLevel = Math.max(1, gear[loadout.lens] ?? 1);
  const lens = lensAt(loadout.lens, lensLevel);
  const baseDamage = damageAt(levels.power);
  const maxHp = maxHpAt(levels.walls);
  return {
    baseDamage,
    damage: baseDamage * lens.dmg,
    fireRate: fireRateAt(levels.speed) * lens.rate,
    range: 170 + 8 * levels.reach,
    bolts: 1 + levels.split,
    crit: 0.04 * levels.crit,
    maxHp,
    regen: maxHp * 0.001 * levels.mend,
    armor: armorAt(levels.shell),
    bounty: 1 + 0.1 * levels.bounty,
    tribute: levels.tribute / 2,
    luck: 0.03 * levels.luck,
    lens: loadout.lens,
    lensLevel,
    chainJumps: chainJumpsAt(lensLevel),
    frostSlow: frostSlowAt(lensLevel),
    emberBurn: emberBurnAt(lensLevel),
    abilities: loadout.abilities.map((id) => {
      const level = Math.max(1, gear[id] ?? 1);
      return { id, level, every: ABILITY_EVERY[id] * abilityWaitAt(level, levels.flare), power: abilityPowerAt(level, levels.flare) };
    }),
    augments,
  };
}

/* ---------------------------------------------------------------------------------- */
/* Shades                                                                              */
/* ---------------------------------------------------------------------------------- */

export const KINDS = ['wisp', 'dart', 'brute', 'spitter', 'swarm', 'husk', 'warden', 'splitter', 'shard', 'boss', 'maw'] as const;
export type Kind = (typeof KINDS)[number];

export interface KindInfo {
  name: string;
  /** What it does, in a few words. */
  blurb: string;
  hp: number;
  speed: number;
  dmg: number;
  sparks: number;
  r: number;
  /** The first Endless wave it comes in (Infinity: never by itself). */
  from: number;
  /** How often it comes, by weight, once it can. */
  weight: number;
}

export const KIND_INFO: Record<Kind, KindInfo> = {
  wisp: { name: 'Wisp', blurb: 'Drifts in and bites.', hp: 12, speed: 62, dmg: 6, sparks: 1, r: 11, from: 1, weight: 44 },
  dart: { name: 'Dart', blurb: 'Quick and frail.', hp: 6, speed: 115, dmg: 4, sparks: 1, r: 8, from: 3, weight: 20 },
  brute: { name: 'Brute', blurb: 'Slow, tough, bites hard.', hp: 70, speed: 30, dmg: 18, sparks: 5, r: 18, from: 5, weight: 12 },
  spitter: { name: 'Spitter', blurb: 'Stops out of reach and spits.', hp: 22, speed: 45, dmg: 6, sparks: 3, r: 12, from: 7, weight: 12 },
  swarm: { name: 'Swarm', blurb: 'Comes five at a time.', hp: 3, speed: 85, dmg: 2, sparks: 0.5, r: 6, from: 9, weight: 12 },
  husk: { name: 'Husk', blurb: 'Armored: bolts do a third. Burns, lances and Storm go through.', hp: 45, speed: 36, dmg: 12, sparks: 4, r: 16, from: 12, weight: 8 },
  warden: { name: 'Warden', blurb: 'Waits in the fog and halves the damage to shades near it.', hp: 50, speed: 42, dmg: 6, sparks: 6, r: 15, from: 15, weight: 4 },
  splitter: { name: 'Splitter', blurb: 'Bursts into four quick shards.', hp: 40, speed: 44, dmg: 10, sparks: 3, r: 15, from: 18, weight: 7 },
  shard: { name: 'Shard', blurb: 'A piece of a splitter.', hp: 6, speed: 120, dmg: 3, sparks: 0.5, r: 7, from: Infinity, weight: 0 },
  boss: { name: 'Leviathan', blurb: 'Huge and slow. Every tenth wave.', hp: 600, speed: 20, dmg: 45, sparks: 60, r: 32, from: 10, weight: 0 },
  maw: { name: 'The Maw', blurb: 'The deep itself, spilling swarms.', hp: 1800, speed: 16, dmg: 70, sparks: 180, r: 42, from: 30, weight: 0 },
};

/** Kinds that come by themselves in a wave's mix. */
export const MIX_KINDS: Kind[] = ['wisp', 'dart', 'brute', 'spitter', 'swarm', 'husk', 'warden', 'splitter'];

/** Spitters stop this far out and spit from there. */
export const SPIT_RANGE = 210;
/** Wardens stop this far out, until they're the only shades left. */
export const WARD_STOP = 185;
/** Shades this close to a warden take half damage. */
export const WARD_REACH = 120;
/** A husk takes this share of the damage from bolts, chains, Flare, thorns and orbs. */
export const HUSK_ARMOR = 0.35;

/** How much tougher a wave's shades are than the first wave's. */
export const hpScale = (wave: number) => Math.pow(1.15, wave - 1) * (1 + 0.05 * (wave - 1));
export const dmgScale = (wave: number) => Math.pow(1.09, wave - 1);
export const sparkScale = (wave: number) => 1 + 0.06 * (wave - 1);
export const isBossWave = (wave: number) => wave % 10 === 0;

/** Picks a kind by weight. */
function pickKind(weights: Partial<Record<Kind, number>>, rng: () => number): Kind {
  let total = 0;
  for (const k of MIX_KINDS) total += weights[k] ?? 0;
  let r = rng() * total;
  for (const k of MIX_KINDS) {
    r -= weights[k] ?? 0;
    if (r < 0) return k;
  }
  return 'wisp';
}

function fill(count: number, weights: Partial<Record<Kind, number>>, rng: () => number): Kind[] {
  const out: Kind[] = [];
  while (out.length < count) {
    const k = pickKind(weights, rng);
    if (k === 'swarm') for (let i = 0; i < 5; i++) out.push('swarm');
    else out.push(k);
  }
  return out;
}

/** The shades an Endless wave sends, in order. */
export function waveRoster(wave: number, rng: () => number): Kind[] {
  const weights: Partial<Record<Kind, number>> = {};
  for (const k of MIX_KINDS) if (wave >= KIND_INFO[k].from) weights[k] = KIND_INFO[k].weight;
  const out = fill(Math.min(70, 6 + 2 * wave), weights, rng);
  if (isBossWave(wave)) out.splice(Math.floor(out.length / 2), 0, wave % 30 === 0 ? 'maw' : 'boss');
  return out;
}

/** The shades a campaign level's wave sends (`stage` from 1), in order. */
export function levelRoster(level: Level, stage: number, rng: () => number): Kind[] {
  const wave = level.tier + stage - 1;
  const out = fill(Math.max(3, Math.round(Math.min(70, 6 + 2 * wave) * level.count)), level.mix, rng);
  if (level.boss && stage === level.waves) out.splice(Math.floor(out.length / 2), 0, level.boss);
  return out;
}

/* ---------------------------------------------------------------------------------- */
/* A run                                                                               */
/* ---------------------------------------------------------------------------------- */

export interface Shade {
  id: number;
  kind: Kind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  sparks: number;
  r: number;
  /** Seconds to its next bite or spit. */
  cool: number;
  /** Seconds since a shot last hit it, for the flash. */
  hitAgo: number;
  /** Seconds of burning left, and how much a second. */
  burn?: number;
  burnDps?: number;
  /** Seconds of frost left, and how much slower. */
  slow?: number;
  slowBy?: number;
  /** The Maw: seconds to its next spill of swarms. */
  spill?: number;
}

export type ShotKind = 'bolt' | 'ember' | 'frost' | 'sentry' | 'kite';

export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  crit: boolean;
  target: number;
  life: number;
  kind: ShotKind;
}

export interface Spit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
}

/** A mortar shell in the air, landing where it was aimed. */
export interface Shell {
  x: number;
  y: number;
  /** Seconds until it lands. */
  left: number;
  dmg: number;
}

/** Where damage came from: husks shrug off some, wardens shield from most. */
type Source = 'bolt' | 'chain' | 'lance' | 'burn' | 'flare' | 'storm' | 'thorns' | 'halo' | 'wall' | 'mine' | 'mortar';

/** Sources that go through a husk's armor. */
const PIERCE: Source[] = ['lance', 'burn', 'storm', 'mine', 'mortar'];

export type BeaconEvent =
  | { type: 'shot'; angle: number }
  | { type: 'hit'; x: number; y: number; dmg: number; crit: boolean }
  | { type: 'kill'; x: number; y: number; kind: Kind; sparks: number; lucky: boolean }
  | { type: 'hurt'; dmg: number }
  | { type: 'blocked' }
  | { type: 'wave'; wave: number; stage: number; boss: Kind | null }
  | { type: 'tribute'; sparks: number }
  | { type: 'arc'; pts: number[] }
  | { type: 'beam'; angle: number; len: number }
  | { type: 'ability'; id: AbilityId }
  | { type: 'flare'; radius: number; hits: number }
  | { type: 'storm'; pts: number[] }
  | { type: 'heal'; amount: number }
  | { type: 'burst'; x: number; y: number; r: number }
  | { type: 'lob'; x: number; y: number }
  | { type: 'wall'; up: boolean }
  | { type: 'won'; stars: number }
  | { type: 'over' };

export interface AbilityState extends AbilityStats {
  /** Seconds until it's ready (0: ready). */
  cool: number;
}

export interface Run {
  seed: number;
  rng: () => number;
  stats: Stats;
  /** The campaign level, or null for Endless. */
  level: Level | null;
  /** Seconds since the run started (game time). */
  t: number;
  /** How tough the current wave is, as an Endless wave number. */
  wave: number;
  /** Which wave of the level this is, from 1 (Endless: the same as `wave`). */
  stage: number;
  /** Seconds into this wave. */
  waveT: number;
  /** Shades still to come this wave, each with when it comes. */
  queue: { at: number; kind: Kind }[];
  /** Seconds left of the pause after a cleared wave, or 0. */
  pause: number;
  shades: Shade[];
  bolts: Bolt[];
  spits: Spit[];
  hp: number;
  fireCool: number;
  abilities: AbilityState[];
  /** Seconds left of Tide's freeze, Ward's shield and Surge. */
  frozen: number;
  ward: number;
  surge: number;
  /** Each sentry's and kite's seconds to its next shot. */
  sentryCool: number[];
  kiteCool: number[];
  /** The seawall's health (0: broken), and seconds until it's built again. */
  wall: number;
  wallMax: number;
  wallBack: number;
  /** Which mine spots have a mine, and seconds to lay the next. */
  mines: boolean[];
  mineCool: number;
  shells: Shell[];
  mortarCool: number;
  spireCool: number;
  /** Sparks earned this run, fractions and all. */
  sparks: number;
  kills: number;
  over: boolean;
  /** A campaign level, cleared. */
  won: boolean;
  /** Stars for a cleared level. */
  stars: number;
  nextId: number;
  /** What happened in the last step, for the page. */
  events: BeaconEvent[];
}

/** A small, fast seeded random number generator (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RunOptions {
  gear?: GearLevels;
  loadout?: Loadout;
  /** A campaign level, 1 to 20; leave it out for Endless. */
  level?: number;
}

export function newRun(levels: Levels, seed: number, opts: RunOptions = {}): Run {
  const stats = statsFor(levels, opts.gear, opts.loadout);
  const level = opts.level ? levelAt(opts.level) : null;
  const run: Run = {
    seed,
    rng: makeRng(seed),
    stats,
    level,
    t: 0,
    wave: 0,
    stage: 0,
    waveT: 0,
    queue: [],
    pause: 0,
    shades: [],
    bolts: [],
    spits: [],
    hp: stats.maxHp,
    fireCool: 0.5,
    abilities: stats.abilities.map((a) => ({ ...a, cool: a.every * 0.5 })),
    frozen: 0,
    ward: 0,
    surge: 0,
    sentryCool: stats.augments.sentry ? Array.from({ length: sentryCountAt(stats.augments.sentry) }, (_, i) => 0.3 + i * 0.2) : [],
    kiteCool: stats.augments.kite ? Array.from({ length: kiteCountAt(stats.augments.kite) }, () => 0.5) : [],
    wall: stats.augments.seawall ? stats.maxHp * wallHpAt(stats.augments.seawall) : 0,
    wallMax: stats.augments.seawall ? stats.maxHp * wallHpAt(stats.augments.seawall) : 0,
    wallBack: 0,
    mines: stats.augments.mines ? Array.from({ length: mineCountAt(stats.augments.mines) }, () => true) : [],
    mineCool: MINE_EVERY,
    shells: [],
    mortarCool: 1.5,
    spireCool: 1.5,
    sparks: 0,
    kills: 0,
    over: false,
    won: false,
    stars: 0,
    nextId: 1,
    events: [],
  };
  startWave(run, 1);
  run.events.length = 0;
  return run;
}

/** How many waves the run has, or null for Endless. */
export const wavesOf = (run: Run) => run.level?.waves ?? null;
const lastStage = (run: Run) => run.level !== null && run.stage >= run.level.waves;

function startWave(run: Run, stage: number) {
  run.stage = stage;
  run.wave = run.level ? run.level.tier + stage - 1 : stage;
  run.waveT = 0;
  run.pause = 0;
  const roster = run.level ? levelRoster(run.level, stage, run.rng) : waveRoster(stage, run.rng);
  run.queue = roster.map((kind, i) => ({ at: 0.6 + (SPAWN_SECS * i) / roster.length, kind }));
  const boss = roster.find((k) => k === 'boss' || k === 'maw') ?? null;
  run.events.push({ type: 'wave', wave: run.wave, stage, boss });
}

function spawn(run: Run, kind: Kind, at?: { x: number; y: number }) {
  const info = KIND_INFO[kind];
  const a = run.rng() * Math.PI * 2;
  const r = SPAWN_R + run.rng() * 40;
  const hp = info.hp * hpScale(run.wave);
  run.shades.push({
    id: run.nextId++,
    kind,
    x: at ? at.x + Math.cos(a) * 18 : Math.cos(a) * r,
    y: at ? at.y + Math.sin(a) * 18 : Math.sin(a) * r,
    hp,
    maxHp: hp,
    speed: info.speed * (0.9 + run.rng() * 0.2),
    dmg: info.dmg * dmgScale(run.wave),
    sparks: info.sparks * sparkScale(run.wave),
    r: info.r,
    cool: kind === 'spitter' ? 0.8 : 0,
    hitAgo: 9,
    spill: kind === 'maw' ? 4 : undefined,
  });
}

/* ---------------------------------------------------------------------------------- */
/* Abilities                                                                           */
/* ---------------------------------------------------------------------------------- */

/** Whether the ability in a slot is charged. */
export const abilityReady = (run: Run, slot: number) => !run.over && !!run.abilities[slot] && run.abilities[slot]!.cool <= 0;

/** How charged the ability in a slot is, 0 to 1. */
export function abilityCharge(run: Run, slot: number): number {
  const a = run.abilities[slot];
  return a ? Math.max(0, Math.min(1, 1 - a.cool / a.every)) : 0;
}

/** The slot an ability is in, or -1. */
export const slotOf = (run: Run, id: AbilityId) => run.abilities.findIndex((a) => a.id === id);

/** Sets off the ability in a slot, if it's charged (the run does this itself when it would help). */
export function useAbility(run: Run, slot: number): boolean {
  if (!abilityReady(run, slot)) return false;
  const a = run.abilities[slot]!;
  a.cool = a.every;
  run.events.push({ type: 'ability', id: a.id });
  const st = run.stats;
  if (a.id === 'flare') blast(run, flareRadiusAt(a.level), st.baseDamage * 5 * a.power);
  else if (a.id === 'storm') {
    const n = stormStrikesAt(a.level);
    const picks = [...run.shades].sort((p, q) => q.hp - p.hp).slice(0, n);
    const pts: number[] = [];
    for (const s of picks) {
      hit(run, s, st.baseDamage * 10 * a.power, 'storm', false);
      pts.push(s.x, s.y);
    }
    run.events.push({ type: 'storm', pts });
  } else if (a.id === 'tide') {
    run.frozen = Math.max(run.frozen, tideSecsAt(a.level) * (0.9 + 0.1 * a.power));
    run.spits.length = 0;
  } else if (a.id === 'ward') run.ward = Math.max(run.ward, wardSecsAt(a.level) * (0.9 + 0.1 * a.power));
  else if (a.id === 'surge') run.surge = Math.max(run.surge, surgeSecsAt(a.level) * (0.9 + 0.1 * a.power));
  else if (a.id === 'kindle') {
    const amount = Math.min(st.maxHp - run.hp, st.maxHp * Math.min(1, kindleHealAt(a.level) * (0.9 + 0.1 * a.power)));
    run.hp += amount;
    run.events.push({ type: 'heal', amount });
  }
  removeDead(run);
  return true;
}

/** A blast of light round the rock (Flare). */
function blast(run: Run, radius: number, dmg: number) {
  let hits = 0;
  for (const s of run.shades) {
    if (Math.hypot(s.x, s.y) - s.r <= radius) {
      hit(run, s, dmg, 'flare', false);
      hits++;
    }
  }
  run.spits.length = 0;
  run.events.push({ type: 'flare', radius, hits });
}

/** Whether an ability would help now: the run sets one off when it's charged and this says so. */
export function wouldHelp(run: Run, id: AbilityId): boolean {
  const st = run.stats;
  const near = (r: number) => run.shades.filter((s) => Math.hypot(s.x, s.y) < r).length;
  const hp = run.hp / st.maxHp;
  switch (id) {
    case 'flare':
      return near(flareRadiusAt(run.abilities[slotOf(run, 'flare')]!.level) * 0.7) > 0;
    case 'storm':
      return run.shades.some((s) => s.kind === 'boss' || s.kind === 'maw' || s.kind === 'warden' || s.kind === 'husk' || s.kind === 'spitter') || run.shades.length >= 6;
    case 'tide':
      return near(140) >= 4 || (hp < 0.6 && near(120) > 0);
    case 'ward':
      return hp < 0.6 && (near(100) > 0 || run.spits.length > 0);
    case 'surge':
      return near(st.range) >= 4;
    case 'kindle':
      return hp < 0.55;
  }
}

/** Sets off Flare, if it's in the loadout and ready. */
export function flare(run: Run): boolean {
  const slot = slotOf(run, 'flare');
  return slot >= 0 && useAbility(run, slot);
}

/* ---------------------------------------------------------------------------------- */
/* Damage                                                                              */
/* ---------------------------------------------------------------------------------- */

/** Whether a shade stands near a living warden (not counting itself). */
function shielded(run: Run, s: Shade): boolean {
  for (const w of run.shades) if (w.kind === 'warden' && w !== s && w.hp > 0 && Math.hypot(w.x - s.x, w.y - s.y) <= WARD_REACH) return true;
  return false;
}

/** How much a hit really does to a shade, after armor and shields. */
export function damageTo(run: Run, s: Shade, base: number, src: Source): number {
  let dmg = base;
  if (s.kind === 'husk' && !PIERCE.includes(src)) dmg *= HUSK_ARMOR;
  if (src !== 'storm' && shielded(run, s)) dmg *= 0.5;
  return dmg;
}

function hit(run: Run, s: Shade, base: number, src: Source, crit: boolean, quiet = false) {
  const dmg = damageTo(run, s, base, src);
  s.hp -= dmg;
  if (quiet) return;
  s.hitAgo = 0;
  run.events.push({ type: 'hit', x: s.x, y: s.y, dmg, crit });
}

function removeDead(run: Run) {
  for (let guard = 0; guard < 4 && run.shades.some((s) => s.hp <= 0); guard++) {
    const dead = run.shades.filter((s) => s.hp <= 0);
    run.shades = run.shades.filter((s) => s.hp > 0);
    for (const s of dead) {
      const lucky = run.rng() < run.stats.luck;
      const sparks = s.sparks * run.stats.bounty * (lucky ? 2 : 1);
      run.sparks += sparks;
      run.kills++;
      run.events.push({ type: 'kill', x: s.x, y: s.y, kind: s.kind, sparks, lucky });
      if (s.kind === 'splitter') for (let i = 0; i < 4; i++) spawn(run, 'shard', s);
    }
  }
}

/** The shades a volley aims at: the nearest ones in reach, one shot each. */
function targets(run: Run, n: number): Shade[] {
  const { range } = run.stats;
  const inReach = run.shades.filter((s) => Math.hypot(s.x, s.y) - s.r <= range);
  inReach.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  return inReach.slice(0, n);
}

/** Lightning from (x, y) to a shade, leaping on to the nearest ones it hasn't hit. */
function chain(run: Run, x: number, y: number, first: Shade, dmg: number, jumps: number, crit: boolean) {
  const pts = [x, y];
  const done = new Set<number>();
  let cur = first;
  let d = dmg;
  for (let j = 0; ; j++) {
    hit(run, cur, d, 'chain', crit && j === 0);
    done.add(cur.id);
    pts.push(cur.x, cur.y);
    if (j >= jumps) break;
    let next: Shade | null = null;
    let best = CHAIN_REACH;
    for (const o of run.shades) {
      if (done.has(o.id) || o.hp <= 0) continue;
      const dd = Math.hypot(o.x - cur.x, o.y - cur.y) - o.r;
      if (dd <= best) {
        best = dd;
        next = o;
      }
    }
    if (!next) break;
    cur = next;
    d *= CHAIN_FALLOFF;
  }
  run.events.push({ type: 'arc', pts });
}

/** Shoots at one shade with the run's lens. */
function shoot(run: Run, s: Shade) {
  const st = run.stats;
  const a = Math.atan2(s.y, s.x);
  const crit = run.rng() < st.crit;
  const dmg = st.damage * (crit ? 3 : 1);
  run.events.push({ type: 'shot', angle: a });
  if (st.lens === 'chain') chain(run, Math.cos(a) * 26, Math.sin(a) * 26, s, dmg, st.chainJumps, crit);
  else if (st.lens === 'lance') {
    const len = st.range + 40;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    for (const o of run.shades) {
      const along = o.x * ux + o.y * uy;
      if (along < 0 || along > len + o.r) continue;
      if (Math.abs(o.x * uy - o.y * ux) <= o.r + 7) hit(run, o, dmg, 'lance', crit);
    }
    run.events.push({ type: 'beam', angle: a, len });
  } else {
    run.bolts.push({ x: Math.cos(a) * 26, y: Math.sin(a) * 26, vx: Math.cos(a) * BOLT_SPEED, vy: Math.sin(a) * BOLT_SPEED, dmg, crit, target: s.id, life: 0, kind: st.lens === 'ember' ? 'ember' : st.lens === 'frost' ? 'frost' : 'bolt' });
  }
}


/* ---------------------------------------------------------------------------------- */
/* Augments                                                                            */
/* ---------------------------------------------------------------------------------- */

export interface Spot {
  x: number;
  y: number;
}

const ring = (n: number, r: number, start: number): Spot[] => Array.from({ length: n }, (_, i) => ({ x: Math.cos(start + (2 * Math.PI * i) / n) * r, y: Math.sin(start + (2 * Math.PI * i) / n) * r }));

/** Where the sentries stand: evenly round the rock. */
export const sentrySpots = (run: Run): Spot[] => ring(run.sentryCool.length, SENTRY_R, -Math.PI / 2 + Math.PI / Math.max(1, run.sentryCool.length));
/** Where the Halo's orbs are now. */
export const haloSpots = (run: Run): Spot[] => (run.stats.augments.halo ? ring(haloCountAt(run.stats.augments.halo), HALO_R, run.t * HALO_SPIN) : []);
/** Where the kites are now. */
export const kiteSpots = (run: Run): Spot[] => ring(run.kiteCool.length, KITE_R, -run.t * KITE_SPIN);
/** Where the mines float (each spot may or may not have one: `run.mines`). */
export const mineSpots = (run: Run): Spot[] => ring(run.mines.length, MINE_RING, 0.3);

/** A shot from a sentry or kite at the nearest shade within its reach; false if there was none. */
function fireFrom(run: Run, from: Spot, reach: number, dmg: number, kind: ShotKind): boolean {
  let best: Shade | null = null;
  let bestD = reach;
  for (const s of run.shades) {
    const d = Math.hypot(s.x - from.x, s.y - from.y) - s.r;
    if (s.hp > 0 && d <= bestD) {
      bestD = d;
      best = s;
    }
  }
  if (!best) return false;
  const a = Math.atan2(best.y - from.y, best.x - from.x);
  run.bolts.push({ x: from.x, y: from.y, vx: Math.cos(a) * BOLT_SPEED, vy: Math.sin(a) * BOLT_SPEED, dmg, crit: false, target: best.id, life: 0, kind });
  return true;
}

/** A blast at a point that hurts every shade in it. */
function blastAt(run: Run, x: number, y: number, r: number, dmg: number, src: Source) {
  for (const o of run.shades) if (o.hp > 0 && Math.hypot(o.x - x, o.y - y) <= r + o.r) hit(run, o, dmg, src, false);
  run.events.push({ type: 'burst', x, y, r });
}

/** Every augment in the loadout takes its turn. */
function augmentsAct(run: Run) {
  const st = run.stats;
  const aug = st.augments;
  const d = st.baseDamage;

  if (aug.sentry) {
    const spots = sentrySpots(run);
    const dmg = SENTRY_DMG * d * augmentPowerAt(aug.sentry);
    run.sentryCool.forEach((c, i) => {
      run.sentryCool[i] = c - DT;
      if (run.sentryCool[i]! <= 0) run.sentryCool[i] = fireFrom(run, spots[i]!, SENTRY_REACH, dmg, 'sentry') ? 1 / SENTRY_RATE : 0;
    });
  }

  if (aug.kite) {
    const spots = kiteSpots(run);
    const dmg = KITE_DMG * d * augmentPowerAt(aug.kite);
    run.kiteCool.forEach((c, i) => {
      run.kiteCool[i] = c - DT;
      if (run.kiteCool[i]! <= 0) run.kiteCool[i] = fireFrom(run, spots[i]!, KITE_REACH, dmg, 'kite') ? 1 / KITE_RATE : 0;
    });
  }

  if (aug.thorns) {
    const dps = THORN_DPS * d * augmentPowerAt(aug.thorns);
    for (const s of run.shades) if (Math.hypot(s.x, s.y) - s.r <= THORN_R) hit(run, s, dps * DT, 'thorns', false, true);
  }

  if (aug.halo) {
    const orbs = haloSpots(run);
    const dps = HALO_DPS * d * augmentPowerAt(aug.halo);
    for (const s of run.shades) {
      let n = 0;
      for (const o of orbs) if (Math.hypot(s.x - o.x, s.y - o.y) <= HALO_ORB + s.r) n++;
      if (n) {
        hit(run, s, n * dps * DT, 'halo', false, true);
        s.hitAgo = 0;
      }
    }
  }

  if (aug.mines) {
    const spots = mineSpots(run);
    const dmg = MINE_DMG * d * augmentPowerAt(aug.mines);
    run.mines.forEach((armed, i) => {
      if (!armed) return;
      const m = spots[i]!;
      if (run.shades.some((s) => s.hp > 0 && Math.hypot(s.x - m.x, s.y - m.y) <= MINE_TOUCH + s.r)) {
        run.mines[i] = false;
        blastAt(run, m.x, m.y, MINE_BLAST, dmg, 'mine');
      }
    });
    const empty = run.mines.indexOf(false);
    if (empty >= 0) {
      run.mineCool -= DT;
      if (run.mineCool <= 0) {
        run.mines[empty] = true;
        run.mineCool = MINE_EVERY;
      }
    } else run.mineCool = MINE_EVERY;
  }

  if (aug.mortar) {
    run.mortarCool -= DT;
    if (run.mortarCool <= 0) {
      let best: Shade | null = null;
      let most = -1;
      for (const s of run.shades) {
        if (s.hp <= 0 || Math.hypot(s.x, s.y) > MORTAR_REACH) continue;
        let n = 0;
        for (const o of run.shades) if (Math.hypot(o.x - s.x, o.y - s.y) <= MORTAR_BLAST) n++;
        if (n > most) {
          most = n;
          best = s;
        }
      }
      if (best) {
        run.shells.push({ x: best.x, y: best.y, left: MORTAR_FLIGHT, dmg: MORTAR_DMG * d * augmentPowerAt(aug.mortar) });
        run.events.push({ type: 'lob', x: best.x, y: best.y });
        run.mortarCool = mortarEveryAt(aug.mortar);
      } else run.mortarCool = 0;
    }
  }
  if (run.shells.length) {
    const flying: Shell[] = [];
    for (const sh of run.shells) {
      sh.left -= DT;
      if (sh.left <= 0) blastAt(run, sh.x, sh.y, MORTAR_BLAST, sh.dmg, 'mortar');
      else flying.push(sh);
    }
    run.shells = flying;
  }

  if (aug.spire) {
    run.spireCool -= DT;
    if (run.spireCool <= 0) {
      let far: Shade | null = null;
      let farD = -1;
      for (const s of run.shades) {
        const dd = Math.hypot(s.x, s.y) - s.r;
        if (s.hp > 0 && dd <= SPIRE_REACH && dd > farD) {
          farD = dd;
          far = s;
        }
      }
      if (far) {
        chain(run, 0, -22, far, SPIRE_DMG * d * augmentPowerAt(aug.spire), spireJumpsAt(aug.spire), false);
        run.spireCool = spireEveryAt(aug.spire);
      } else run.spireCool = 0;
    }
  }

  if (run.wall > 0) {
    // The wall's spikes cut the shades held against it.
    const dps = WALL_DPS * d * augmentPowerAt(aug.seawall);
    for (const s of run.shades) if (s.hp > 0 && Math.abs(Math.hypot(s.x, s.y) - (WALL_R + s.r)) < 3) hit(run, s, dps * DT, 'wall', false, true);
  } else if (run.wallMax > 0) {
    run.wallBack -= DT;
    if (run.wallBack <= 0) {
      run.wall = run.wallMax;
      run.events.push({ type: 'wall', up: true });
    }
  }
}

/* ---------------------------------------------------------------------------------- */
/* The clock                                                                           */
/* ---------------------------------------------------------------------------------- */

/** Moves the run on by one tick. */
export function tick(run: Run) {
  if (run.over) return;
  const st = run.stats;
  run.t += DT;
  run.waveT += DT;

  // The wave: send shades when they're due, then the next wave once this one's cleared.
  while (run.queue.length && run.queue[0]!.at <= run.waveT) spawn(run, run.queue.shift()!.kind);
  const cleared = !run.queue.length && !run.shades.length;
  if (run.pause > 0) {
    run.pause -= DT;
    if (run.pause <= 0) startWave(run, run.stage + 1);
  } else if (lastStage(run)) {
    // A level's last wave has no time limit: clear it to win.
    if (cleared) {
      run.over = true;
      run.won = true;
      run.stars = starsFor(run.hp / st.maxHp);
      run.events.push({ type: 'won', stars: run.stars });
      return;
    }
  } else if (cleared || run.waveT >= WAVE_SECS) {
    if (st.tribute > 0) {
      const tribute = st.tribute * run.wave;
      run.sparks += tribute;
      run.events.push({ type: 'tribute', sparks: tribute });
    }
    if (cleared) run.pause = BREAK_SECS;
    else startWave(run, run.stage + 1);
  }

  // The beacon heals, charges its abilities and fires.
  run.hp = Math.min(st.maxHp, run.hp + st.regen * DT);
  for (const a of run.abilities) a.cool = Math.max(0, a.cool - DT);
  for (let i = 0; i < run.abilities.length; i++) if (run.abilities[i]!.cool <= 0 && wouldHelp(run, run.abilities[i]!.id)) useAbility(run, i);
  run.frozen = Math.max(0, run.frozen - DT);
  run.ward = Math.max(0, run.ward - DT);
  run.surge = Math.max(0, run.surge - DT);
  run.fireCool -= DT;
  if (run.fireCool <= 0) {
    const surging = run.surge > 0;
    const aims = targets(run, st.bolts + (surging ? 1 : 0));
    if (aims.length) {
      run.fireCool += 1 / (st.fireRate * (surging ? 2.5 : 1));
      for (const s of aims) if (s.hp > 0) shoot(run, s);
    } else run.fireCool = 0;
  }

  // Bolts fly, steering toward their shade while it's there, and hit the first they touch.
  const byId = new Map(run.shades.map((s) => [s.id, s]));
  const flying: Bolt[] = [];
  for (const b of run.bolts) {
    const target = byId.get(b.target);
    if (target && target.hp > 0) {
      const a = Math.atan2(target.y - b.y, target.x - b.x);
      b.vx = Math.cos(a) * BOLT_SPEED;
      b.vy = Math.sin(a) * BOLT_SPEED;
    }
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    b.life += DT;
    let landed = false;
    for (const s of run.shades) {
      if (s.hp > 0 && Math.hypot(s.x - b.x, s.y - b.y) <= s.r + 5) {
        hit(run, s, b.dmg, 'bolt', b.crit);
        if (b.kind === 'ember') {
          s.burn = BURN_SECS;
          s.burnDps = Math.min((s.burnDps ?? 0) + b.dmg * st.emberBurn, b.dmg * st.emberBurn * BURN_STACKS);
        } else if (b.kind === 'frost') {
          s.slow = FROST_SECS;
          s.slowBy = st.frostSlow;
        }
        landed = true;
        break;
      }
    }
    if (!landed && b.life < 1.4 && Math.abs(b.x) < SPAWN_R + 80 && Math.abs(b.y) < SPAWN_R + 80) flying.push(b);
  }
  run.bolts = flying;

  augmentsAct(run);

  // Burns.
  for (const s of run.shades) {
    if (s.burn && s.burn > 0) {
      s.burn -= DT;
      hit(run, s, (s.burnDps ?? 0) * DT, 'burn', false, true);
      if (s.burn <= 0) s.burnDps = 0;
    }
    if (s.slow && s.slow > 0) s.slow -= DT;
  }
  removeDead(run);

  // Shades come in and bite; spitters and wardens stop; the Maw spills swarms. Tide freezes them all.
  // While the seawall stands, shades outside it stop at it and bite it instead.
  let hurt = 0;
  let wallHurt = 0;
  const frozen = run.frozen > 0;
  const wallUp = run.wall > 0;
  const onlyWardens = !run.queue.length && run.shades.every((s) => s.kind === 'warden');
  const spills: Shade[] = [];
  for (const s of run.shades) {
    s.hitAgo += DT;
    if (frozen) continue;
    const d = Math.hypot(s.x, s.y);
    let stopAt = s.kind === 'spitter' ? SPIT_RANGE : s.kind === 'warden' && !onlyWardens ? WARD_STOP : TOWER_R + s.r;
    const held = wallUp && d >= WALL_R && stopAt < WALL_R + s.r;
    if (held) stopAt = WALL_R + s.r;
    if (s.kind === 'maw') {
      s.spill = (s.spill ?? 4) - DT;
      if (s.spill <= 0) {
        s.spill = 5;
        spills.push(s);
      }
    }
    if (d > stopAt) {
      let speed = s.speed;
      if (s.slow && s.slow > 0) speed *= 1 - (s.slowBy ?? 0);
      const step = Math.min(speed * DT, d - stopAt);
      s.x -= (s.x / d) * step;
      s.y -= (s.y / d) * step;
    } else if (s.kind !== 'warden' || onlyWardens) {
      s.cool -= DT;
      if (s.cool <= 0) {
        if (s.kind === 'spitter') {
          s.cool = 2;
          run.spits.push({ x: s.x, y: s.y, vx: (-s.x / d) * SPIT_SPEED, vy: (-s.y / d) * SPIT_SPEED, dmg: s.dmg });
        } else {
          s.cool = 1;
          if (held) wallHurt += s.dmg;
          else hurt += s.dmg;
        }
      }
    }
  }
  for (const m of spills) for (let i = 0; i < 3; i++) spawn(run, 'swarm', m);
  if (wallHurt > 0) {
    run.wall -= wallHurt;
    if (run.wall <= 0) {
      run.wall = 0;
      run.wallBack = wallRebuildAt(st.augments.seawall);
      run.events.push({ type: 'wall', up: false });
    }
  }
  const landing: Spit[] = [];
  for (const p of run.spits) {
    if (!frozen) {
      p.x += p.vx * DT;
      p.y += p.vy * DT;
    }
    if (Math.hypot(p.x, p.y) <= TOWER_R) hurt += p.dmg;
    else landing.push(p);
  }
  run.spits = landing;
  removeDead(run);

  if (hurt > 0) {
    if (run.ward > 0) run.events.push({ type: 'blocked' });
    else {
      const dmg = hurt * (1 - st.armor);
      run.hp -= dmg;
      run.events.push({ type: 'hurt', dmg });
      if (run.hp <= 0) {
        run.hp = 0;
        run.over = true;
        run.events.push({ type: 'over' });
      }
    }
  }
}

/** Moves the run on by `seconds` of game time, in whole ticks; returns the ticks taken. */
export function step(run: Run, seconds: number, carry = { left: 0 }): number {
  carry.left += seconds;
  let n = 0;
  while (carry.left >= DT && !run.over && n < 240) {
    tick(run);
    carry.left -= DT;
    n++;
  }
  if (run.over) carry.left = 0;
  return n;
}

/** The sparks a run banks: every whole one it earned. */
export const sparksOf = (run: Run) => Math.floor(run.sparks);

/* ---------------------------------------------------------------------------------- */
/* Numbers                                                                             */
/* ---------------------------------------------------------------------------------- */

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

/** A number short enough for a button: 950, 12.4K, 3.1M. */
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (Math.abs(n) < 1000) return String(Math.floor(n));
  let u = 0;
  let v = n;
  while (Math.abs(v) >= 1000 && u < UNITS.length - 1) {
    v /= 1000;
    u++;
  }
  return `${v >= 100 ? Math.floor(v) : (Math.floor(v * 10) / 10).toString()}${UNITS[u]}`;
}

/* ---------------------------------------------------------------------------------- */
/* Playing with no one watching, for tests and tuning                                 */
/* ---------------------------------------------------------------------------------- */

/** Plays a whole run with no one watching. */
export function autoplay(levels: Levels, seed: number, maxSeconds = 3600, opts: RunOptions = {}): Run {
  const run = newRun(levels, seed, opts);
  while (!run.over && run.t < maxSeconds) {
    run.events.length = 0;
    tick(run);
  }
  return run;
}

/** Buys the cheapest upgrade it can until it can't; returns what's left. */
export function buyCheapest(levels: Levels, sparks: number, bestWave: number): number {
  for (;;) {
    let pick: UpgradeId | null = null;
    let price = Infinity;
    for (const id of UPGRADE_IDS) {
      const c = costOf(id, levels[id]);
      if (c !== null && c <= sparks && c < price && isUnlocked(id, bestWave)) {
        pick = id;
        price = c;
      }
    }
    if (!pick) return sparks;
    levels[pick]++;
    sparks -= price;
  }
}

/** Extra sparks for every wave a run reaches past your best before it: 5 × each new wave. */
export function recordBonus(bestBefore: number, reached: number): number {
  let bonus = 0;
  for (let w = bestBefore + 1; w <= reached; w++) bonus += 5 * w;
  return bonus;
}
