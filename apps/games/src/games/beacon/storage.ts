/**
 * What Beacon keeps on this phone (localStorage): your sparks, the level of every
 * upgrade, your best wave, how many runs you've played, and your settings (game speed,
 * sound). Nothing goes to the server.
 *
 * Sparks are banked while a run goes on (`bank`), not only when it ends, so closing the
 * page mid-run keeps what you'd earned.
 */
import { UPGRADE_IDS, UPGRADES, costOf, isUnlocked, noLevels, type Levels, type UpgradeId } from '../../../shared/beacon/rules';

const KEY = 'games:beacon:v1:save';

export const SPEEDS = [1, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];

export interface Save {
  sparks: number;
  levels: Levels;
  bestWave: number;
  runs: number;
  /** Every spark ever earned. */
  earned: number;
  speed: Speed;
  sound: boolean;
}

export const freshSave = (): Save => ({ sparks: 0, levels: noLevels(), bestWave: 0, runs: 0, earned: 0, speed: 1, sound: true });

const whole = (n: unknown, max = Number.MAX_SAFE_INTEGER) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.floor(n)) : 0);

/** A save read back, with anything odd in it put right. */
export function cleanSave(raw: unknown): Save {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Save, unknown>>;
  const levels = noLevels();
  const got = (v.levels && typeof v.levels === 'object' ? v.levels : {}) as Record<string, unknown>;
  for (const id of UPGRADE_IDS) levels[id] = whole(got[id], UPGRADES[id].max);
  return {
    sparks: whole(v.sparks),
    levels,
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
    return cleanSave(raw ? JSON.parse(raw) : null);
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

/** Buys the next level of an upgrade, if it's open and you have the sparks; the new save, or null. */
export function buy(save: Save, id: UpgradeId): Save | null {
  const price = costOf(id, save.levels[id]);
  if (price === null || price > save.sparks || !isUnlocked(id, save.bestWave)) return null;
  return { ...save, sparks: save.sparks - price, levels: { ...save.levels, [id]: save.levels[id] + 1 } };
}

/** How many upgrades you could buy one level of right now. */
export function affordable(save: Save): number {
  return UPGRADE_IDS.filter((id) => {
    const c = costOf(id, save.levels[id]);
    return c !== null && c <= save.sparks && isUnlocked(id, save.bestWave);
  }).length;
}

/**
 * Banks a run's sparks so far: `banked` is how many of this run's were banked already.
 * Returns the new save; call it as the run goes and once more at its end.
 */
export function bank(save: Save, runSparks: number, banked: number, wave: number): Save {
  const add = Math.max(0, Math.floor(runSparks) - banked);
  return { ...save, sparks: save.sparks + add, earned: save.earned + add, bestWave: Math.max(save.bestWave, wave) };
}
