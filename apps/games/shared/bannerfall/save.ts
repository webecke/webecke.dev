/**
 * What Bannerfall keeps (`games:bannerfall:v1`): each campaign battle's best stars, the
 * forge levels bought with honor, your three decks and which one you play (`loadout` is
 * always that deck), and how many battles you've won and fought.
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
  /** The deck you play: always the same as `decks[deck]`. */
  loadout: Fighter[];
  /** Your saved decks, and which one you play. */
  decks: Fighter[][];
  deck: number;
  won: number;
  fought: number;
}

/** How many decks you can keep. */
export const DECKS = 3;

export const emptyProgress = (): Progress => ({ stars: BATTLES.map(() => 0), forge: {}, loadout: [...DEFAULT_LOADOUT], decks: Array.from({ length: DECKS }, () => [...DEFAULT_LOADOUT]), deck: 0, won: 0, fought: 0 });

/** Saves a deck in slot i (the one you play stays the same unless it's that one). */
export function setDeck(p: Progress, i: number, deck: Fighter[]): Progress {
  const decks = p.decks.map((d, j) => (j === i ? cleanLoadout(deck) : d));
  return { ...p, decks, loadout: decks[p.deck]! };
}

/** Plays deck i from now on. */
export const playDeck = (p: Progress, i: number): Progress => (i >= 0 && i < p.decks.length ? { ...p, deck: i, loadout: p.decks[i]! } : p);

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
  const loadout = cleanLoadout(r.loadout);
  const deck = count(r.deck, DECKS - 1);
  // Saves from before decks had only the loadout: it becomes the first deck.
  const decks = Array.from({ length: DECKS }, (_, i) => (Array.isArray(r.decks) && Array.isArray(r.decks[i]) ? cleanLoadout(r.decks[i]) : i === deck ? loadout : [...DEFAULT_LOADOUT]));
  const p: Progress = { stars, forge, loadout: decks[deck]!, decks, deck, won: count(r.won, 999_999), fought: count(r.fought, 999_999) };
  // A forge bought with more honor than the stars give (an edited save) is dropped.
  if (honorLeft(p) < 0) p.forge = {};
  return p;
}

/** Two copies put together: the best of each. The decks are the first copy's. */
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
    decks: a.decks,
    deck: a.deck,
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
