/**
 * Beacon's rules: a lighthouse on a rock in a storm. Shades come out of the dark from
 * every side; the light shoots bolts at the nearest ones, each one it puts out drops
 * sparks, and when the shades put the light out the run is over. Sparks are only spent
 * between runs, in the workshop, on upgrades that last; then the light is lit again,
 * stronger.
 *
 * No React and no page: the run is a plain object that `step` moves on in fixed ticks
 * (`DT`), from a seed, so the same seed, upgrades and Flare taps always play the same.
 * The world is a square 1000 units across with the beacon at (0, 0).
 */

/** Half the world's width: the board shows -ARENA to ARENA both ways. */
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
  power: { id: 'power', branch: 'attack', name: 'Power', blurb: 'Each bolt hits harder.', max: 150, cost: 6, growth: 1.2, unlock: 0, effect: (l) => `${fmt(damageAt(l))} damage` },
  speed: { id: 'speed', branch: 'attack', name: 'Speed', blurb: 'The light fires more often.', max: 30, cost: 8, growth: 1.24, unlock: 0, effect: (l) => `${one(fireRateAt(l))} bolts a second` },
  reach: { id: 'reach', branch: 'attack', name: 'Reach', blurb: 'The light reaches further into the dark.', max: 25, cost: 10, growth: 1.25, unlock: 0, effect: (l) => `reaches ${170 + 8 * l}` },
  crit: { id: 'crit', branch: 'attack', name: 'Glint', blurb: 'A chance for a bolt to do triple damage.', max: 15, cost: 40, growth: 1.3, unlock: 4, effect: (l) => `${pct(0.04 * l)} chance` },
  split: { id: 'split', branch: 'attack', name: 'Prism', blurb: 'More bolts at once, each at a different shade.', max: 4, cost: 150, growth: 4, unlock: 8, effect: (l) => `${1 + l} bolt${l ? 's' : ''} at a time` },
  walls: { id: 'walls', branch: 'defense', name: 'Stone', blurb: 'The beacon can take more before it goes dark.', max: 150, cost: 6, growth: 1.2, unlock: 0, effect: (l) => `${fmt(maxHpAt(l))} health` },
  mend: { id: 'mend', branch: 'defense', name: 'Mend', blurb: 'The beacon heals itself as it burns.', max: 25, cost: 12, growth: 1.27, unlock: 0, effect: (l) => `${one(0.1 * l)}% health a second` },
  shell: { id: 'shell', branch: 'defense', name: 'Shell', blurb: 'Every hit on the beacon does less.', max: 30, cost: 25, growth: 1.28, unlock: 3, effect: (l) => `${pct(armorAt(l))} less damage` },
  flare: { id: 'flare', branch: 'defense', name: 'Flare', blurb: 'Your Flare blast charges faster and reaches further.', max: 20, cost: 30, growth: 1.35, unlock: 2, effect: (l) => `every ${one(flareEveryAt(l))}s, ${flareRadiusAt(l)} wide` },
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
export const flareEveryAt = (l: number) => 25 * Math.pow(0.94, l);
export const flareRadiusAt = (l: number) => 160 + 6 * l;

export interface Stats {
  damage: number;
  /** Shots a second. */
  fireRate: number;
  range: number;
  bolts: number;
  crit: number;
  maxHp: number;
  /** Health a second. */
  regen: number;
  /** The share of each hit taken off. */
  armor: number;
  flareEvery: number;
  flareRadius: number;
  /** Flare damage, as times a bolt's. */
  flarePower: number;
  bounty: number;
  tribute: number;
  luck: number;
}

export function statsFor(levels: Levels): Stats {
  const maxHp = maxHpAt(levels.walls);
  return {
    damage: damageAt(levels.power),
    fireRate: fireRateAt(levels.speed),
    range: 170 + 8 * levels.reach,
    bolts: 1 + levels.split,
    crit: 0.04 * levels.crit,
    maxHp,
    regen: maxHp * 0.001 * levels.mend,
    armor: armorAt(levels.shell),
    flareEvery: flareEveryAt(levels.flare),
    flareRadius: flareRadiusAt(levels.flare),
    flarePower: 5 * (1 + 0.15 * levels.flare),
    bounty: 1 + 0.1 * levels.bounty,
    tribute: levels.tribute / 2,
    luck: 0.03 * levels.luck,
  };
}

