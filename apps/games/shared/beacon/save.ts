/**
 * Beacon's save, and its account save (shared/saves.ts): your sparks, the level of every
 * upgrade, the gear you own and its levels, your loadout and slots, your campaign stars,
 * your best Endless wave, how many runs you've played, and your settings (game speed,
 * sound). Saves from before gear came in get the starting gear. Saves from when augments
 * were charms get back every spark spent on charms, and keep the charm slots they bought
 * as augment slots.
 */
import { LEVELS, MAX_LEVEL } from './campaign';
import { GEAR, GEAR_IDS, OLD_SLOT_IDS, SLOT_IDS, charmRefund, cleanLoadout, freshGear, freshLoadout, type GearLevels, type Loadout, type SlotId } from './gear';
import { UPGRADE_IDS, UPGRADES, noLevels, type Levels } from './rules';
import { maxList, whole, type SaveSpec } from '../saves';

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

/** Whether a save as kept still has charm levels in it, so cleaning it gives sparks back. */
export function hasCharms(raw: unknown): boolean {
  const gear = raw && typeof raw === 'object' ? (raw as { gear?: unknown }).gear : null;
  return !!gear && typeof gear === 'object' && charmRefund(gear as Record<string, unknown>) > 0;
}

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
  // Charms are gone: give back what they cost. A cleaned save has no charm levels, so
  // it's given once as long as the cleaned save is what's kept (storage.ts sees to that).
  const refund = charmRefund(gotGear);
  const gotStars = Array.isArray(v.stars) ? v.stars : [];
  return {
    sparks: whole(v.sparks) + refund,
    levels,
    gear,
    slots,
    loadout: v.loadout === undefined ? freshLoadout() : cleanLoadout(v.loadout, gear, slots),
    stars: Array.from({ length: Math.min(MAX_LEVEL, Math.max(LEVELS.length, gotStars.length)) }, (_, i) => whole(gotStars[i], 3)),
    bestWave: whole(v.bestWave, 100000),
    runs: whole(v.runs),
    earned: whole(v.earned),
    speed: (SPEEDS as readonly unknown[]).includes(v.speed) ? (v.speed as Speed) : 1,
    sound: typeof v.sound === 'boolean' ? v.sound : true,
  };
}

/**
 * Two saves put together, never less than either: the most sparks, every upgrade and
 * piece of gear at its highest level, every slot either bought, the most stars on each
 * level, the best wave and the most runs and sparks earned. Speed, sound and the loadout
 * are b's (this phone's), the loadout checked against the gear and slots kept.
 */
export function mergeSaves(a: Save, b: Save): Save {
  const levels = noLevels();
  for (const id of UPGRADE_IDS) levels[id] = Math.max(a.levels[id], b.levels[id]);
  const gear = freshGear();
  for (const id of GEAR_IDS) gear[id] = Math.max(a.gear[id], b.gear[id]);
  const slots = SLOT_IDS.filter((id) => a.slots.includes(id) || b.slots.includes(id));
  return {
    sparks: Math.max(a.sparks, b.sparks),
    levels,
    gear,
    slots,
    loadout: cleanLoadout(b.loadout, gear, slots),
    stars: maxList(a.stars, b.stars),
    bestWave: Math.max(a.bestWave, b.bestWave),
    runs: Math.max(a.runs, b.runs),
    earned: Math.max(a.earned, b.earned),
    speed: b.speed,
    sound: b.sound,
  };
}

/** Beacon's account save (shared/saves.ts). */
export const BEACON_SAVE: SaveSpec<Save> = { parse: cleanSave, merge: mergeSaves };
