/**
 * Beacon's gear: what you can buy in the Armory and take into a run.
 *
 * - A **lens** is how the light shoots: homing bolts, chain lightning, a piercing lance,
 *   burning embers or slowing frost. One at a time.
 * - An **ability** is a button you press in a run: Flare, Storm, Tide, Ward, Surge or
 *   Kindle. Two slots, and a third to buy.
 * - A **charm** changes the run quietly: more damage to big shades, slower shades near the
 *   light, a second life. One slot, and two more to buy.
 *
 * Each piece is bought once and then levelled up. Pieces open as you clear campaign
 * levels, or reach far enough in Endless. Shades differ (armored Husks, Wardens that
 * shield, Splitters that burst), so different gear suits different levels.
 *
 * No React and no page: plain data and small helpers, used by the rules and the pages.
 */

export const LENS_IDS = ['bolt', 'chain', 'frost', 'ember', 'lance'] as const;
export const ABILITY_IDS = ['flare', 'storm', 'tide', 'ward', 'surge', 'kindle'] as const;
export const CHARM_IDS = ['net', 'eagle', 'lodestone', 'hunter', 'mirror', 'cinder', 'miser', 'secondwind'] as const;
export type LensId = (typeof LENS_IDS)[number];
export type AbilityId = (typeof ABILITY_IDS)[number];
export type CharmId = (typeof CHARM_IDS)[number];
export type GearId = LensId | AbilityId | CharmId;
export type GearKind = 'lens' | 'ability' | 'charm';
export const GEAR_IDS: GearId[] = [...LENS_IDS, ...ABILITY_IDS, ...CHARM_IDS];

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

/** Hunter's Mark: extra damage to big shades. */
export const hunterAt = (level: number) => (level ? 0.25 + 0.1 * (level - 1) : 0);
/** Fine Net: extra damage to small, quick shades. */
export const netAt = (level: number) => (level ? 0.3 + 0.12 * (level - 1) : 0);
/** Mirror Glass: spit does this much less, and bounces back. */
export const mirrorAt = (level: number) => (level ? 0.3 + 0.08 * (level - 1) : 0);
/** Lodestone: shades in reach move this much slower. */
export const lodestoneAt = (level: number) => (level ? 0.15 + 0.05 * (level - 1) : 0);
/** Cinder Heart: a shade put out bursts for this much of a bolt's damage. */
export const cinderAt = (level: number) => (level ? 0.4 + 0.15 * (level - 1) : 0);
export const CINDER_REACH = 70;
/** Miser's Lamp: times the sparks; the beacon has 80% of its health. */
export const miserAt = (level: number) => (level ? 1.35 + 0.1 * (level - 1) : 1);
/** Second Wind: the light comes back once with this share of its health. */
export const secondWindAt = (level: number) => (level ? 0.3 + 0.08 * (level - 1) : 0);
/** Eagle Eye: extra reach and extra Glint chance. */
export const eagleReachAt = (level: number) => (level ? 20 + 10 * (level - 1) : 0);
export const eagleCritAt = (level: number) => (level ? 0.03 + 0.02 * (level - 1) : 0);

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
const charm = (id: CharmId, name: string, blurb: string, good: string, price: number, opens: Opens, effect: (l: number) => string): GearInfo => ({
  id,
  kind: 'charm',
  name,
  blurb,
  good,
  price,
  cost: Math.round(price * 0.6),
  growth: 1.6,
  max: 5,
  opens,
  effect,
});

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

  net: charm('net', 'Fine Net', 'More damage to small, quick shades.', 'Darts, swarms and shards', 40, { level: 1, wave: 4 }, (l) => `+${pct(netAt(l))} to darts, swarms, shards`),
  eagle: charm('eagle', 'Eagle Eye', 'The light sees further and glints more.', 'Spitters and wardens out of reach', 70, { level: 3, wave: 6 }, (l) => `+${eagleReachAt(l)} reach, +${pct(eagleCritAt(l))} Glint`),
  lodestone: charm('lodestone', 'Lodestone', 'Shades within the light move slower.', 'Brutes and rushes', 100, { level: 4, wave: 8 }, (l) => `${pct(lodestoneAt(l))} slower in reach`),
  hunter: charm('hunter', "Hunter's Mark", 'More damage to big shades.', 'Brutes, husks, Leviathans', 160, { level: 6, wave: 11 }, (l) => `+${pct(hunterAt(l))} to big shades`),
  mirror: charm('mirror', 'Mirror Glass', 'Spit does less, and bounces back at the spitter.', 'Spitters', 280, { level: 9, wave: 14 }, (l) => `${pct(mirrorAt(l))} less spit`),
  cinder: charm('cinder', 'Cinder Heart', 'Every shade put out bursts and hurts the ones round it.', 'Crowds and splitters', 450, { level: 12, wave: 17 }, (l) => `bursts for ${pct(cinderAt(l))}`),
  miser: charm('miser', "Miser's Lamp", 'Many more sparks, but the beacon is a little weaker.', 'Farming sparks', 700, { level: 14, wave: 19 }, (l) => `${pct(miserAt(l))} sparks, 80% health`),
  secondwind: charm('secondwind', 'Second Wind', 'When the light goes out, it comes back once, with every ability charged.', 'Hard levels', 1000, { level: 16, wave: 22 }, (l) => `back at ${pct(secondWindAt(l))} health`),
};