/* ---------------------------------------------------------------------------------- */
/* Shades                                                                              */
/* ---------------------------------------------------------------------------------- */

export const KINDS = ['wisp', 'dart', 'brute', 'spitter', 'swarm', 'boss'] as const;
export type Kind = (typeof KINDS)[number];

export interface KindInfo {
  name: string;
  hp: number;
  speed: number;
  dmg: number;
  sparks: number;
  r: number;
  /** The first wave it comes in. */
  from: number;
}

export const KIND_INFO: Record<Kind, KindInfo> = {
  wisp: { name: 'Wisp', hp: 12, speed: 62, dmg: 6, sparks: 1, r: 11, from: 1 },
  dart: { name: 'Dart', hp: 6, speed: 115, dmg: 4, sparks: 1, r: 8, from: 3 },
  brute: { name: 'Brute', hp: 70, speed: 30, dmg: 18, sparks: 5, r: 18, from: 5 },
  spitter: { name: 'Spitter', hp: 22, speed: 45, dmg: 6, sparks: 3, r: 12, from: 7 },
  swarm: { name: 'Swarm', hp: 3, speed: 85, dmg: 2, sparks: 0.5, r: 6, from: 9 },
  boss: { name: 'Leviathan', hp: 600, speed: 20, dmg: 45, sparks: 60, r: 32, from: 10 },
};

/** Spitters stop this far out and spit from there. */
export const SPIT_RANGE = 210;

/** How much tougher a wave's shades are than the first wave's. */
export const hpScale = (wave: number) => Math.pow(1.15, wave - 1) * (1 + 0.05 * (wave - 1));
export const dmgScale = (wave: number) => Math.pow(1.09, wave - 1);
export const sparkScale = (wave: number) => 1 + 0.06 * (wave - 1);
export const isBossWave = (wave: number) => wave % 10 === 0;

/** The shades a wave sends, in order. */
export function waveRoster(wave: number, rng: () => number): Kind[] {
  const count = Math.min(70, 6 + 2 * wave);
  const out: Kind[] = [];
  const pick = (): Kind => {
    const r = rng();
    if (wave >= KIND_INFO.swarm.from && r < 0.12) return 'swarm';
    if (wave >= KIND_INFO.spitter.from && r < 0.24) return 'spitter';
    if (wave >= KIND_INFO.brute.from && r < 0.36) return 'brute';
    if (wave >= KIND_INFO.dart.from && r < 0.56) return 'dart';
    return 'wisp';
  };
  while (out.length < count) {
    const k = pick();
    if (k === 'swarm') for (let i = 0; i < 5; i++) out.push('swarm');
    else out.push(k);
  }
  if (isBossWave(wave)) out.splice(Math.floor(out.length / 2), 0, 'boss');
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
  /** Seconds since a bolt last hit it, for the flash. */
  hitAgo: number;
}

export interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  crit: boolean;
  target: number;
  life: number;
}

export interface Spit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
}

export type BeaconEvent =
  | { type: 'shot'; angle: number }
  | { type: 'hit'; x: number; y: number; dmg: number; crit: boolean }
  | { type: 'kill'; x: number; y: number; kind: Kind; sparks: number; lucky: boolean }
  | { type: 'hurt'; dmg: number }
  | { type: 'wave'; wave: number; boss: boolean }
  | { type: 'tribute'; sparks: number }
  | { type: 'flare'; radius: number; hits: number }
  | { type: 'over' };

