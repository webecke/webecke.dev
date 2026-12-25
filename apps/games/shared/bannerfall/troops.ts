/**
 * Bannerfall's troops: what each one costs, how tough it is, and what it does. No React.
 *
 * A player builds a deck of troop cards (`DECK_SIZE`) and holds a hand of a few of them in
 * battle (`HAND_SIZE`); playing a card brings up the next one from the deck. A troop dropped
 * on their own side takes the nearest crossing, goes for the nearest enemy tower, then the
 * keep, fighting whatever it meets. Each troop takes some of the player's army room
 * (`supply`), so an army is a choice of a few strong troops or many small ones. The dearer
 * troops each do something the cheap ones can't (`special`).
 *
 * Numbers are in field units (the field is 100 wide and 160 long) and seconds.
 */

export const TROOP_IDS = ['squire', 'archer', 'pikeman', 'knight', 'friar', 'sapper', 'shieldbearer', 'barricade', 'mangonel', 'ram', 'champion'] as const;
export type TroopId = (typeof TROOP_IDS)[number];
/** Every troop, in the order they're unlocked. (All of them fight.) */
export const FIGHTERS: TroopId[] = [...TROOP_IDS];
export type Fighter = TroopId;

export const isTroopId = (v: unknown): v is TroopId => typeof v === 'string' && (TROOP_IDS as readonly string[]).includes(v);

export interface Troop {
  id: TroopId;
  name: string;
  /** One line for the card and the picker. */
  blurb: string;
  /** What it does that others don't, in a line, for the deck builder. */
  special?: string;
  /** What it's for, in a word or two: shown as a tag on its card. */
  role: string;
  cost: number;
  hp: number;
  /** Field units a second. */
  speed: number;
  /** Damage each strike (heal each time, for the friar). */
  damage: number;
  /** Seconds between strikes. */
  rate: number;
  /** How far it reaches, from its middle to the edge of what it hits. */
  range: number;
  /** How much of a player's army room it takes. */
  supply: number;
  /** Rides a horse: pikes hurt it more, and it charges (its first strike hits twice as hard). */
  mounted?: boolean;
  /** Shoots from afar (an arrow or a stone flies). */
  ranged?: boolean;
  /** Hits everyone of the other side this close to where it lands. */
  splash?: number;
  /** Times its damage against mounted troops. */
  vsMounted?: number;
  /** Times its damage against towers and keeps. */
  vsBuilding?: number;
  /** Won't shoot anything nearer than this. */
  minRange?: number;
  /** Heals instead of fighting. */
  healer?: boolean;
  /** Walks past troops to blow up the first tower or keep it reaches. */
  bomber?: boolean;
  /** Takes this share of the damage from arrows, stones and towers' shots; friends just behind it take half. */
  shield?: number;
  /** Only ever goes for towers and the keep, and never stops to fight troops. */
  siege?: boolean;
  /** Friends this close hit harder (by `auraBoost`). */
  aura?: number;
  auraBoost?: number;
  /** Its charge (first strike) also stuns what it hits for this many seconds. */
  stun?: number;
  /** Stands where it's put and never moves or fights: something for the enemy to cut through. */
  wall?: boolean;
}

