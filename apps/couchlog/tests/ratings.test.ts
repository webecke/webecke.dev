import { describe, expect, it } from 'vitest';
import type { CouchShow, EpisodeRating } from '../shared/types';
import { averageFor, episodeAverage, isFinished, myEpisodeStars, outOfFive } from '../src/lib/ratings';

const cs = (watched: CouchShow['watched']): CouchShow => ({
  show: { id: 'gg', title: 'Gilmore Girls', year: 2000, poster: null, canEdit: false, seasons: [{ episodes: ['', '', ''] }, { episodes: ['', ''] }] },
  color: '#EF5B6E',
  plan: null,
  watched,
  addedAt: '2026-12-01T00:00:00Z',
  queued: false,
});
const r = (season: number, episode: number, userId: string, stars: number, showId = 'gg'): EpisodeRating => ({ showId, season, episode, userId, stars });

describe('the Slick theme ratings math', () => {
  it('counts a show as finished only with every episode watched', () => {
    expect(isFinished(cs({ s1: [1, 2, 3], s2: [1] }))).toBe(false);
    expect(isFinished(cs({ s1: [1, 2, 3], s2: [1, 2] }))).toBe(true);
    expect(isFinished({ ...cs({}), show: { ...cs({}).show, seasons: [] } })).toBe(false);
  });

  it("averages the episodes everyone rated, or one person's, leaving out episodes not watched and other shows", () => {
    const ratings = [r(1, 1, 'sam', 8), r(1, 1, 'alex', 5), r(1, 2, 'sam', 9), r(2, 1, 'sam', 2), r(1, 1, 'sam', 10, 'gf')];
    const show = cs({ s1: [1, 2] }); // S2 E1 was unmarked since: its stale rating doesn't count
    expect(episodeAverage(ratings, show)).toEqual({ mean: 22 / 3, stars: 7, count: 3 });
    expect(episodeAverage(ratings, show, 'sam')).toEqual({ mean: 8.5, stars: 9, count: 2 });
    expect(episodeAverage(ratings, show, 'robin')).toBeNull();
    expect(outOfFive(22 / 3)).toBe('3.7');
  });

  it("averages a diary day's episodes and finds your own stars", () => {
    const ratings = [r(1, 1, 'sam', 8), r(1, 1, 'alex', 6), r(1, 2, 'sam', 3), r(1, 3, 'sam', 10)];
    expect(
      averageFor(ratings, 'gg', [
        { season: 1, episode: 1 },
        { season: 1, episode: 2 },
      ]),
    ).toEqual({ mean: 17 / 3, stars: 6, count: 3 });
    expect(averageFor(ratings, 'gf', [{ season: 1, episode: 1 }])).toBeNull();
    expect(myEpisodeStars(ratings, 'alex', 'gg', 1, 1)).toBe(6);
    expect(myEpisodeStars(ratings, 'alex', 'gg', 1, 2)).toBeNull();
  });
});
