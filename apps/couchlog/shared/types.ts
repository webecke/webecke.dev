/** Types and limits used by both the page (src/) and the Worker (worker/). */

export const LIMITS = {
  title: 120,
  episodeTitle: 200,
  seasonLabel: 60,
  seasons: 60,
  episodesPerSeason: 300,
  couchName: 60,
  couchesPerPerson: 20,
  peoplePerCouch: 20,
  /** People waiting for an answer on one couch. */
  requestsPerCouch: 50,
  showsPerCouch: 100,
  moviesPerCouch: 500,
  watchesPerMovie: 100,
  email: 254,
  /** Episodes a couch's history sends, newest first. */
  history: 20_000,
} as const;

/** Show colors. `on` is the text color that reads on it. */
export const PALETTE = [
  { c: '#EF5B6E', on: '#FFFFFF' },
  { c: '#1FA59A', on: '#FFFFFF' },
  { c: '#4C7BEA', on: '#FFFFFF' },
  { c: '#9B5DE5', on: '#FFFFFF' },
  { c: '#F2A922', on: '#2A1F3D' },
  { c: '#6DBB4A', on: '#1F2A15' },
] as const;
export const COLORS: readonly string[] = PALETTE.map((p) => p.c);

/** A season in the catalog. A label marks a special (e.g. "A Year in the Life"). */
export interface Season {
  label?: string;
  episodes: string[];
}

/** A show in the shared catalog. */
export interface Show {
  id: string;
  title: string;
  year: number | null;
  seasons: Season[];
  /** Its TVmaze poster path (see shared/tvmaze.ts), or null. */
  poster: string | null;
  /** Did the signed-in person add it (so they may edit it)? */
  canEdit: boolean;
}

/** A catalog search result: enough to pick one, without every episode title. */
export interface ShowSummary {
  id: string;
  title: string;
  year: number | null;
  seasonCount: number;
  episodeCount: number;
  poster: string | null;
}

/** A movie in the shared catalog. */
export interface Movie {
  id: string;
  title: string;
  year: number | null;
  /** Minutes. */
  runtime: number | null;
  /** Its TMDB poster file (see shared/tmdb.ts), or null. */
  poster: string | null;
}

/** A catalog search result for movies. */
export type MovieSummary = Movie;

/** One time a couch watched a movie. */
export interface MovieWatch {
  id: string;
  /** YYYY-MM-DD */
  on: string;
}

export interface CouchMovie {
  movie: Movie;
  addedAt: string;
  /** Newest first. Empty: on the couch's list, not watched yet. */
  watches: MovieWatch[];
}

export interface Plan {
  /** YYYY-MM-DD */
  start: string;
  /** 0-based index across the whole show of the episode the plan starts at. */
  from: number;
  mode: 'rate' | 'end';
  /** Episodes per `per` (mode "rate"). */
  n: number;
  per: 'day' | 'week' | 'month';
  /** YYYY-MM-DD (mode "end"). */
  end: string | null;
  /** How the schedule is grouped. */
  view: 'week' | 'month';
}

/** Season key "s<1-based>" → sorted 1-based episode numbers. */
export type Watched = Record<string, number[]>;

export interface CouchShow {
  show: Show;
  color: string;
  plan: Plan | null;
  watched: Watched;
  addedAt: string;
  /** On the couch's watchlist, not started yet (kept off the shelf). */
  queued: boolean;
}

/** One person's stars for a show or movie on a couch, in half stars: 1 is ½, 10 is 5. */
export interface Rating {
  kind: 'show' | 'movie';
  id: string;
  userId: string;
  stars: number;
}

/** One person's stars for one episode they've watched, in half stars: 1 is ½, 10 is 5. */
export interface EpisodeRating {
  showId: string;
  /** 1-based */
  season: number;
  /** 1-based */
  episode: number;
  userId: string;
  stars: number;
}

/** One episode marked watched: who marked it, and when (an ISO time). */
export interface EpisodeWatch {
  showId: string;
  /** 1-based */
  season: number;
  /** 1-based */
  episode: number;
  by: string;
  at: string;
}

/** A couch's watch history, for the home's diary and stats. */
export interface History {
  /** Newest first. */
  episodes: EpisodeWatch[];
  /** Minutes per episode for each show on the couch, or null when nobody knows. */
  runtimes: Record<string, number | null>;
}

export interface Member {
  userId: string;
  /**
   * The name they had when they last opened Couch Log: blank for someone added from the
   * people search who hasn't been in yet. The page shows the SDK's current name instead
   * (src/lib/useMembers.ts).
   */
  name: string;
  picture: string | null;
  role: 'owner' | 'member';
}

/**
 * Who can find a couch: only the people on it (private), or also people who share a
 * webecke.dev group with its owner, who ask to join (invite) or just join (open).
 */
export type Visibility = 'private' | 'invite' | 'open';
export const VISIBILITIES: readonly Visibility[] = ['private', 'invite', 'open'];

export interface CouchSummary {
  id: string;
  name: string;
  role: 'owner' | 'member';
  people: number;
  /** People asking to join (only counted for the owner; 0 for everyone else). */
  requests: number;
}

/** A couch someone could join: its owner shares a group with them, and it isn't private. */
export interface FoundCouch {
  id: string;
  name: string;
  visibility: 'invite' | 'open';
  ownerId: string;
  people: number;
  /** Has this person already asked to join it? */
  requested: boolean;
}

export interface Couch {
  id: string;
  name: string;
  role: 'owner' | 'member';
  visibility: Visibility;
  currentShowId: string | null;
  members: Member[];
  /** Emails added by the owner who haven't signed in yet. */
  invites: string[];
  /** User ids of people asking to join, oldest first (only the owner sees them). */
  requests: string[];
  shows: CouchShow[];
  movies: CouchMovie[];
  ratings: Rating[];
  /** Episode ratings; a show's own stars wait until it's finished. */
  episodeRatings: EpisodeRating[];
}