/** Extra slots, bought once each. */
export const SLOT_IDS = ['ability3', 'charm2', 'charm3'] as const;
export type SlotId = (typeof SLOT_IDS)[number];
export const SLOTS: Record<SlotId, { name: string; kind: 'ability' | 'charm'; price: number; opens: Opens }> = {
  charm2: { name: 'Second charm slot', kind: 'charm', price: 200, opens: { level: 5, wave: 10 } },
  ability3: { name: 'Third ability slot', kind: 'ability', price: 350, opens: { level: 6, wave: 12 } },
  charm3: { name: 'Third charm slot', kind: 'charm', price: 1200, opens: { level: 15, wave: 20 } },
};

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
  charms: CharmId[];
}

export const freshLoadout = (): Loadout => ({ lens: 'bolt', abilities: ['flare'], charms: [] });

/** How many abilities and charms you can take, with the slots you've bought. */
export function slotCount(slots: readonly SlotId[]): { ability: number; charm: number } {
  return { ability: slots.includes('ability3') ? 3 : 2, charm: 1 + (slots.includes('charm2') ? 1 : 0) + (slots.includes('charm3') ? 1 : 0) };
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
  return { lens: lensId, abilities: Array.isArray(v.abilities) ? pick(ABILITY_IDS, v.abilities, n.ability) : ['flare'], charms: pick(CHARM_IDS, v.charms, n.charm) };
}

export const isLens = (id: GearId): id is LensId => has(LENS_IDS, id);
export const isAbility = (id: GearId): id is AbilityId => has(ABILITY_IDS, id);
export const isCharm = (id: GearId): id is CharmId => has(CHARM_IDS, id);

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
  if (isCharm(id)) {
    if (loadout.charms.includes(id)) return loadout;
    if (loadout.charms.length >= n.charm) return null;
    return { ...loadout, charms: [...loadout.charms, id] };
  }
  return null;
}

/** Takes an ability or charm out of your loadout (a lens can only be swapped). */
export function unequip(loadout: Loadout, id: GearId): Loadout {
  return { ...loadout, abilities: loadout.abilities.filter((a) => a !== id), charms: loadout.charms.filter((c) => c !== id) };
}

export const isEquipped = (loadout: Loadout, id: GearId) => loadout.lens === id || (loadout.abilities as GearId[]).includes(id) || (loadout.charms as GearId[]).includes(id);
