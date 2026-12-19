/**
 * Beacon's gear: what you can buy in the Armory and take into a run.
 *
 * - A **lens** is how the light shoots: homing bolts, chain lightning, a piercing lance,
 *   burning embers or slowing frost. One at a time.
 * - An **ability** is a big move the light makes on its own when it would help: Flare,
 *   Storm, Tide, Ward, Surge or Kindle. Two slots, and a third to buy.
 * - An **augment** adds a defense that fights by itself: sentry towers, a ring of
 *   thorns, orbs circling the rock, a kite that shoots far out, a seawall, sea mines, a
 *   mortar, a lightning spire. One slot, and two more to buy.
 *
 * Each piece is bought once and then levelled up. Pieces open as you clear campaign
 * levels, or reach far enough in Endless. Shades differ (armored Husks, Wardens that
 * shield, Splitters that burst), so different gear suits different levels.
 *
 * No React and no page: plain data and small helpers, used by the rules and the pages.
 */

export const LENS_IDS = ['bolt', 'chain', 'frost', 'ember', 'lance'] as const;
export const ABILITY_IDS = ['flare', 'storm', 'tide', 'ward', 'surge', 'kindle'] as const;
export const AUGMENT_IDS = ['sentry', 'thorns', 'halo', 'kite', 'seawall', 'mines', 'mortar', 'spire'] as const;
export type LensId = (typeof LENS_IDS)[number];
export type AbilityId = (typeof ABILITY_IDS)[number];
export type AugmentId = (typeof AUGMENT_IDS)[number];
export type GearId = LensId | AbilityId | AugmentId;
export type GearKind = 'lens' | 'ability' | 'augment';
export const GEAR_IDS: GearId[] = [...LENS_IDS, ...ABILITY_IDS, ...AUGMENT_IDS];

/** Each piece's level: 0 until it's bought, then 1 up to its top level. */
export type GearLevels = Record<GearId, number>;

export interface Opens {
  /** Clear this many campaign levels… */
  level: number;
  /** …or reach this wave in Endless. */
  wave: number;
}

