/**
 * The home's diary and stats, worked out from a couch's history (episodes marked,
 * who marked them and when; see worker/history.ts) and its movie viewings. No DOM and no
 * network, so the tests can use it. Days are the phone's own days ("YYYY-MM-DD"); weeks
 * run Sunday to Saturday, as the Watch Plan's do.
 */
import { shortCode } from '../../shared/progress';
import type { CouchMovie, EpisodeWatch, Season } from '../../shared/types';

/** Minutes an episode counts for when nobody knows its length. */
export const EPISODE_GUESS = 30;
/** Minutes a movie counts for when nobody knows its length. */
export const MOVIE_GUESS = 110;

const pad = (n: number) => String(n).padStart(2, '0');

/** A moment's day on this phone, as YYYY-MM-DD. */
export function localDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A day plus n days (n may be negative). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** The Sunday a day's week starts on. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return addDays(day, -new Date(Date.UTC(y, m - 1, d)).getUTCDay());
}

type Shows = Record<string, { seasons: Season[] } | undefined>;

/* ---------- the diary ---------- */

export type DiaryLine =
  | {
      kind: 'show';
      showId: string;
      /** "S1 E8–E10, S2 E1" */
      episodes: string;
      /** The same episodes, in order. */
      eps: { season: number; episode: number }[];
      count: number;
      /** Who marked them, in the order they first did. */
      by: string[];
    }
  | { kind: 'movie'; movieId: string; watchId: string; rewatch: boolean };

export interface DiaryDay {
  day: string;
  lines: DiaryLine[];
}

/** Episodes of one show as short ranges: "S1 E8–E10, S2 E1". */
export function episodeRanges(show: { seasons: Season[] } | undefined, eps: { season: number; episode: number }[]): string {
  const sorted = [...eps].sort((a, b) => a.season - b.season || a.episode - b.episode);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    const { season, episode: from } = sorted[i]!;
    let to = from;
    while (i + 1 < sorted.length && sorted[i + 1]!.season === season && sorted[i + 1]!.episode === to + 1) to = sorted[++i]!.episode;
    i++;
    const first = show ? shortCode(show, { si: season - 1, e: from }) : `S${season} E${from}`;
    parts.push(to === from ? first : `${first}–${show?.seasons[season - 1]?.label ? '' : 'E'}${to}`);
  }
  return parts.join(', ');
}

/**
 * The diary: one entry per day, newest first; in a day, each movie watched, then one line
 * per show with the episodes marked that day, the most recent first.
 */
export function buildDiary(episodes: EpisodeWatch[], movies: CouchMovie[], shows: Shows, dayOf: (iso: string) => string = (iso) => localDay(new Date(iso))): DiaryDay[] {
  const days = new Map<string, { movies: DiaryLine[]; shows: Map<string, { eps: EpisodeWatch[]; by: string[]; latest: string }> }>();
  const dayFor = (day: string) => {
    let d = days.get(day);
    if (!d) days.set(day, (d = { movies: [], shows: new Map() }));
    return d;
  };
  for (const cm of movies) {
    // Watches come newest first: every one but the last (the first viewing) is a rewatch.
    cm.watches.forEach((w, i) => dayFor(w.on).movies.push({ kind: 'movie', movieId: cm.movie.id, watchId: w.id, rewatch: i < cm.watches.length - 1 }));
  }
  for (const e of episodes) {
    const d = dayFor(dayOf(e.at));
    let s = d.shows.get(e.showId);
    if (!s) d.shows.set(e.showId, (s = { eps: [], by: [], latest: e.at }));
    s.eps.push(e);
    if (e.at > s.latest) s.latest = e.at;
  }
  return [...days.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([day, d]) => ({
      day,
      lines: [
        ...d.movies,
        ...[...d.shows.entries()]
          .sort(([, a], [, b]) => b.latest.localeCompare(a.latest))
          .map(([showId, s]): DiaryLine => {
            const by: string[] = [];
            for (const e of [...s.eps].sort((a, b) => a.at.localeCompare(b.at))) if (!by.includes(e.by)) by.push(e.by);
            const eps = s.eps.map((e) => ({ season: e.season, episode: e.episode })).sort((a, b) => a.season - b.season || a.episode - b.episode);
            return { kind: 'show', showId, episodes: episodeRanges(shows[showId], s.eps), eps, count: s.eps.length, by };
          }),
      ],
    }));
}

/* ---------- the stats ---------- */

export interface Tally {
  episodes: number;
  movies: number;
  minutes: number;
  /** Some of the minutes are guesses (episode or movie lengths nobody knows). */
  estimated: boolean;
}

export interface Stats {
  week: Tally;
  month: Tally;
  year: Tally;
  all: Tally;
  /** The last 12 weeks, oldest first: the Sunday each starts on, and what was watched. */
  weeks: { start: string; episodes: number; movies: number }[];
  /** Days in a row with something watched, up to today (or yesterday, if not yet today), and the longest ever. */
  streak: { current: number; best: number };
}

const tally = (): Tally => ({ episodes: 0, movies: 0, minutes: 0, estimated: false });

export function computeStats(
  episodes: EpisodeWatch[],
  runtimes: Record<string, number | null>,
  movies: CouchMovie[],
  today: string,
  dayOf: (iso: string) => string = (iso) => localDay(new Date(iso)),
): Stats {
  const week = weekStart(today);
  const t = { week: tally(), month: tally(), year: tally(), all: tally() };
  const weeks = Array.from({ length: 12 }, (_, i) => ({ start: addDays(week, (i - 11) * 7), episodes: 0, movies: 0 }));
  const active = new Set<string>();

  const count = (day: string, kind: 'episodes' | 'movies', minutes: number | null, guess: number) => {
    active.add(day);
    const periods = [t.all];
    if (day.slice(0, 4) === today.slice(0, 4)) periods.push(t.year);
    if (day.slice(0, 7) === today.slice(0, 7)) periods.push(t.month);
    if (day >= week && day <= today) periods.push(t.week);
    for (const p of periods) {
      p[kind]++;
      p.minutes += minutes ?? guess;
      if (minutes === null) p.estimated = true;
    }
    const w = weeks.find((x) => x.start === weekStart(day));
    if (w) w[kind]++;
  };

  for (const e of episodes) count(dayOf(e.at), 'episodes', runtimes[e.showId] ?? null, EPISODE_GUESS);
  for (const cm of movies) for (const w of cm.watches) count(w.on, 'movies', cm.movie.runtime, MOVIE_GUESS);

  let current = 0;
  for (let d = active.has(today) ? today : addDays(today, -1); active.has(d); d = addDays(d, -1)) current++;
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of [...active].sort()) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return { ...t, weeks, streak: { current, best } };
}

/** "45m", "9h 14m", "13h", "1,204h". */
export function formatMinutes(min: number): string {
  if (min < 60) return `${min}m`;
  // Short enough for a third of a phone: minutes only while there are few hours.
  if (min >= 600) return `${Math.round(min / 60).toLocaleString()}h`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}
