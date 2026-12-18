/**
 * What Beacon keeps on this phone (localStorage): your sparks, the level of every
 * upgrade, the gear you own and its levels, your loadout and slots, your campaign stars,
 * your best Endless wave, how many runs you've played, and your settings (game speed,
 * sound). Nothing goes to the server. Saves from before gear came in get the starting
 * gear. Saves from when augments were charms get back every spark spent on charms, and
 * keep the charm slots they bought as augment slots.
 *
 * Sparks are banked while a run goes on (`bank`), not only when it ends, so closing the
 * page mid-run keeps what you'd earned.
 */
import { LEVELS, clearedCount, starReward } from '../../../shared/beacon/campaign';
import {
  GEAR,
  GEAR_IDS,
  OLD_SLOT_IDS,
  SLOTS,
  charmRefund,
  SLOT_IDS,
  cleanLoadout,
  equip,
  freshGear,
  freshLoadout,
  gearCost,
  isOpen,
  unequip,
  type GearId,
  type GearLevels,
  type Loadout,
  type SlotId,
} from '../../../shared/beacon/gear';
import { UPGRADE_IDS, UPGRADES, costOf, isUnlocked, noLevels, type Levels, type UpgradeId } from '../../../shared/beacon/rules';

const KEY = 'games:beacon:v1:save';

export const SPEEDS = [1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];

export interface Save {
  sparks: number;
  levels: Levels;
  gear: GearLevels;
  slots: SlotId[];
  loadout: Loadout;
  /** Stars for each campaign level, 0 to 3. */
  stars: number[];
  /** Your best Endless wave. */
  bestWave: number;
  runs: number;
  /** Every spark ever earned. */
  earned: number;
  speed: Speed;
  sound: boolean;
}

export const freshSave = (): Save => ({ sparks: 0, levels: noLevels(), gear: freshGear(), slots: [], loadout: freshLoadout(), stars: LEVELS.map(() => 0), bestWave: 0, runs: 0, earned: 0, speed: 1, sound: true });

const whole = (n: unknown, max = Number.MAX_SAFE_INTEGER) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : 0);

/** A save read back, with anything odd in it put right. */
export function cleanSave(raw: unknown): Save {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Save, unknown>>;
  const levels = noLevels();
  const got = (v.levels && typeof v.levels === 'object' ? v.levels : {}) as Record<string, unknown>;
  for (const id of UPGRADE_IDS) levels[id] = whole(got[id], UPGRADES[id].max);
  const gear = freshGear();
  const gotGear = (v.gear && typeof v.gear === 'object' ? v.gear : {}) as Record<string, unknown>;
  for (const id of GEAR_IDS) gear[id] = Math.max(gear[id], whole(gotGear[id], GEAR[id].max));
  const gotSlots = (Array.isArray(v.slots) ? v.slots : []).map((id) => (typeof id === 'string' && OLD_SLOT_IDS[id]) || id);
  const slots = SLOT_IDS.filter((id) => gotSlots.includes(id));
  // Charms are gone: give back what they cost, once (a save written since has no charm levels).
  const refund = charmRefund(gotGear);
  const gotStars = Array.isArray(v.stars) ? v.stars : [];
  return {
    sparks: whole(v.sparks) + refund,
    levels,
    gear,
    slots,
    loadout: v.loadout === undefined ? freshLoadout() : cleanLoadout(v.loadout, gear, slots),
    stars: LEVELS.map((_, i) => whole(gotStars[i], 3)),
    bestWave: whole(v.bestWave, 100000),
    runs: whole(v.runs),
    earned: whole(v.earned),
    speed: (SPEEDS as readonly unknown[]).includes(v.speed) ? (v.speed as Speed) : 1,
    sound: typeof v.sound === 'boolean' ? v.sound : true,
  };
}

export function loadSave(): Save {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    const save = cleanSave(parsed);
    // A save with charms in it: keep the refund now, so it's only given once.
    const gear = parsed && typeof parsed === 'object' ? (parsed as { gear?: unknown }).gear : null;
    if (gear && typeof gear === 'object' && charmRefund(gear as Record<string, unknown>) > 0) writeSave(save);
    return save;
  } catch {
    return freshSave();
  }
}