export interface GearInfo {
  id: GearId;
  kind: GearKind;
  name: string;
  blurb: string;
  /** What it's good against, in a few words. */
  good: string;
  /** The price to buy it (0: you start with it). */
  price: number;
  /** The price of level 2; each level after costs `growth` times more. */
  cost: number;
  growth: number;
  max: number;
  opens: Opens;
  /** What it does at a level, in a few words. */
  effect: (level: number) => string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const one = (n: number) => (Math.round(n * 10) / 10).toString();

/* ---------------------------------------------------------------------------------- */
/* What each piece does, by level                                                      */
/* ---------------------------------------------------------------------------------- */

export interface LensInfo {
  /** Damage, as times a plain bolt's. */
  dmg: number;
  /** Shots a second, as times a plain bolt's. */
  rate: number;
}

/** A lens's damage and rate at a level (1 and up). */
export function lensAt(id: LensId, level: number): LensInfo {
  const up = 1 + 0.08 * Math.max(0, level - 1);
  const base: Record<LensId, LensInfo> = {
    bolt: { dmg: 1, rate: 1 },
    chain: { dmg: 0.6, rate: 0.85 },
    frost: { dmg: 0.9, rate: 1 },
    ember: { dmg: 0.7, rate: 1 },
    lance: { dmg: 1.7, rate: 0.55 },
  };
  return { dmg: base[id].dmg * up, rate: base[id].rate };
}

/** How many shades chain lightning jumps to after the first. */
export const chainJumpsAt = (level: number) => 2 + Math.floor((Math.max(1, level) - 1) / 3);
/** How far a chain jumps. */
export const CHAIN_REACH = 120;
/** Each jump does this share of the one before. */
export const CHAIN_FALLOFF = 0.7;
/** How much frost slows a shade, and for how long. */
export const frostSlowAt = (level: number) => Math.min(0.65, 0.4 + 0.03 * (Math.max(1, level) - 1));
export const FROST_SECS = 2;
/** Embers burn this share of their hit every second, for BURN_SECS; burns stack up to BURN_STACKS deep. */
export const emberBurnAt = (level: number) => 0.8 + 0.06 * (Math.max(1, level) - 1);
export const BURN_STACKS = 3;
export const BURN_SECS = 3;

/** Seconds between uses, at level 1. */
export const ABILITY_EVERY: Record<AbilityId, number> = { flare: 25, storm: 32, tide: 36, ward: 40, surge: 30, kindle: 45 };

/** How much faster an ability charges at a level (and with Focus): times its base wait. */
export const abilityWaitAt = (level: number, focus: number) => Math.pow(0.96, Math.max(0, level - 1)) * Math.pow(0.96, focus);
/** How much stronger an ability is at a level (and with Focus). */
export const abilityPowerAt = (level: number, focus: number) => 1 + 0.12 * Math.max(0, level - 1) + 0.05 * focus;

export const flareRadiusAt = (level: number) => 160 + 8 * (Math.max(1, level) - 1);
export const stormStrikesAt = (level: number) => 3 + Math.floor((Math.max(1, level) - 1) / 2);
export const tideSecsAt = (level: number) => 2.5 + 0.3 * (Math.max(1, level) - 1);
export const wardSecsAt = (level: number) => 5 + 0.5 * (Math.max(1, level) - 1);
export const surgeSecsAt = (level: number) => 5 + 0.5 * (Math.max(1, level) - 1);
export const kindleHealAt = (level: number) => Math.min(1, 0.3 + 0.03 * (Math.max(1, level) - 1));

/* Augments. Damage is as times a plain bolt's (the Power upgrade), and grows with level. */

/** How much stronger an augment is at a level. */
export const augmentPowerAt = (level: number) => 1 + 0.15 * Math.max(0, level - 1);

/** Sentries: small towers on the rocks round the beacon, each shooting the nearest shade in its reach. */
export const sentryCountAt = (level: number) => 2 + Math.floor((Math.max(1, level) - 1) / 3);
export const SENTRY_R = 74;
export const SENTRY_REACH = 190;
export const SENTRY_RATE = 1.1;
export const SENTRY_DMG = 0.45;

/** Thorn Reef: shades this close to the beacon's middle are cut, every second. */
export const THORN_R = 78;
export const THORN_DPS = 1.6;

/** Halo: orbs circling the rock, burning what they touch. */
export const haloCountAt = (level: number) => 3 + Math.floor((Math.max(1, level) - 1) / 3);
export const HALO_R = 82;
export const HALO_SPIN = 1.4;
export const HALO_ORB = 14;
export const HALO_DPS = 4.5;

/** Kite: a lantern kite (or more) circling far out, shooting shades near it. */
export const kiteCountAt = (level: number) => 1 + Math.floor((Math.max(1, level) - 1) / 4);
export const KITE_R = 285;
export const KITE_SPIN = 0.45;
export const KITE_REACH = 200;
export const KITE_RATE = 1.4;
export const KITE_DMG = 0.7;

/** Seawall: a ring of stone that holds shades back until they break it; it builds itself again. */
export const WALL_R = 150;
/** Its health, as a share of the beacon's. */
export const wallHpAt = (level: number) => 0.6 * augmentPowerAt(level);
/** Shades held at the wall are cut by its spikes, every second. */
export const WALL_DPS = 1.2;
export const wallRebuildAt = (level: number) => Math.max(3, 8 - 0.5 * (Math.max(1, level) - 1));

/** Sea Mines: a ring of mines that burst when a shade touches one, armor and all. */
export const mineCountAt = (level: number) => 4 + Math.floor((Math.max(1, level) - 1) / 2);
export const MINE_RING = 205;
export const MINE_TOUCH = 26;
export const MINE_BLAST = 65;
export const MINE_DMG = 4.5;
/** Seconds to lay a new mine where one went off. */
export const MINE_EVERY = 1.6;

/** Mortar: lobs a shell into the thickest crowd, armor and all. */
export const mortarEveryAt = (level: number) => 3.2 * Math.pow(0.95, Math.max(0, level - 1));
export const MORTAR_FLIGHT = 0.9;
export const MORTAR_BLAST = 65;
export const MORTAR_DMG = 3;
export const MORTAR_REACH = 460;

/** Storm Spire: lightning at the furthest shade it can see, leaping on to others. */
export const spireEveryAt = (level: number) => 2.4 * Math.pow(0.95, Math.max(0, level - 1));
export const spireJumpsAt = (level: number) => 3 + Math.floor((Math.max(1, level) - 1) / 3);
export const SPIRE_REACH = 480;
export const SPIRE_DMG = 2.4;

/* ---------------------------------------------------------------------------------- */
/* The Armory                                                                          */
/* ---------------------------------------------------------------------------------- */

const lens = (id: LensId, name: string, blurb: string, good: string, price: number, opens: Opens, effect: (l: number) => string): GearInfo => ({
  id,
  kind: 'lens',
  name,
  blurb,
  good,
  price,
  cost: Math.max(25, Math.round(price * 0.5)),
  growth: 1.45,
  max: 10,
  opens,
  effect,
});
const ability = (id: AbilityId, name: string, blurb: string, good: string, price: number, opens: Opens, effect: (l: number) => string): GearInfo => ({
  id,
  kind: 'ability',
  name,
  blurb,
  good,
  price,
  cost: Math.max(30, Math.round(price * 0.5)),
  growth: 1.45,
  max: 10,
  opens,
  effect: (l) => `every ${one(ABILITY_EVERY[id] * abilityWaitAt(l, 0))}s, ${effect(l)}`,
});
const augment = (id: AugmentId, name: string, blurb: string, good: string, price: number, opens: Opens, effect: (l: number) => string): GearInfo => ({
  id,
  kind: 'augment',
  name,
  blurb,
  good,
  price,
  cost: Math.max(30, Math.round(price * 0.5)),
  growth: 1.45,
  max: 10,
  opens,
  effect,
});

const augDmg = (l: number, base: number) => pct(base * augmentPowerAt(l));

const dmgUp = (l: number) => pct(lensAt('bolt', l).dmg);

export const GEAR: Record<GearId, GearInfo> = {
  bolt: lens('bolt', 'Bolt', 'Homing bolts of light, one shade each.', 'Steady against anything', 0, { level: 0, wave: 0 }, (l) => `${dmgUp(l)} damage`),
  chain: lens('chain', 'Chain Lightning', 'Lightning that leaps from shade to shade.', 'Packs of darts and swarms', 60, { level: 2, wave: 6 }, (l) => `${pct(lensAt('chain', l).dmg)} damage, jumps ${chainJumpsAt(l)}`),
  frost: lens('frost', 'Frost', 'Cold bolts that slow what they hit.', 'Fast shades and brutes', 120, { level: 4, wave: 9 }, (l) => `${pct(lensAt('frost', l).dmg)} damage, ${pct(frostSlowAt(l))} slower`),
  ember: lens('ember', 'Ember', 'Bolts that set shades burning. Burns go through armor.', 'Husks and tough shades', 250, { level: 7, wave: 12 }, (l) => `${pct(lensAt('ember', l).dmg)} hit, burns ${pct(emberBurnAt(l))} a second`),
  lance: lens('lance', 'Lance', 'A slow, heavy beam that goes through every shade in a line, armor and all.', 'Husks, wardens and lines of shades', 500, { level: 11, wave: 16 }, (l) => `${pct(lensAt('lance', l).dmg)} damage, through all`),

  flare: ability('flare', 'Flare', 'A blast of light round the rock.', 'Shades at the rock', 0, { level: 0, wave: 0 }, (l) => `${flareRadiusAt(l)} wide`),
  kindle: ability('kindle', 'Kindle', 'The light mends itself in one go.', 'Long fights', 80, { level: 3, wave: 7 }, (l) => `heals ${pct(kindleHealAt(l))}`),
  storm: ability('storm', 'Storm', 'Lightning from the sky strikes the toughest shades anywhere, armor and all.', 'Leviathans, wardens and spitters', 150, { level: 5, wave: 10 }, (l) => `${stormStrikesAt(l)} strikes`),
  ward: ability('ward', 'Ward', 'A shield over the rock that stops every hit for a while.', 'Big hits and spit', 300, { level: 8, wave: 13 }, (l) => `${one(wardSecsAt(l))}s shield`),
  tide: ability('tide', 'Tide', 'A cold wave that freezes every shade and washes the spit away.', 'Swarms closing in', 400, { level: 10, wave: 15 }, (l) => `${one(tideSecsAt(l))}s freeze`),
  surge: ability('surge', 'Surge', 'The light fires two and a half times as fast, with an extra shot.', 'Crowds in reach', 600, { level: 13, wave: 18 }, (l) => `${one(surgeSecsAt(l))}s`),

  sentry: augment('sentry', 'Sentries', 'Small towers on the rocks round the beacon, each shooting on its own.', 'Anything, from every side', 40, { level: 1, wave: 4 }, (l) => `${sentryCountAt(l)} sentries, ${augDmg(l, SENTRY_DMG)} damage`),
  thorns: augment('thorns', 'Thorn Reef', 'A ring of thorns round the rock that cuts every shade at the door.', 'Brutes and swarms at the rock', 70, { level: 3, wave: 6 }, (l) => `cuts ${augDmg(l, THORN_DPS)} a second`),
  halo: augment('halo', 'Halo', 'Orbs of light circle the rock and burn whatever they touch.', 'Darts and swarms closing in', 100, { level: 4, wave: 8 }, (l) => `${haloCountAt(l)} orbs, ${augDmg(l, HALO_DPS)} a second`),
  kite: augment('kite', 'Kite', 'A lantern kite circles far out and shoots the shades out there.', 'Spitters and wardens out of reach', 160, { level: 6, wave: 11 }, (l) => `${kiteCountAt(l) > 1 ? `${kiteCountAt(l)} kites, ` : ''}${augDmg(l, KITE_DMG)} damage`),
  seawall: augment('seawall', 'Seawall', 'A spiked ring of stone out in the water. Shades stop to break it, and the spikes cut them while everything else shoots.', 'Rushes and big biters', 280, { level: 9, wave: 14 }, (l) => `${pct(wallHpAt(l))} of the light's health, back in ${one(wallRebuildAt(l))}s`),
  mines: augment('mines', 'Sea Mines', 'A ring of mines that burst when shades touch them, armor and all.', 'Husks and crowds', 450, { level: 12, wave: 17 }, (l) => `${mineCountAt(l)} mines, ${augDmg(l, MINE_DMG)} damage`),
  mortar: augment('mortar', 'Mortar', 'Lobs shells into the thickest crowd, armor and all.', 'Crowds and splitters', 700, { level: 14, wave: 19 }, (l) => `every ${one(mortarEveryAt(l))}s, ${augDmg(l, MORTAR_DMG)} damage`),
  spire: augment('spire', 'Storm Spire', 'A spire on the rock that throws lightning at the furthest shade, leaping on to others.', 'Everything, everywhere', 1000, { level: 16, wave: 22 }, (l) => `every ${one(spireEveryAt(l))}s, jumps ${spireJumpsAt(l)}`),
};

/** Extra slots, bought once each. */
export const SLOT_IDS = ['ability3', 'augment2', 'augment3'] as const;
export type SlotId = (typeof SLOT_IDS)[number];
export const SLOTS: Record<SlotId, { name: string; kind: 'ability' | 'augment'; price: number; opens: Opens }> = {
  augment2: { name: 'Second augment slot', kind: 'augment', price: 200, opens: { level: 5, wave: 10 } },
  ability3: { name: 'Third ability slot', kind: 'ability', price: 350, opens: { level: 6, wave: 12 } },
  augment3: { name: 'Third augment slot', kind: 'augment', price: 1200, opens: { level: 15, wave: 20 } },
};
/** What the slots were called when augments were charms, so old saves keep them. */
export const OLD_SLOT_IDS: Record<string, SlotId> = { charm2: 'augment2', charm3: 'augment3' };

export const gearOf = (kind: GearKind) => GEAR_IDS.filter((id) => GEAR[id].kind === kind);

/** The gear you start with: the Bolt lens and Flare. */
export function freshGear(): GearLevels {
  const g = Object.fromEntries(GEAR_IDS.map((id) => [id, 0])) as GearLevels;
  g.bolt = 1;
  g.flare = 1;
  return g;
}

export interface Loadout {
  lens: LensId;
  abilities: AbilityId[];
  augments: AugmentId[];
}

export const freshLoadout = (): Loadout => ({ lens: 'bolt', abilities: ['flare'], augments: [] });

/** How many abilities and augments you can take, with the slots you've bought. */
export function slotCount(slots: readonly SlotId[]): { ability: number; augment: number } {
  return { ability: slots.includes('ability3') ? 3 : 2, augment: 1 + (slots.includes('augment2') ? 1 : 0) + (slots.includes('augment3') ? 1 : 0) };
}

/** Whether a piece (or slot) is open: by campaign levels cleared, or best Endless wave. */
export const isOpen = (opens: Opens, cleared: number, bestWave: number) => cleared >= opens.level || bestWave >= opens.wave;

/** What the next level of a piece costs: its price to buy, then its level price; null at the top. */
export function gearCost(id: GearId, level: number): number | null {
  const g = GEAR[id];
  if (level >= g.max) return null;
  if (level === 0) return g.price;
  return Math.round(g.cost * Math.pow(g.growth, level - 1));
}

const has = <T extends string>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

/** A loadout made safe: only gear you own, no doubles, no more than your slots. */
export function cleanLoadout(raw: unknown, gear: GearLevels, slots: readonly SlotId[]): Loadout {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const n = slotCount(slots);
  const lensId = has(LENS_IDS, v.lens) && gear[v.lens] > 0 ? v.lens : 'bolt';
  const pick = <T extends GearId>(list: readonly T[], got: unknown, max: number): T[] => {
    const out: T[] = [];
    for (const x of Array.isArray(got) ? got : []) if (has(list, x) && gear[x] > 0 && !out.includes(x) && out.length < max) out.push(x);
    return out;
  };
  return { lens: lensId, abilities: Array.isArray(v.abilities) ? pick(ABILITY_IDS, v.abilities, n.ability) : ['flare'], augments: pick(AUGMENT_IDS, v.augments, n.augment) };
}

export const isLens = (id: GearId): id is LensId => has(LENS_IDS, id);
export const isAbility = (id: GearId): id is AbilityId => has(ABILITY_IDS, id);
export const isAugment = (id: GearId): id is AugmentId => has(AUGMENT_IDS, id);

/** Puts a piece in your loadout (a lens replaces the one you have); null if there's no room or you don't own it. */
export function equip(loadout: Loadout, id: GearId, gear: GearLevels, slots: readonly SlotId[]): Loadout | null {
  if (gear[id] <= 0) return null;
  const n = slotCount(slots);
  if (isLens(id)) return { ...loadout, lens: id };
  if (isAbility(id)) {
    if (loadout.abilities.includes(id)) return loadout;
    if (loadout.abilities.length >= n.ability) return null;
    return { ...loadout, abilities: [...loadout.abilities, id] };
  }
  if (isAugment(id)) {
    if (loadout.augments.includes(id)) return loadout;
    if (loadout.augments.length >= n.augment) return null;
    return { ...loadout, augments: [...loadout.augments, id] };
  }
  return null;
}

/** Takes an ability or augment out of your loadout (a lens can only be swapped). */
export function unequip(loadout: Loadout, id: GearId): Loadout {
  return { ...loadout, abilities: loadout.abilities.filter((a) => a !== id), augments: loadout.augments.filter((c) => c !== id) };
}

export const isEquipped = (loadout: Loadout, id: GearId) => loadout.lens === id || (loadout.abilities as GearId[]).includes(id) || (loadout.augments as GearId[]).includes(id);

/**
 * Charms, which augments replaced: what each cost, so a save that bought them gets its
 * sparks back: the price to buy, then each level after the first as the Armory priced it.
 */
const OLD_CHARM_PRICES: Record<string, number> = { net: 40, eagle: 70, lodestone: 100, hunter: 160, mirror: 280, cinder: 450, miser: 700, secondwind: 1000 };

/** The sparks spent on an old save's charms, from its gear levels. */
export function charmRefund(oldGear: Record<string, unknown>): number {
  let total = 0;
  for (const [id, price] of Object.entries(OLD_CHARM_PRICES)) {
    const raw = oldGear[id];
    const level = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.min(5, Math.floor(raw))) : 0;
    if (level < 1) continue;
    total += price;
    const cost = Math.round(price * 0.6);
    for (let l = 1; l < level; l++) total += Math.round(cost * Math.pow(1.6, l - 1));
  }
  return total;
}
