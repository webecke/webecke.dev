/**
 * Favorites: the games each person starred, an account save (`favorites`,
 * shared/saves.ts), so they follow them to another phone. No React.
 *
 * Each game keeps its own note: starred or not, and when that was last changed. When two
 * phones disagree, the newer note wins for that game, so un-starring on one phone sticks
 * instead of coming back from the other. The list is in the order the games were starred.
 */
import { isGameId, type GameId } from './games';
import { whole, type SaveSpec } from './saves';

export interface Favorite {
  on: boolean;
  /** When it was last starred or un-starred (ms since 1970, the phone's clock). */
  at: number;
}

export interface Favorites {
  games: Partial<Record<GameId, Favorite>>;
}

export const emptyFavorites = (): Favorites => ({ games: {} });

export function cleanFavorites(raw: unknown): Favorites {
  const games = raw && typeof raw === 'object' ? (raw as { games?: unknown }).games : null;
  if (!games || typeof games !== 'object') return emptyFavorites();
  const out: Favorites = { games: {} };
  for (const [id, v] of Object.entries(games)) {
    if (!isGameId(id) || !v || typeof v !== 'object') continue;
    out.games[id] = { on: (v as Favorite).on === true, at: whole((v as Favorite).at) };
  }
  return out;
}

/** For each game, the newer note; the same time, starred. */
export function mergeFavorites(a: Favorites, b: Favorites): Favorites {
  const out: Favorites = { games: { ...a.games } };
  for (const [id, v] of Object.entries(b.games) as [GameId, Favorite][]) {
    const mine = out.games[id];
    if (!mine || v.at > mine.at || (v.at === mine.at && v.on)) out.games[id] = v;
  }
  return out;
}

export const FAVORITES_SAVE: SaveSpec<Favorites> = { parse: cleanFavorites, merge: mergeFavorites };

/** The starred games, first starred first. */
export function favoriteIds(f: Favorites): GameId[] {
  return (Object.entries(f.games) as [GameId, Favorite][])
    .filter(([, v]) => v.on)
    .sort((x, y) => x[1].at - y[1].at)
    .map(([id]) => id);
}

export const isFavorite = (f: Favorites, id: GameId) => f.games[id]?.on === true;

/** Stars or un-stars a game. `now` never goes back: a change always beats the note it replaces. */
export function setFavorite(f: Favorites, id: GameId, on: boolean, now: number): Favorites {
  const at = Math.max(whole(now), (f.games[id]?.at ?? 0) + 1);
  return { games: { ...f.games, [id]: { on, at } } };
}
