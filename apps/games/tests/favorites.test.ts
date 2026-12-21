// Favorites (shared/favorites.ts): reading one back, and two phones' copies put together.
import { describe, expect, it } from 'vitest';
import { cleanFavorites, emptyFavorites, favoriteIds, isFavorite, mergeFavorites, setFavorite } from '../shared/favorites';

describe('favorites', () => {
  it('lists the starred games, first starred first', () => {
    let f = emptyFavorites();
    f = setFavorite(f, 'chess', true, 200);
    f = setFavorite(f, 'waddle', true, 100);
    f = setFavorite(f, 'birdle', true, 300);
    f = setFavorite(f, 'birdle', false, 400);
    expect(favoriteIds(f)).toEqual(['waddle', 'chess']);
    expect(isFavorite(f, 'birdle')).toBe(false);
  });

  it('keeps a change newer than the note it replaces, even if the clock went back', () => {
    const f = setFavorite(setFavorite(emptyFavorites(), 'tack', true, 500), 'tack', false, 100);
    expect(f.games.tack).toEqual({ on: false, at: 501 });
  });

  it('drops games it does not know, and anything odd', () => {
    expect(cleanFavorites(null)).toEqual(emptyFavorites());
    expect(cleanFavorites({ games: { nope: { on: true, at: 1 }, tack: { on: 'yes', at: -4 }, chess: 7 } })).toEqual({ games: { tack: { on: false, at: 0 } } });
  });

  it('puts two phones together game by game, the newer change winning', () => {
    const phone1 = { games: { tack: { on: false, at: 300 }, chess: { on: true, at: 100 } } };
    const phone2 = { games: { tack: { on: true, at: 200 }, maki: { on: true, at: 150 }, chess: { on: true, at: 100 } } };
    const both = mergeFavorites(phone1, phone2);
    // Un-starred on one phone after it was starred on the other: it stays un-starred.
    expect(favoriteIds(both)).toEqual(['chess', 'maki']);
    expect(mergeFavorites(phone2, phone1)).toEqual(both);
  });
});
