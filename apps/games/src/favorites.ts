/**
 * Favorites on the phone (shared/favorites.ts): an account save, so they follow each
 * person to another phone. `useFavorites()` gives the starred games and a toggle, and
 * every page using it (the front page, the header's star) updates together.
 */
import { useCallback, useEffect, useState } from 'react';
import { useUser } from '@webecke/sdk/react';
import { FAVORITES_SAVE, favoriteIds, isFavorite, setFavorite, type Favorites } from '../shared/favorites';
import type { GameId } from '../shared/games';
import { SAVE_ADOPTED, localSave } from './saves';

const save = localSave('favorites', FAVORITES_SAVE);

/** Fired on window when this phone's favorites change. */
const CHANGED = 'games:favorites';

export const loadFavorites = (): Favorites => save.load();

export function toggleFavorite(id: GameId, now = Date.now()): boolean {
  const f = save.load();
  const on = !isFavorite(f, id);
  save.store(setFavorite(f, id, on, now));
  window.dispatchEvent(new Event(CHANGED));
  return on;
}

export function useFavorites() {
  const { user } = useUser();
  const [favorites, setFavorites] = useState<Favorites>(loadFavorites);
  useEffect(() => {
    const reread = () => setFavorites(loadFavorites());
    // Someone signing in claims the guest's stars, or the account's copy came in.
    reread();
    const adopted = (e: Event) => {
      if ((e as CustomEvent).detail === 'favorites') reread();
    };
    window.addEventListener(CHANGED, reread);
    window.addEventListener(SAVE_ADOPTED, adopted);
    return () => {
      window.removeEventListener(CHANGED, reread);
      window.removeEventListener(SAVE_ADOPTED, adopted);
    };
  }, [user?.id]);
  const toggle = useCallback((id: GameId) => toggleFavorite(id), []);
  return { ids: favoriteIds(favorites), has: (id: GameId) => isFavorite(favorites, id), toggle };
}
