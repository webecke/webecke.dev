/**
 * Waddles' account save (shared/saves.ts): how far you've got and your best times, kept
 * for each person on the phone and in their account once they're signed in. The furthest
 * level also goes to the leader birds (`/api/waddle/progress`), as before.
 *
 * **Wipes.** When levels from some point on get new boards, everyone past that point
 * starts again there: a wipe. Each wipe has a name and the level it takes people back
 * to (`WIPES`, oldest first). A save remembers the last wipe it went through (`wipe`);
 * reading one that's missing a wipe applies it (the level comes back to `toLevel`, and
 * the best times from `toLevel` on go), wherever the copy comes from: this phone the
 * first time it runs the new page, the account, another phone, or a page still running
 * from before. Solves and progress sent to the leader birds carry the name too, and the
 * server turns away anything from a wiped level that doesn't. To wipe again, add a line
 * to `WIPES` and a migration for the server's tables (see migrations/0024).
 */
import type { SaveSpec } from './saves';
import { MAX_LEVEL } from './waddle-board';

export interface Wipe {
  /** Its name, kept in saves and sent with solves. Never reuse one. */
  name: string;
  /** Everyone past this level comes back to it; times on it and after it go. */
  toLevel: number;
}

/** Every wipe, oldest first. */
export const WIPES: readonly Wipe[] = [
  // Levels from 50 got mixed sizes and hard levels (src/games/waddle/levels.ts).
  { name: 'level-50-2026-12', toLevel: 50 },
];

/** The newest wipe's name: what new saves, rounds and solves are stamped with. */
export const LATEST_WIPE: string | undefined = WIPES.at(-1)?.name;

/**
 * The wipes something stamped with `name` hasn't been through. Nothing stamped means
 * every wipe. A name this code doesn't know comes from a newer page, which has been
 * through every wipe this code knows.
 */
export function wipesSince(name: unknown): readonly Wipe[] {
  if (typeof name !== 'string') return WIPES;
  const i = WIPES.findIndex((w) => w.name === name);
  return i < 0 ? [] : WIPES.slice(i + 1);
}

/** Whether something on `level` stamped with `name` was wiped since: from a board that's gone. */
export function levelWiped(level: number, name: unknown): boolean {
  return wipesSince(name).some((w) => level >= w.toLevel);
}

/** The highest level solved, with the wipes since `name` applied. */
export function solvedAfterWipes(solved: number, name: unknown): number {
  return wipesSince(name).reduce((s, w) => Math.min(s, w.toLevel - 1), solved);
}

export interface WaddleSave {
  /** The highest level you can play: one past the last one you solved. */
  level: number;
  /** Fastest solve in seconds, by round key (`level:12`, `daily:2026-12-13`). */
  best: Record<string, number>;
  /** The last wipe this save went through. */
  wipe?: string;
}

const level = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(MAX_LEVEL + 1, Math.floor(v)) : 1);

/** "level:12" as 12, or null for anything else. */
const levelOf = (key: string): number | null => {
  const m = key.match(/^level:(\d+)$/);
  return m ? Number(m[1]) : null;
};

/** A save read back, with any wipe it missed applied. */
export function parseWaddle(raw: unknown): WaddleSave {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const since = wipesSince(r.wipe);
  const best: Record<string, number> = {};
  if (r.best && typeof r.best === 'object' && !Array.isArray(r.best)) {
    for (const [k, v] of Object.entries(r.best)) {
      if (k === '__proto__' || typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue;
      const n = levelOf(k);
      if (n !== null && since.some((w) => n >= w.toLevel)) continue;
      best[k] = v;
    }
  }
  const save: WaddleSave = { level: since.reduce((l, w) => Math.min(l, w.toLevel), level(r.level)), best };
  // Stamped with the newest wipe it's been through: a newer page's own name, or this code's newest.
  const wipe = typeof r.wipe === 'string' && since.length === 0 ? r.wipe : LATEST_WIPE;
  if (wipe !== undefined) save.wipe = wipe;
  return save;
}

/** The furthest level, and the fastest time on every round either has. */
export function mergeWaddle(a: WaddleSave, b: WaddleSave): WaddleSave {
  const best = { ...a.best };
  for (const [k, v] of Object.entries(b.best)) best[k] = Object.hasOwn(best, k) ? Math.min(best[k]!, v) : v;
  const merged: WaddleSave = { level: Math.max(a.level, b.level), best };
  // Both have been through every wipe this code knows (parse saw to it); a name it
  // doesn't know is a newer page's, so that one is kept.
  const wipe = [a.wipe, b.wipe].find((w) => w !== undefined && !WIPES.some((k) => k.name === w)) ?? a.wipe ?? b.wipe;
  if (wipe !== undefined) merged.wipe = wipe;
  return merged;
}

export const WADDLE_SAVE: SaveSpec<WaddleSave> = {
  parse: parseWaddle,
  merge: mergeWaddle,
  // A copy from before a wipe never replaces the account's, even when it grew from it:
  // a page still running from before could have carried on past the wipe's level on the
  // old boards. It's merged instead, wiped, so it can't set anyone back.
  stale: (raw) => wipesSince((raw as { wipe?: unknown } | null)?.wipe).length > 0,
};
