/**
 * Bannerfall's troops: what each one costs, how tough it is, and what it does. No React.
 *
 * A player drops every troop but the farmhand anywhere on their own side of the field;
 * it finds its own way over a crossing to the enemy keep, fighting whatever it meets. The
 * farmhand walks from the keep to a wheat field near home and carries grain back, for gold.
 *
 * Numbers are in field units (the field is 100 wide and 160 long) and seconds.
 */

export const TROOP_IDS = ['farmhand', 'squire', 'archer', 'pikeman', 'knight', 'friar', 'sapper', 'mangonel', 'champion'] as const;
export type TroopId = (typeof TROOP_IDS)[number];
/** The troops that fight (everyone but the farmhand), in the order they're unlocked. */
export const FIGHTERS = TROOP_IDS.filter((t) => t !== 'farmhand') as Exclude<TroopId, 'farmhand'>[];
export type Fighter = (typeof FIGHTERS)[number];

export const isTroopId = (v: unknown): v is TroopId => typeof v === 'string' && (TROOP_IDS as readonly string[]).includes(v);

export interface Troop {
  id: TroopId;
  name: string;
  /** One line for the card and the picker. */
  blurb: string;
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
  /** Seconds before the same player can send another. */
  recharge: number;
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
}

export const TROOPS: Record<TroopId, Troop> = {
  farmhand: { id: 'farmhand', name: 'Farmhand', blurb: 'Brings in grain for gold. Doesn’t fight.', cost: 40, hp: 30, speed: 8, damage: 0, rate: 1, range: 0, recharge: 3 },
  squire: { id: 'squire', name: 'Squire', blurb: 'Cheap and quick to send. Good in numbers.', cost: 45, hp: 85, speed: 7.5, damage: 10, rate: 0.9, range: 2.5, recharge: 1.2 },
  archer: { id: 'archer', name: 'Archer', blurb: 'Shoots from far behind the line. Fragile.', cost: 65, hp: 50, speed: 6.5, damage: 9, rate: 1.15, range: 17, recharge: 2, ranged: true },
  pikeman: { id: 'pikeman', name: 'Pikeman', blurb: 'Long reach, and hurts riders far more.', cost: 75, hp: 130, speed: 6, damage: 13, rate: 1.1, range: 4.5, recharge: 2.5, vsMounted: 3.5 },
  knight: { id: 'knight', name: 'Knight', blurb: 'Fast and strong. Charges in, cuts down archers.', cost: 125, hp: 210, speed: 11, damage: 20, rate: 1.05, range: 3, recharge: 4, mounted: true },
  friar: { id: 'friar', name: 'Friar', blurb: 'Stays behind and heals the hurt.', cost: 85, hp: 60, speed: 6.5, damage: 9, rate: 0.8, range: 12, recharge: 4, healer: true },
  sapper: { id: 'sapper', name: 'Sapper', blurb: 'Runs past fights to blow up a tower or the keep.', cost: 95, hp: 65, speed: 8.5, damage: 200, rate: 1, range: 2, recharge: 6, bomber: true, splash: 6 },
  mangonel: { id: 'mangonel', name: 'Mangonel', blurb: 'Slow stone-thrower. Wrecks walls and crowds.', cost: 150, hp: 150, speed: 3.8, damage: 34, rate: 3.4, range: 27, recharge: 8, ranged: true, splash: 4.5, vsBuilding: 2.5, minRange: 6 },
  champion: { id: 'champion', name: 'Champion', blurb: 'Huge and slow. Each swing hits all around.', cost: 210, hp: 460, speed: 4.8, damage: 28, rate: 1.4, range: 3.5, recharge: 10, splash: 4 },
};

/** How many troops a player takes into a battle: the farmhand and five fighters. */
export const LOADOUT_SIZE = 5;
/** What a new player takes. */
export const DEFAULT_LOADOUT: Fighter[] = ['squire', 'archer', 'pikeman', 'knight', 'friar'];

/** A loadout as kept or sent: five different fighters from `allowed`, filled up from the default (then any) where it falls short. */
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

/** The fighters a player takes into a battle: the ones given, real and different, five at most, never filled up (a campaign battle may have only two). None at all gets the default. */
export function battleTroops(raw: readonly unknown[]): Fighter[] {
  const out = [...new Set(raw.filter((t): t is Fighter => typeof t === 'string' && (FIGHTERS as readonly string[]).includes(t)))].slice(0, LOADOUT_SIZE);
  return out.length ? out.sort((a, b) => FIGHTERS.indexOf(a) - FIGHTERS.indexOf(b)) : [...DEFAULT_LOADOUT];
}

/** Each forge level adds this much health and damage. */
export const FORGE_STEP = 0.12;
export const MAX_FORGE = 3;
/** Honor a forge level costs: level 2, then level 3. */
export const FORGE_COST: Record<2 | 3, number> = { 2: 3, 3: 6 };
