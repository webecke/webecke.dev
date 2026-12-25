/**
 * What Beacon keeps (`games:beacon:v1:save`): your sparks, upgrades, gear, loadout and
 * slots, campaign stars, best Endless wave, runs, and settings (shared/beacon/save.ts).
 * It's an account save (src/saves.ts): on the phone for each person, and in their
 * account once they're signed in.
 *
 * Sparks are banked while a run goes on (`bank`), not only when it ends, so closing the
 * page mid-run keeps what you'd earned.
 */
import { browserStorage, knownUser, slotKey } from '@webecke/sdk/offline';
import { clearedCount, levelAt, starReward } from '../../../shared/beacon/campaign';
import { GEAR, GEAR_IDS, SLOTS, equip, gearCost, isOpen, unequip, type GearId, type SlotId } from '../../../shared/beacon/gear';
import { UPGRADE_IDS, costOf, isUnlocked, type UpgradeId } from '../../../shared/beacon/rules';
import { BEACON_SAVE, hasCharms, type Save } from '../../../shared/beacon/save';
import { SAVE_KEYS } from '../../../shared/saves';
import { localSave, type SaveDeps } from '../../saves';

export { SPEEDS, cleanSave, freshSave, type Save, type Speed } from '../../../shared/beacon/save';

/** Beacon's save, kept through `localSave` (tests pass their own storage). */
export function beaconSave(deps: Partial<SaveDeps> = {}) {
  const save = localSave('beacon', BEACON_SAVE, deps);
  const kv = deps.kv ?? browserStorage;
  return {
    load(): Save {
      const s = save.load();
      // A save with charms in it: keep the refund now, so it's only given once.
      try {
        const store = kv();
        const raw = store?.getItem(slotKey(SAVE_KEYS.beacon, knownUser(store)?.id ?? null));
        if (raw && hasCharms(JSON.parse(raw))) return save.store(s);
      } catch {
        // Unreadable: load() already gave a fresh save.
      }
      return s;
    },
    write: (s: Save): Save => save.store(s),
  };
}

const kept = beaconSave();

export const loadSave = (): Save => kept.load();

/** Keeps a save; returns what was kept (the account's copy merged in, if it came in meanwhile). */
export const writeSave = (save: Save): Save => kept.write(save);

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
  const level = levelAt(n);
  if (!level) return { save, reward: 0 };
  const before = save.stars[n - 1] ?? 0;
  const after = Math.max(before, Math.min(3, stars));
  const reward = starReward(level, before, after);
  const next = save.stars.slice();
  while (next.length < n) next.push(0);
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