export function writeSave(save: Save) {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(save));
  } catch {
    // Private browsing or a full phone: it plays, it just isn't kept.
  }
}

/** How far you've got, for what's open in the workshop: your best Endless wave, or campaign levels cleared, whichever is more. */
export const progress = (save: Save) => Math.max(save.bestWave, clearedCount(save.stars));

/** Buys the next level of an upgrade, if it's open and you have the sparks; the new save, or null. */
export function buy(save: Save, id: UpgradeId): Save | null {
  const price = costOf(id, save.levels[id]);
  if (price === null || price > save.sparks || !isUnlocked(id, progress(save))) return null;
  return { ...save, sparks: save.sparks - price, levels: { ...save.levels, [id]: save.levels[id] + 1 } };
}

/** Campaign levels cleared, for what's open in the Armory. */
export const cleared = (save: Save) => clearedCount(save.stars);

/** Whether a piece of gear can be bought or levelled yet. */
export const gearOpen = (save: Save, id: GearId) => isOpen(GEAR[id].opens, cleared(save), save.bestWave);

/** Buys a piece of gear, or its next level; the new save, or null. A piece you buy goes in your loadout if there's room. */
export function buyGear(save: Save, id: GearId): Save | null {
  const price = gearCost(id, save.gear[id]);
  if (price === null || price > save.sparks || !gearOpen(save, id)) return null;
  const gear = { ...save.gear, [id]: save.gear[id] + 1 };
  const isNew = save.gear[id] === 0;
  const loadout = isNew && GEAR[id].kind !== 'lens' ? (equip(save.loadout, id, gear, save.slots) ?? save.loadout) : save.loadout;
  return { ...save, sparks: save.sparks - price, gear, loadout };
}

/** Buys an extra slot; the new save, or null. */
export function buySlot(save: Save, id: SlotId): Save | null {
  const s = SLOTS[id];
  if (save.slots.includes(id) || s.price > save.sparks || !isOpen(s.opens, cleared(save), save.bestWave)) return null;
  return { ...save, sparks: save.sparks - s.price, slots: [...save.slots, id] };
}

/** Puts a piece in your loadout; null if there's no room or you don't own it. */
export function equipGear(save: Save, id: GearId): Save | null {
  const loadout = equip(save.loadout, id, save.gear, save.slots);
  return loadout ? { ...save, loadout } : null;
}

export const unequipGear = (save: Save, id: GearId): Save => ({ ...save, loadout: unequip(save.loadout, id) });

/** How many upgrades and pieces of gear you could buy a level of right now. */
export function affordable(save: Save): number {
  const ups = UPGRADE_IDS.filter((id) => {
    const c = costOf(id, save.levels[id]);
    return c !== null && c <= save.sparks && isUnlocked(id, progress(save));
  }).length;
  const gear = GEAR_IDS.filter((id) => {
    const c = gearCost(id, save.gear[id]);
    return c !== null && c <= save.sparks && gearOpen(save, id);
  }).length;
  return ups + gear;
}

/** Records a cleared level's stars; returns the new save and the sparks the new stars paid. */
export function recordLevel(save: Save, n: number, stars: number): { save: Save; reward: number } {
  const level = LEVELS[n - 1];
  if (!level) return { save, reward: 0 };
  const before = save.stars[n - 1] ?? 0;
  const after = Math.max(before, Math.min(3, stars));
  const reward = starReward(level, before, after);
  const next = save.stars.slice();
  next[n - 1] = after;
  return { save: { ...save, stars: next, sparks: save.sparks + reward, earned: save.earned + reward }, reward };
}

/**
 * Banks a run's sparks so far: `banked` is how many of this run's were banked already.
 * Returns the new save; call it as the run goes and once more at its end.
 */
export function bank(save: Save, runSparks: number, banked: number, wave: number): Save {
  const add = Math.max(0, Math.floor(runSparks) - banked);
  return { ...save, sparks: save.sparks + add, earned: save.earned + add, bestWave: Math.max(save.bestWave, wave) };
}
