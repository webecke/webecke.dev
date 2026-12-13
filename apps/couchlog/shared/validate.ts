/**
 * Checks for what people send. The page uses them to show mistakes early; the Worker
 * uses the same ones so nothing bad is stored.
 */
import { MOVIE_POSTER_FILE, type MovieInput } from './tmdb';
import { POSTER_PATH } from './tvmaze';
import { normalizeColor } from './color';
import { LIMITS, VISIBILITIES, type Plan, type Season, type Visibility } from './types';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Removes control characters and trims. */
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();

/** "The Office (US)" → "theofficeus": for search and for spotting duplicates. */
export function titleKey(title: string): string {
  return title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

export function normalizeEmail(raw: unknown): Result<string> {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!email || email.length > LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail('Enter an email address, like sam@example.com.');
  }
  return { ok: true, value: email };
}

export function validateCouchName(raw: unknown): Result<string> {
  const name = typeof raw === 'string' ? clean(raw) : '';
  if (!name) return fail('Give the couch a name.');
  if (name.length > LIMITS.couchName) return fail(`Keep the name under ${LIMITS.couchName} characters.`);
  return { ok: true, value: name };
}

export function validateVisibility(raw: unknown): Result<Visibility> {
  return VISIBILITIES.includes(raw as Visibility) ? { ok: true, value: raw as Visibility } : fail('Pick private, invite or open.');
}

export function validateColor(raw: unknown): Result<string> {
  const color = normalizeColor(raw);
  return color ? { ok: true, value: color } : fail('Pick a color.');
}

export interface ShowInput {
  title: string;
  year: number | null;
  seasons: Season[];
  /** A TVmaze poster path; left out when changing a show means "keep the one it has". */
  poster?: string | null;
}

export function validateShow(raw: unknown): Result<ShowInput> {
  if (!isObj(raw)) return fail('Send a show.');
  const title = typeof raw.title === 'string' ? clean(raw.title) : '';
  if (!title) return fail('Give the show a name.');
  if (title.length > LIMITS.title) return fail(`Keep the name under ${LIMITS.title} characters.`);
  if (!titleKey(title)) return fail('The name needs at least one letter or number.');

  let year: number | null = null;
  if (raw.year !== null && raw.year !== undefined && raw.year !== '') {
    const y = Number(raw.year);
    if (!Number.isInteger(y) || y < 1930 || y > 2100) return fail('The year should look like 2004.');
    year = y;
  }

  if (!Array.isArray(raw.seasons) || raw.seasons.length === 0) return fail('Add at least one season.');
  if (raw.seasons.length > LIMITS.seasons) return fail(`A show can have up to ${LIMITS.seasons} seasons.`);
  const seasons: Season[] = [];
  for (const [i, s] of raw.seasons.entries()) {
    if (!isObj(s) || !Array.isArray(s.episodes)) return fail(`Season ${i + 1} needs its episodes.`);
    const n = s.episodes.length;
    if (n < 1 || n > LIMITS.episodesPerSeason) return fail(`Season ${i + 1} needs 1 to ${LIMITS.episodesPerSeason} episodes.`);
    const episodes = s.episodes.map((e) => (typeof e === 'string' ? clean(e).slice(0, LIMITS.episodeTitle) : ''));
    const season: Season = { episodes };
    if (typeof s.label === 'string' && clean(s.label)) season.label = clean(s.label).slice(0, LIMITS.seasonLabel);
    seasons.push(season);
  }
  const value: ShowInput = { title, year, seasons };
  if (raw.poster === null) value.poster = null;
  else if (raw.poster !== undefined) {
    if (typeof raw.poster !== 'string' || !POSTER_PATH.test(raw.poster)) return fail("That poster isn't one of TVmaze's.");
    value.poster = raw.poster;
  }
  return { ok: true, value };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (s: unknown): s is string => typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));

/** A watch plan, or null to remove it. `episodeCount` bounds `from`. */
export function validatePlan(raw: unknown, episodeCount: number): Result<Plan | null> {
  if (raw === null) return { ok: true, value: null };
  if (!isObj(raw)) return fail('Send a plan.');
  const mode = raw.mode === 'end' ? 'end' : raw.mode === 'rate' ? 'rate' : null;
  if (!mode) return fail('Pick how to plan it.');
  if (!validDate(raw.start)) return fail('Pick a start date.');
  const from = Number(raw.from ?? 0);
  if (!Number.isInteger(from) || from < 0 || from >= Math.max(1, episodeCount)) return fail('Pick an episode to start from.');
  const per = raw.per === 'day' || raw.per === 'week' || raw.per === 'month' ? raw.per : 'week';
  const view = raw.view === 'month' ? 'month' : 'week';
  let n = Number(raw.n ?? 3);
  let end: string | null = null;
  if (mode === 'rate') {
    if (!Number.isInteger(n) || n < 1 || n > 50) return fail('Pace has to be a whole number from 1 to 50.');
  } else {
    if (!validDate(raw.end)) return fail('Pick a finish date.');
    if (raw.end < raw.start) return fail('The finish date has to be on or after the start date.');
    end = raw.end;
    if (!Number.isInteger(n) || n < 1 || n > 50) n = 3;
  }
  if (mode === 'rate' && validDate(raw.end)) end = raw.end;
  return { ok: true, value: { start: raw.start, from, mode, n, per, end, view } };
}

/** A movie typed in by hand (title and year; runtime optional). */
export function validateMovie(raw: unknown): Result<MovieInput> {
  if (!isObj(raw)) return fail('Send a movie.');
  const title = typeof raw.title === 'string' ? clean(raw.title) : '';
  if (!title) return fail('Give the movie a name.');
  if (title.length > LIMITS.title) return fail(`Keep the name under ${LIMITS.title} characters.`);
  if (!titleKey(title)) return fail('The name needs at least one letter or number.');
  let year: number | null = null;
  if (raw.year !== null && raw.year !== undefined && raw.year !== '') {
    const y = Number(raw.year);
    if (!Number.isInteger(y) || y < 1880 || y > 2100) return fail('The year should look like 1999.');
    year = y;
  }
  let runtime: number | null = null;
  if (raw.runtime !== null && raw.runtime !== undefined && raw.runtime !== '') {
    const r = Number(raw.runtime);
    if (!Number.isInteger(r) || r < 1 || r > 999) return fail('The length should be in minutes, like 107.');
    runtime = r;
  }
  let poster: string | null = null;
  if (raw.poster !== null && raw.poster !== undefined) {
    if (typeof raw.poster !== 'string' || !MOVIE_POSTER_FILE.test(raw.poster)) return fail("That poster isn't one of TMDB's.");
    poster = raw.poster;
  }
  return { ok: true, value: { title, year, runtime, poster } };
}

/**
 * The day a couch watched a movie: a real date, not before 1900 and not in the future.
 * "Today" is the person's own (their phone sends it), so a day of slack covers time zones
 * ahead of the server's.
 */
export function validateWatchDate(raw: unknown, now = Date.now()): Result<string> {
  // A real day: Date.parse() lets "2026-02-30" through as March 2nd.
  const real = validDate(raw) && new Date(raw + 'T00:00:00Z').toISOString().slice(0, 10) === raw;
  if (!real || raw < '1900-01-01') return fail('Pick the day you watched it.');
  const tomorrow = new Date(now + 36 * 3600_000).toISOString().slice(0, 10);
  if (raw > tomorrow) return fail("That day hasn't happened yet.");
  return { ok: true, value: raw };
}