export interface Run {
  seed: number;
  rng: () => number;
  stats: Stats;
  /** Seconds since the run started (game time). */
  t: number;
  wave: number;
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
  /** Seconds until Flare is ready (0: ready). */
  flareCool: number;
  /** Sparks earned this run, fractions and all. */
  sparks: number;
  kills: number;
  over: boolean;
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

export function newRun(levels: Levels, seed: number): Run {
  const stats = statsFor(levels);
  const run: Run = {
    seed,
    rng: makeRng(seed),
    stats,
    t: 0,
    wave: 0,
    waveT: 0,
    queue: [],
    pause: 0,
    shades: [],
    bolts: [],
    spits: [],
    hp: stats.maxHp,
    fireCool: 0.5,
    flareCool: stats.flareEvery * 0.5,
    sparks: 0,
    kills: 0,
    over: false,
    nextId: 1,
    events: [],
  };
  startWave(run, 1);
  run.events.length = 0;
  return run;
}

function startWave(run: Run, wave: number) {
  run.wave = wave;
  run.waveT = 0;
  run.pause = 0;
  const roster = waveRoster(wave, run.rng);
  run.queue = roster.map((kind, i) => ({ at: 0.6 + (SPAWN_SECS * i) / roster.length, kind }));
  run.events.push({ type: 'wave', wave, boss: isBossWave(wave) });
}

function spawn(run: Run, kind: Kind) {
  const info = KIND_INFO[kind];
  const a = run.rng() * Math.PI * 2;
  const r = SPAWN_R + run.rng() * 40;
  const hp = info.hp * hpScale(run.wave);
  run.shades.push({
    id: run.nextId++,
    kind,
    x: Math.cos(a) * r,
    y: Math.sin(a) * r,
    hp,
    maxHp: hp,
    speed: info.speed * (0.9 + run.rng() * 0.2),
    dmg: info.dmg * dmgScale(run.wave),
    sparks: info.sparks * sparkScale(run.wave),
    r: info.r,
    cool: kind === 'spitter' ? 0.8 : 0,
    hitAgo: 9,
  });
}

/** Whether Flare can be set off now. */
export const flareReady = (run: Run) => !run.over && run.flareCool <= 0;

/** How charged Flare is, 0 to 1. */
export const flareCharge = (run: Run) => Math.max(0, Math.min(1, 1 - run.flareCool / run.stats.flareEvery));

/** Set off Flare: a blast of light that hits every shade near the beacon. */
export function flare(run: Run): boolean {
  if (!flareReady(run)) return false;
  const { flareRadius, flarePower, damage } = run.stats;
  let hits = 0;
  for (const s of run.shades) {
    if (Math.hypot(s.x, s.y) - s.r <= flareRadius) {
      hurtShade(run, s, damage * flarePower, false);
      hits++;
    }
  }
  run.spits.length = 0;
  run.flareCool = run.stats.flareEvery;
  run.events.push({ type: 'flare', radius: flareRadius, hits });
  removeDead(run);
  return true;
}

function hurtShade(run: Run, s: Shade, dmg: number, crit: boolean) {
  s.hp -= dmg;
  s.hitAgo = 0;
  run.events.push({ type: 'hit', x: s.x, y: s.y, dmg, crit });
}

function removeDead(run: Run) {
  if (!run.shades.some((s) => s.hp <= 0)) return;
  const alive: Shade[] = [];
  for (const s of run.shades) {
    if (s.hp > 0) {
      alive.push(s);
      continue;
    }
    const lucky = run.rng() < run.stats.luck;
    const sparks = s.sparks * run.stats.bounty * (lucky ? 2 : 1);
    run.sparks += sparks;
    run.kills++;
    run.events.push({ type: 'kill', x: s.x, y: s.y, kind: s.kind, sparks, lucky });
  }
  run.shades = alive;
}

/** The shades a volley aims at: the nearest ones in reach, one bolt each. */
function targets(run: Run): Shade[] {
  const { range, bolts } = run.stats;
  const inReach = run.shades.filter((s) => Math.hypot(s.x, s.y) - s.r <= range);
  inReach.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  return inReach.slice(0, bolts);
}

/** Moves the run on by one tick. */
export function tick(run: Run) {
  if (run.over) return;
  const st = run.stats;
  run.t += DT;
  run.waveT += DT;

  // The wave: send shades when they're due, then the next wave once this one's cleared.
  while (run.queue.length && run.queue[0]!.at <= run.waveT) spawn(run, run.queue.shift()!.kind);
  if (run.pause > 0) {
    run.pause -= DT;
    if (run.pause <= 0) startWave(run, run.wave + 1);
  } else if ((!run.queue.length && !run.shades.length) || run.waveT >= WAVE_SECS) {
    const cleared = !run.queue.length && !run.shades.length;
    if (st.tribute > 0) {
      const tribute = st.tribute * run.wave;
      run.sparks += tribute;
      run.events.push({ type: 'tribute', sparks: tribute });
    }
    if (cleared) run.pause = BREAK_SECS;
    else startWave(run, run.wave + 1);
  }

  // The beacon heals, charges Flare and fires.
  run.hp = Math.min(st.maxHp, run.hp + st.regen * DT);
  run.flareCool = Math.max(0, run.flareCool - DT);
  run.fireCool -= DT;
  if (run.fireCool <= 0) {
    const aims = targets(run);
    if (aims.length) {
      run.fireCool += 1 / st.fireRate;
      for (const s of aims) {
        const a = Math.atan2(s.y, s.x);
        const crit = run.rng() < st.crit;
        run.bolts.push({ x: Math.cos(a) * 26, y: Math.sin(a) * 26, vx: Math.cos(a) * BOLT_SPEED, vy: Math.sin(a) * BOLT_SPEED, dmg: st.damage * (crit ? 3 : 1), crit, target: s.id, life: 0 });
        run.events.push({ type: 'shot', angle: a });
      }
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
    let hit = false;
    for (const s of run.shades) {
      if (s.hp > 0 && Math.hypot(s.x - b.x, s.y - b.y) <= s.r + 5) {
        hurtShade(run, s, b.dmg, b.crit);
        hit = true;
        break;
      }
    }
    if (!hit && b.life < 1.4 && Math.abs(b.x) < SPAWN_R + 80 && Math.abs(b.y) < SPAWN_R + 80) flying.push(b);
  }
  run.bolts = flying;
  removeDead(run);

  // Shades come in and bite; spitters stop and spit.
  let hurt = 0;
  for (const s of run.shades) {
    s.hitAgo += DT;
    const d = Math.hypot(s.x, s.y);
    const stopAt = s.kind === 'spitter' ? SPIT_RANGE : TOWER_R + s.r;
    if (d > stopAt) {
      const step = Math.min(s.speed * DT, d - stopAt);
      s.x -= (s.x / d) * step;
      s.y -= (s.y / d) * step;
    } else {
      s.cool -= DT;
      if (s.cool <= 0) {
        if (s.kind === 'spitter') {
          s.cool = 2;
          run.spits.push({ x: s.x, y: s.y, vx: (-s.x / d) * SPIT_SPEED, vy: (-s.y / d) * SPIT_SPEED, dmg: s.dmg });
        } else {
          s.cool = 1;
          hurt += s.dmg;
        }
      }
    }
  }
  const landing: Spit[] = [];
  for (const p of run.spits) {
    p.x += p.vx * DT;
    p.y += p.vy * DT;
    if (Math.hypot(p.x, p.y) <= TOWER_R) hurt += p.dmg;
    else landing.push(p);
  }
  run.spits = landing;

  if (hurt > 0) {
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
/* A computer player, for tests and tuning                                             */
/* ---------------------------------------------------------------------------------- */

/** Plays a whole run with no one watching, setting off Flare when it's ready and shades are close. */
export function autoplay(levels: Levels, seed: number, maxSeconds = 3600): Run {
  const run = newRun(levels, seed);
  while (!run.over && run.t < maxSeconds) {
    run.events.length = 0;
    if (flareReady(run) && run.shades.some((s) => Math.hypot(s.x, s.y) < run.stats.flareRadius * 0.7)) flare(run);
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
