/**
 * What Gatecrash keeps between runs: levels won (and their stars), coins, and the three
 * upgrades coins buy. Coins come from every run, won or lost, so a level that beats you
 * still leaves you a little stronger for the next go. No storage here: the page keeps it
 * (src/games/gatecrash/storage.ts).
 */
import type { SaveSpec } from '../saves';
import { START_BAND, isLevelNumber } from './levels';

/** How many levels the home list shows at least, locked ones included. Levels carry on past it. */
export const LEVELS_SHOWN = 24;
/** How many locked levels ahead the list always shows, so there's always more to see coming. */
export const LEVELS_AHEAD = 8;

export const UPGRADES = ['band', 'bows', 'loot'] as const;
export type Upgrade = (typeof UPGRADES)[number];
export const UPGRADE_MAX = 10;

export const UPGRADE_INFO: Record<Upgrade, { name: string; what: (level: number) => string }> = {
  band: { name: 'Bigger band', what: (n) => `Start with ${START_BAND + n} archers` },
  bows: { name: 'Stronger bows', what: (n) => `Arrows hit ${Math.round(bowPower(n) * 100 - 100)}% harder` },
  loot: { name: 'Deeper pockets', what: (n) => `${Math.round(lootShare(n) * 100 - 100)}% more coins` },
};

export interface Progress {
  /** Stars on each level won (1 to 3), by level number. */
  stars: Record<number, 1 | 2 | 3>;
  coins: number;
  upgrades: Record<Upgrade, number>;
}

export const emptyProgress = (): Progress => ({ stars: {}, coins: 0, upgrades: { band: 0, bows: 0, loot: 0 } });

/** The arrow damage multiplier at a bow level. */
export const bowPower = (n: number) => 1 + 0.12 * n;
/** The coin multiplier at a loot level. */
export const lootShare = (n: number) => 1 + 0.15 * n;
/** Archers at the start, with the band upgrade. */
export const startBand = (p: Progress) => START_BAND + p.upgrades.band;

/** What the next level of an upgrade costs (or null at the top). */
export function upgradeCost(which: Upgrade, level: number): number | null {
  if (level >= UPGRADE_MAX) return null;
  const base = which === 'band' ? 20 : which === 'bows' ? 15 : 12;
  return Math.round(base * Math.pow(1.6, level));
}

/** Buys an upgrade's next level if there are coins for it; returns the new progress (or the same one). */
export function buy(p: Progress, which: Upgrade): Progress {
  const cost = upgradeCost(which, p.upgrades[which]);
  if (cost === null || p.coins < cost) return p;
  return { ...p, coins: p.coins - cost, upgrades: { ...p.upgrades, [which]: p.upgrades[which] + 1 } };
}

/** Coins a run earns: what was picked up on the road, and for a win the level's purse and a coin for every 3 archers left. */
export function runCoins(p: Progress, run: { level: number; won: boolean; picked: number; leftover: number }): number {
  const base = run.picked + (run.won ? 10 + 2 * run.level + Math.floor(run.leftover / 3) : 0);
  return Math.round(base * lootShare(p.upgrades.loot));
}

/** Levels won in a row from level 1: the next one is open. */
export function levelsDone(p: Progress): number {
  let n = 0;
  while (p.stars[n + 1]) n++;
  return n;
}

/** The next level to play: one past the furthest won in a row. There is no last level. */
export const nextLevel = (p: Progress) => levelsDone(p) + 1;

/**
 * The last level number the home list shows: every level up through the next one you
 * can play, then locked ones ahead, and at least LEVELS_SHOWN. The list grows as you win.
 */
export function levelsListed(next: number): number {
  const n = isLevelNumber(next) ? next : 1;
  return Math.max(LEVELS_SHOWN, n + LEVELS_AHEAD);
}

/** Whether a level can be played: the first, or one after a level won. */
export const isOpen = (p: Progress, level: number) => isLevelNumber(level) && (level === 1 || !!p.stars[level - 1]);

/** Adds a finished run to the progress: its coins, and its stars if it was won (keeping the best). */
export function finishRun(p: Progress, run: { level: number; won: boolean; picked: number; leftover: number; stars: 1 | 2 | 3 | 0 }): { progress: Progress; coins: number } {
  const coins = runCoins(p, run);
  const stars = { ...p.stars };
  if (run.won && run.stars > 0) stars[run.level] = Math.max(stars[run.level] ?? 0, run.stars) as 1 | 2 | 3;
  return { progress: { ...p, stars, coins: Math.min(999_999, p.coins + coins) }, coins };
}

/** Reads kept progress, dropping anything that doesn't make sense. */
export function parseProgress(raw: unknown): Progress {
  const out = emptyProgress();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  if (Number.isInteger(r.coins) && (r.coins as number) >= 0) out.coins = Math.min(999_999, r.coins as number);
  if (r.stars && typeof r.stars === 'object') {
    for (const [k, v] of Object.entries(r.stars as Record<string, unknown>)) {
      const level = Number(k);
      if (isLevelNumber(level) && String(level) === k && (v === 1 || v === 2 || v === 3)) out.stars[level] = v;
    }
  }
  if (r.upgrades && typeof r.upgrades === 'object') {
    const u = r.upgrades as Record<string, unknown>;
    for (const which of UPGRADES) {
      const v = u[which];
      if (Number.isInteger(v) && (v as number) >= 0) out.upgrades[which] = Math.min(UPGRADE_MAX, v as number);
    }
  }
  return out;
}

/**
 * Two copies put together (two phones, or a guest's progress claimed on signing in): the
 * most stars on each level, the most coins and each upgrade at its highest. Never less
 * than either.
 */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const stars = { ...a.stars };
  for (const [k, v] of Object.entries(b.stars)) stars[Number(k)] = Math.max(stars[Number(k)] ?? 0, v) as 1 | 2 | 3;
  const upgrades = { ...a.upgrades };
  for (const which of UPGRADES) upgrades[which] = Math.max(a.upgrades[which], b.upgrades[which]);
  return { stars, coins: Math.max(a.coins, b.coins), upgrades };
}

/** Gatecrash's account save (shared/saves.ts). */
export const GATECRASH_SAVE: SaveSpec<Progress> = { parse: parseProgress, merge: mergeProgress };