export const TROOPS: Record<TroopId, Troop> = {
  squire: { id: 'squire', name: 'Squire', role: 'Cheap fighter', blurb: 'Cheap and quick. Good in numbers.', cost: 45, hp: 85, speed: 7.5, damage: 10, rate: 0.9, range: 2.5, supply: 1 },
  archer: { id: 'archer', name: 'Archer', role: 'Ranged', blurb: 'Shoots from far behind the line. Fragile.', cost: 65, hp: 50, speed: 6.5, damage: 9, rate: 1.15, range: 17, supply: 1, ranged: true },
  pikeman: { id: 'pikeman', name: 'Pikeman', role: 'Anti-rider', blurb: 'Long reach, and hurts riders far more.', special: 'Braces against a charge: knights don’t stun it.', cost: 75, hp: 130, speed: 6, damage: 13, rate: 1.1, range: 4.5, supply: 2, vsMounted: 4 },
  knight: {
    id: 'knight',
    name: 'Knight',
    role: 'Charger',
    blurb: 'Fast and strong. Cuts down archers.',
    special: 'Its charge hits two and a half times as hard and stuns what it hits.',
    cost: 125,
    hp: 260,
    speed: 11,
    damage: 22,
    rate: 1.05,
    range: 3,
    supply: 3,
    mounted: true,
    stun: 1.2,
  },
  friar: { id: 'friar', name: 'Friar', role: 'Healer', blurb: 'Stays behind the fight.', special: 'Heals every friend near it at once.', cost: 85, hp: 70, speed: 6.5, damage: 12, rate: 1.4, range: 11, supply: 2, healer: true },
  sapper: {
    id: 'sapper',
    name: 'Sapper',
    role: 'Tower breaker',
    blurb: 'Runs past fights to blow up a tower or the keep.',
    special: 'Its blast takes a tower nearly all the way down.',
    cost: 95,
    hp: 75,
    speed: 9,
    damage: 300,
    rate: 1,
    range: 2,
    supply: 2,
    bomber: true,
    splash: 6,
  },
  shieldbearer: {
    id: 'shieldbearer',
    name: 'Shieldbearer',
    role: 'Wall',
    blurb: 'Slow and tough, with a great shield.',
    special: 'Arrows and tower shots barely scratch it, and friends just behind it take half.',
    cost: 80,
    hp: 280,
    speed: 5.5,
    damage: 9,
    rate: 1.1,
    range: 2.5,
    supply: 2,
    shield: 0.3,
  },
  barricade: {
    id: 'barricade',
    name: 'Barricade',
    role: 'Obstacle',
    blurb: 'Sharpened stakes, set down where you drop them.',
    special: 'Never moves. Enemies that come near stop to hack through it.',
    cost: 50,
    hp: 420,
    speed: 0,
    damage: 0,
    rate: 1,
    range: 0,
    supply: 1,
    wall: true,
  },
  mangonel: {
    id: 'mangonel',
    name: 'Mangonel',
    role: 'Siege, ranged',
    blurb: 'Slow stone-thrower. Wrecks walls and crowds.',
    special: 'Throws from further than towers can shoot back.',
    cost: 150,
    hp: 220,
    speed: 3.8,
    damage: 40,
    rate: 3.2,
    range: 27,
    supply: 4,
    ranged: true,
    splash: 4.5,
    vsBuilding: 2.5,
    minRange: 6,
  },
  ram: {
    id: 'ram',
    name: 'Battering Ram',
    role: 'Siege',
    blurb: 'A roofed ram that only goes for towers and the keep.',
    special: 'Never stops to fight, and hits walls harder than anything else.',
    cost: 140,
    hp: 520,
    speed: 4.6,
    damage: 85,
    rate: 1.8,
    range: 2.5,
    supply: 3,
    siege: true,
  },
  champion: {
    id: 'champion',
    name: 'Champion',
    role: 'Leader',
    blurb: 'Huge and slow. Each swing hits all around.',
    special: 'Friends near it hit a quarter harder.',
    cost: 210,
    hp: 700,
    speed: 4.8,
    damage: 32,
    rate: 1.4,
    range: 3.5,
    supply: 5,
    splash: 4,
    aura: 9,
    auraBoost: 0.25,
  },
};

/** How many cards a deck holds. */
export const DECK_SIZE = 6;
/** Old name for the deck's size. */
export const LOADOUT_SIZE = DECK_SIZE;
/** How many of the deck's cards a player holds at once in battle; the rest wait their turn. */
export const HAND_SIZE = 4;
/** What a new player's deck is. */
export const DEFAULT_LOADOUT: Fighter[] = ['squire', 'archer', 'pikeman', 'knight', 'friar', 'shieldbearer'];

/** The average gold cost of a deck's cards. */
export const deckCost = (deck: readonly TroopId[]) => (deck.length ? deck.reduce((n, t) => n + TROOPS[t].cost, 0) / deck.length : 0);

/** A deck as kept or sent: six different troops from `allowed`, filled up from the default (then any) where it falls short. */
export function cleanLoadout(raw: unknown, allowed: readonly Fighter[] = FIGHTERS): Fighter[] {
  const out: Fighter[] = [];
  const take = (t: unknown) => {
    if (out.length < LOADOUT_SIZE && typeof t === 'string' && (allowed as readonly string[]).includes(t) && !out.includes(t as Fighter)) out.push(t as Fighter);
  };
  if (Array.isArray(raw)) raw.forEach(take);
  DEFAULT_LOADOUT.forEach(take);
  allowed.forEach(take);
  return out.sort((a, b) => FIGHTERS.indexOf(a) - FIGHTERS.indexOf(b));
}

/** The troops a player takes into a battle: the ones given, real and different, six at most, never filled up (a campaign battle may have only two). None at all gets the default. */
export function battleTroops(raw: readonly unknown[]): Fighter[] {
  const out = [...new Set(raw.filter((t): t is Fighter => typeof t === 'string' && (FIGHTERS as readonly string[]).includes(t)))].slice(0, LOADOUT_SIZE);
  return out.length ? out.sort((a, b) => FIGHTERS.indexOf(a) - FIGHTERS.indexOf(b)) : [...DEFAULT_LOADOUT];
}

/** Each forge level adds this much health and damage. */
export const FORGE_STEP = 0.12;
export const MAX_FORGE = 3;
/** Honor a forge level costs: level 2, then level 3. */
export const FORGE_COST: Record<2 | 3, number> = { 2: 3, 3: 6 };
