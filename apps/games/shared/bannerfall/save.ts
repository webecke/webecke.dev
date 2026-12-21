/**
 * What Bannerfall keeps (`games:bannerfall:v1`): each campaign battle's best stars, the
 * forge levels bought with honor, your loadout, and how many battles you've won and fought.
 * An account save (shared/saves.ts): on the phone for each person, and in their account
 * once they're signed in. No storage here: the page keeps it (src/games/bannerfall/storage.ts).
 */
import type { SaveSpec } from '../saves';
import { BATTLES, HONOR_PER_STAR, unlockedTroops } from './campaign';
import { DEFAULT_LOADOUT, FIGHTERS, FORGE_COST, MAX_FORGE, cleanLoadout, type Fighter } from './troops';

export interface Progress {
  /** Best stars (0 to 3) for each campaign battle, in order. */
  stars: number[];
  /** Forge levels bought (2 or 3); missing is level 1. */
  forge: Partial<Record<Fighter, number>>;
  loadout: Fighter[];
  won: number;
  fought: number;
}

export const emptyProgress = (): Progress => ({ stars: BATTLES.map(() => 0), forge: {}, loadout: [...DEFAULT_LOADOUT], won: 0, fought: 0 });

const count = (v: unknown, max: number) => (Number.isInteger(v) && (v as number) >= 0 ? Math.min(max, v as number) : 0);

export function parseProgress(raw: unknown): Progress {
  if (!raw || typeof raw !== 'object') return emptyProgress();
  const r = raw as { [k: string]: unknown };
  const stars = BATTLES.map((_, i) => (Array.isArray(r.stars) ? count(r.stars[i], 3) : 0));
  const forge: Partial<Record<Fighter, number>> = {};
  if (r.forge && typeof r.forge === 'object') {
    for (const f of FIGHTERS) {
      const v = count((r.forge as Record<string, unknown>)[f], MAX_FORGE);
      if (v >= 2) forge[f] = v;
    }
  }
  const p: Progress = { stars, forge, loadout: cleanLoadout(r.loadout), won: count(r.won, 999_999), fought: count(r.fought, 999_999) };
  // A forge bought with more honor than the stars give (an edited save) is dropped.
  if (honorLeft(p) < 0) p.forge = {};
  return p;
}

/** Two copies put together: the best of each. The loadout is the first copy's. */
export function mergeProgress(a: Progress, b: Progress): Progress {
  const forge: Partial<Record<Fighter, number>> = {};
  for (const f of FIGHTERS) {
    const v = Math.max(a.forge[f] ?? 1, b.forge[f] ?? 1);
    if (v >= 2) forge[f] = v;
  }
  const merged: Progress = {
    stars: a.stars.map((s, i) => Math.max(s, b.stars[i] ?? 0)),
    forge,
    loadout: a.loadout,
    won: Math.max(a.won, b.won),
    fought: Math.max(a.fought, b.fought),
  };
  // Two phones each spending honor on different troops could add up to more than the stars give.
  return honorLeft(merged) < 0 ? { ...merged, forge: honorLeft({ ...merged, forge: a.forge }) >= 0 ? a.forge : {} } : merged;
}

export const totalStars = (p: Progress) => p.stars.reduce((n, s) => n + s, 0);

/** Honor spent on the forge so far. */
export function honorSpent(p: Pick<Progress, 'forge'>): number {
  let n = 0;
  for (const f of FIGHTERS) {
    const v = p.forge[f] ?? 1;
    if (v >= 2) n += FORGE_COST[2];
    if (v >= 3) n += FORGE_COST[3];
  }
  return n;
}

export const honorLeft = (p: Progress) => totalStars(p) * HONOR_PER_STAR - honorSpent(p);

/** Battle n (1 to 12) is open once the one before it is won. */
export const battleOpen = (p: Progress, n: number) => n === 1 || (p.stars[n - 2] ?? 0) > 0;

export const unlocked = (p: Progress): Fighter[] => unlockedTroops((n) => (p.stars[n - 1] ?? 0) > 0);

/** Records a campaign battle: the best stars, and a win or a loss. */
export function finishBattle(p: Progress, n: number, stars: number): Progress {
  const next = { ...p, stars: p.stars.map((s, i) => (i === n - 1 ? Math.max(s, stars) : s)), fought: p.fought + 1, won: p.won + (stars > 0 ? 1 : 0) };
  return next;
}

/** Records a battle that isn't in the campaign (against the computer, together or online). */
export const finishOther = (p: Progress, won: boolean): Progress => ({ ...p, fought: p.fought + 1, won: p.won + (won ? 1 : 0) });

/** Buys the next forge level for a troop, if there's honor for it. Null if not. */
export function forgeUp(p: Progress, f: Fighter): Progress | null {
  const now = p.forge[f] ?? 1;
  if (now >= MAX_FORGE) return null;
  const cost = FORGE_COST[(now + 1) as 2 | 3];
  if (honorLeft(p) < cost) return null;
  return { ...p, forge: { ...p.forge, [f]: now + 1 } };
}

/** Bannerfall's account save (shared/saves.ts). */
export const BANNERFALL_SAVE: SaveSpec<Progress> = { parse: parseProgress, merge: mergeProgress };
