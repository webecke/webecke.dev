/**
 * The arcade games' personal best (Dungeon Dash, Parry, Spell Slinger, Tiles, Buzzy Bee, Puppy Patch, Turkey Trot, Conductor):
 * an account save each (`<game>-best`), so a best follows the person who set it, on any
 * phone, and on a shared phone each person has their own. Spellweave left the arcade
 * games and has none.
 */
import type { ArcadeGame } from './arcade';
import type { SaveId, SaveSpec } from './saves';

export interface Best {
  score: number;
  /** How far that run got (what it counts is the game's own: `REACHED_LABEL`). */
  reached: number;
}

/** The arcade games with a personal best, and its save's id. */
export const BEST_SAVES = {
  dash: 'dash-best',
  parry: 'parry-best',
  slinger: 'slinger-best',
  tiles: 'tiles-best',
  buzzybee: 'buzzybee-best',
  puppatch: 'puppatch-best',
  turkeytrot: 'turkeytrot-best',
  'conductor-meadow': 'conductor-meadow-best',
  'conductor-mesa': 'conductor-mesa-best',
  'conductor-harbor': 'conductor-harbor-best',
  'conductor-spiral': 'conductor-spiral-best',
  'conductor-central': 'conductor-central-best',
} as const satisfies Partial<Record<ArcadeGame, SaveId>>;

export type BestGame = keyof typeof BEST_SAVES;
export const hasBest = (game: ArcadeGame): game is BestGame => Object.hasOwn(BEST_SAVES, game);

const count = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null);

/** The better of two runs: the higher score, then the further one. */
export const better = (a: Best, b: Best): Best => (b.score > a.score || (b.score === a.score && b.reached > a.reached) ? b : a);

export const ARCADE_BEST: SaveSpec<Best | null> = {
  // A run that scored nothing was never kept, so no score is no best.
  parse(raw) {
    const v = raw as Partial<Best> | null;
    const score = count(v?.score);
    if (!score) return null;
    return { score, reached: count(v?.reached) ?? 0 };
  },
  merge(a, b) {
    if (!a || !b) return a ?? b;
    return better(a, b);
  },
};
