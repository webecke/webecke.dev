/**
 * The Slick theme's ratings math, kept apart from the page so it can be tested. Stars are
 * half stars, 1 (½) to 10 (5). A show gets its own stars only once the couch has watched
 * every episode; until then it's known by its episodes' average.
 */
import { stats } from '../../shared/progress';
import type { CouchShow, EpisodeRating } from '../../shared/types';

/** Whether the couch has watched every episode of the show. */
export function isFinished(cs: CouchShow): boolean {
  const st = stats(cs.show, cs.watched);
  return st.total > 0 && st.watched === st.total;
}

export interface EpisodeAverage {
  /** The exact mean, in half stars (1–10). */
  mean: number;
  /** The mean rounded to the nearest half star, for drawing stars. */
  stars: number;
  /** How many ratings it's from. */
  count: number;
}

const watchedEp = (cs: CouchShow, r: EpisodeRating) => r.showId === cs.show.id && (cs.watched['s' + r.season] ?? []).includes(r.episode);

/** The episodes' average: everyone's, or one person's; only episodes still watched count. Null with none rated. */
export function episodeAverage(ratings: EpisodeRating[], cs: CouchShow, userId?: string): EpisodeAverage | null {
  return averageOf(ratings.filter((r) => watchedEp(cs, r) && (userId === undefined || r.userId === userId)));
}

/** Everyone's average for some episodes of a show (a day in the diary). */
export function averageFor(ratings: EpisodeRating[], showId: string, eps: { season: number; episode: number }[]): EpisodeAverage | null {
  const want = new Set(eps.map((e) => `${e.season}:${e.episode}`));
  return averageOf(ratings.filter((r) => r.showId === showId && want.has(`${r.season}:${r.episode}`)));
}

/** One person's stars for one episode, or null. */
export function myEpisodeStars(ratings: EpisodeRating[], userId: string, showId: string, season: number, episode: number): number | null {
  return ratings.find((r) => r.userId === userId && r.showId === showId && r.season === season && r.episode === episode)?.stars ?? null;
}

function averageOf(rs: EpisodeRating[]): EpisodeAverage | null {
  if (!rs.length) return null;
  const mean = rs.reduce((n, r) => n + r.stars, 0) / rs.length;
  return { mean, stars: Math.round(mean), count: rs.length };
}

/** "3.8" out of 5, from a mean in half stars. */
export const outOfFive = (mean: number) => (mean / 2).toFixed(1);
