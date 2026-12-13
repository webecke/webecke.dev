/**
 * The Slick theme's home, under the poster shelf while no poster is open: the couch's
 * Stats, its Diary (what was watched when, like Letterboxd's) and its Watchlist (shows
 * queued for later and movies not watched yet). The diary and stats come from the
 * couch's history (src/lib/useHistory.ts); the rest from the couch itself.
 */
import { Avatar, Badge, Button, cn } from '@webecke/ui';
import { Check, Flame, LoaderCircle, Play, Plus, RotateCcw, Star } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { epTitle, shortCode } from '../../shared/progress';
import type { Couch, CouchMovie, CouchShow, Member } from '../../shared/types';
import { addDays, buildDiary, computeStats, formatMinutes, localDay, type DiaryLine, type Tally } from '../lib/insights';
import { averageFor, myEpisodeStars } from '../lib/ratings';
import { useHistory } from '../lib/useHistory';
import { average } from './RatingCard';
import { moviePoster, Poster, showPoster } from './Poster';
import { RateStars, Stars } from './Stars';

export type HomeTab = 'stats' | 'diary' | 'watchlist';
const TABS: { id: HomeTab; label: string }[] = [
  { id: 'stats', label: 'Stats' },
  { id: 'diary', label: 'Diary' },
  { id: 'watchlist', label: 'Watchlist' },
];

export function SlickHome({
  couch,
  members,
  me,
  onRateEpisode,
  tab,
  onTab,
  onOpenShow,
  onOpenMovie,
  onStartShow,
  onWatchedMovie,
  onAdd,
}: {
  couch: Couch;
  members: Member[];
  me: string;
  onRateEpisode: RateEpisode;
  tab: HomeTab;
  onTab: (t: HomeTab) => void;
  onOpenShow: (id: string) => void;
  onOpenMovie: (id: string) => void;
  onStartShow: (cs: CouchShow) => void;
  onWatchedMovie: (cm: CouchMovie) => void;
  /** Add something to the watchlist. */
  onAdd: () => void;
}) {
  const { history, error } = useHistory(couch, tab !== 'watchlist');
  const queued = couch.shows.filter((s) => s.queued);
  const toWatch = couch.movies.filter((m) => m.watches.length === 0);
  const waiting = queued.length + toWatch.length;

  return (
    <section aria-label="Your couch" className="flex flex-col gap-4">
      <div role="tablist" aria-label="Your couch" className="bg-muted grid grid-cols-3 gap-1 rounded-full p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`home-tab-${t.id}`}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            aria-controls="home-panel"
            onClick={() => onTab(t.id)}
            className="text-muted-foreground aria-selected:bg-card aria-selected:text-foreground aria-selected:ring-border min-h-11 rounded-full text-sm font-semibold transition-colors aria-selected:shadow-sm aria-selected:ring-1"
          >
            {t.label}
            {t.id === 'watchlist' && waiting > 0 && <span className="ml-1 tabular-nums opacity-60">{waiting}</span>}
          </button>
        ))}
      </div>
      <div id="home-panel" role="tabpanel" aria-labelledby={`home-tab-${tab}`}>
        {tab === 'watchlist' ? (
          <Watchlist queued={queued} toWatch={toWatch} onOpenShow={onOpenShow} onOpenMovie={onOpenMovie} onStartShow={onStartShow} onWatchedMovie={onWatchedMovie} onAdd={onAdd} />
        ) : !history ? (
          <p className="text-muted-foreground flex items-center justify-center gap-2 py-12">
            {error ?? (
              <>
                <LoaderCircle className="size-5 animate-spin" /> Loading what you've watched…
              </>
            )}
          </p>
        ) : tab === 'stats' ? (
          <StatsPanel couch={couch} history={history} />
        ) : (
          <Diary couch={couch} members={members} me={me} onRateEpisode={onRateEpisode} history={history} onOpenShow={onOpenShow} onOpenMovie={onOpenMovie} />
        )}
      </div>
    </section>
  );
}

/* ---------- Stats ---------- */

type Period = 'week' | 'month' | 'year' | 'all';
const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'all', label: 'All time' },
];

const shortDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

function StatsPanel({ couch, history }: { couch: Couch; history: NonNullable<ReturnType<typeof useHistory>['history']> }) {
  const [period, setPeriod] = useState<Period>('week');
  const today = localDay(new Date());
  const s = useMemo(() => computeStats(history.episodes, history.runtimes, couch.movies, today), [history, couch.movies, today]);
  const t: Tally = s[period];

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="Period" className="cl-chips grid grid-cols-4 gap-1.5 sm:flex sm:gap-2">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={period === p.id}
            onClick={() => setPeriod(p.id)}
            className="aria-checked:bg-foreground aria-checked:text-background aria-checked:border-foreground min-h-11 rounded-full border px-2 text-sm font-semibold whitespace-nowrap sm:px-4"
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <StatTile label="Episodes" value={t.episodes.toLocaleString()} />
        <StatTile label="Movies" value={t.movies.toLocaleString()} />
        <StatTile label={t.estimated ? 'Hours (about)' : 'Hours'} value={formatMinutes(t.minutes)} />
      </div>
      {t.estimated && <p className="text-muted-foreground -mt-2 text-xs">Shows and movies with no length listed count as 30 minutes an episode and 110 minutes a movie.</p>}

      <div className="cl-card bg-card shadow-card flex items-center gap-3 rounded-xl border p-4">
        <span className={cn('grid size-11 shrink-0 place-items-center rounded-full', s.streak.current ? 'bg-highlight text-highlight-foreground' : 'bg-muted text-muted-foreground')}>
          <Flame className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{s.streak.current ? `${plural(s.streak.current, 'day')} in a row` : 'No streak right now'}</p>
          <p className="text-muted-foreground text-sm">{s.streak.best ? `Best: ${plural(s.streak.best, 'day')}` : 'Watch something today to start one.'}</p>
        </div>
      </div>

      <WeekChart weeks={s.weeks} today={today} />
    </div>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="cl-card bg-card shadow-card flex min-w-0 flex-col gap-1 rounded-xl border p-3 sm:p-4">
      <span className="font-heading truncate text-2xl leading-none font-bold tabular-nums sm:text-3xl">{value}</span>
      <span className="text-muted-foreground text-xs font-medium">{label}</span>
    </div>
  );
}

/** What was watched each of the last 12 weeks: one bar a week, tap one for its numbers. */
function WeekChart({ weeks, today }: { weeks: { start: string; episodes: number; movies: number }[]; today: string }) {
  const [picked, setPicked] = useState(weeks.length - 1);
  const max = Math.max(1, ...weeks.map((w) => w.episodes + w.movies));
  const w = weeks[picked]!;
  const thisWeek = picked === weeks.length - 1;
  const what = [w.episodes && plural(w.episodes, 'episode'), w.movies && plural(w.movies, 'movie')].filter(Boolean).join(', ') || 'Nothing watched';
  const label = (x: (typeof weeks)[number], i: number) => (i === weeks.length - 1 ? 'This week' : `Week of ${shortDay(x.start)}`);

  return (
    <figure className="cl-card bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-semibold">Last 12 weeks</span>
        <span className="text-muted-foreground text-xs tabular-nums">most: {max}</span>
      </figcaption>
      <p className="min-h-10 text-sm" aria-live="polite">
        <span className="text-muted-foreground block text-xs">{thisWeek ? 'This week' : `Week of ${shortDay(w.start)} to ${shortDay(addDays(w.start, 6) > today ? today : addDays(w.start, 6))}`}</span>
        <span className="font-semibold">{what}</span>
      </p>
      <div className="cl-chart flex h-32 items-end gap-0.5 border-b" aria-hidden>
        {weeks.map((x, i) => {
          const n = x.episodes + x.movies;
          return (
            <button
              key={x.start}
              type="button"
              tabIndex={-1}
              onClick={() => setPicked(i)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(i)}
              className="group flex h-full min-w-0 flex-1 items-end justify-center"
              title={`${label(x, i)}: ${n}`}
            >
              <span
                className={cn('cl-bar-fill block w-full max-w-7 rounded-t-[4px]', i === picked ? 'opacity-100' : 'opacity-60 group-hover:opacity-80')}
                style={{ height: n ? `${Math.max(4, (n / max) * 100)}%` : '2px' }}
              />
            </button>
          );
        })}
      </div>
      <div className="text-muted-foreground -mt-1 flex justify-between text-xs" aria-hidden>
        <span>{shortDay(weeks[0]!.start)}</span>
        <span>This week</span>
      </div>
      {/* The same numbers as a table, for screen readers. */}
      <table className="sr-only">
        <caption>What you watched each of the last 12 weeks</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Episodes</th>
            <th scope="col">Movies</th>
          </tr>
        </thead>
        <tbody>
          {weeks.map((x, i) => (
            <tr key={x.start}>
              <th scope="row">{label(x, i)}</th>
              <td>{x.episodes}</td>
              <td>{x.movies}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/* ---------- Diary ---------- */

const DAYS_AT_ONCE = 20;

function dayHeading(day: string, today: string): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
}

function Diary({
  couch,
  members,
  me,
  onRateEpisode,
  history,
  onOpenShow,
  onOpenMovie,
}: {
  couch: Couch;
  members: Member[];
  me: string;
  onRateEpisode: RateEpisode;
  history: NonNullable<ReturnType<typeof useHistory>['history']>;
  onOpenShow: (id: string) => void;
  onOpenMovie: (id: string) => void;
}) {
  const [shown, setShown] = useState(DAYS_AT_ONCE);
  const today = localDay(new Date());
  const shows = useMemo(() => Object.fromEntries(couch.shows.map((s) => [s.show.id, s.show])), [couch.shows]);
  const days = useMemo(() => buildDiary(history.episodes, couch.movies, shows), [history.episodes, couch.movies, shows]);

  if (!days.length) {
    return <p className="text-muted-foreground py-10 text-center">Nothing in the diary yet. Mark an episode or a movie watched and it shows up here, with the day.</p>;
  }
  return (
    <div className="flex flex-col gap-5">
      {days.slice(0, shown).map((d) => (
        <section key={d.day} aria-label={dayHeading(d.day, today)} className="flex flex-col gap-1.5">
          <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">{dayHeading(d.day, today)}</h3>
          <ul className="cl-card bg-card shadow-card flex flex-col divide-y overflow-hidden rounded-xl border">
            {d.lines.map((line) => (
              <DiaryRow
                key={line.kind === 'show' ? line.showId : line.watchId}
                line={line}
                couch={couch}
                members={members}
                me={me}
                onRateEpisode={onRateEpisode}
                onOpenShow={onOpenShow}
                onOpenMovie={onOpenMovie}
              />
            ))}
          </ul>
        </section>
      ))}
      {days.length > shown && (
        <Button variant="outline" className="self-center" onClick={() => setShown((n) => n + DAYS_AT_ONCE)}>
          Show older days
        </Button>
      )}
    </div>
  );
}

type RateEpisode = (showId: string, season: number, episode: number, stars: number | null) => void;

function DiaryRow({
  line,
  couch,
  members,
  me,
  onRateEpisode,
  onOpenShow,
  onOpenMovie,
}: {
  line: DiaryLine;
  couch: Couch;
  members: Member[];
  me: string;
  onRateEpisode: RateEpisode;
  onOpenShow: (id: string) => void;
  onOpenMovie: (id: string) => void;
}) {
  const [rating, setRating] = useState(false);
  let poster: ReactNode;
  let title: string;
  let detail: ReactNode;
  let side: ReactNode = null;
  let open: () => void;
  let stars: ReactNode = null;
  let rate: CouchShow | null = null;
  if (line.kind === 'show') {
    const cs = couch.shows.find((s) => s.show.id === line.showId);
    if (!cs) return null; // removed from the couch since
    poster = <Poster src={showPoster(cs.show.poster)} title={cs.show.title} />;
    title = cs.show.title;
    detail = <span className="tabular-nums">{line.episodes}</span>;
    const people = line.by.map((id) => members.find((m) => m.userId === id)).filter((m): m is Member => !!m);
    if (members.length > 1 && people.length) {
      side = (
        <span className="flex -space-x-1.5" aria-label={`Marked by ${people.map((p) => p.name).join(' and ')}`} role="img">
          {people.slice(0, 3).map((p) => (
            <Avatar key={p.userId} name={p.name} src={p.picture} className="ring-card size-6 ring-2" />
          ))}
        </span>
      );
    }
    open = () => onOpenShow(cs.show.id);
    // The stars for that day's episodes (the show's own wait until it's finished).
    const avg = averageFor(couch.episodeRatings, cs.show.id, line.eps);
    if (avg) stars = <Stars value={avg.stars} tone="episode" className="mt-0.5" />;
    rate = cs;
  } else {
    const cm = couch.movies.find((m) => m.movie.id === line.movieId);
    if (!cm) return null;
    poster = <Poster src={moviePoster(cm.movie.poster)} title={cm.movie.title} />;
    title = cm.movie.title;
    detail = (
      <span className="flex items-center gap-1.5">
        Movie{cm.movie.year ? ` · ${cm.movie.year}` : ''}
        {line.rewatch && (
          <Badge variant="secondary" className="gap-1">
            <RotateCcw className="size-3" aria-hidden /> Rewatch
          </Badge>
        )}
      </span>
    );
    open = () => onOpenMovie(cm.movie.id);
    const avg = average(couch.ratings, 'movie', cm.movie.id);
    if (avg !== null) stars = <Stars value={avg} className="mt-0.5" />;
  }
  // Only episodes still marked can be rated.
  const rateable = rate && line.kind === 'show' ? line.eps.filter((e) => (rate.watched['s' + e.season] ?? []).includes(e.episode)) : [];
  return (
    <li>
      <div className="flex items-center">
        <button type="button" onClick={open} className="hover:bg-accent flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 pr-2 pl-3 text-left">
          {poster}
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{title}</span>
            <span className="text-muted-foreground block text-sm">{detail}</span>
            {stars}
          </span>
          {side}
        </button>
        {rateable.length > 0 && (
          <button
            type="button"
            aria-expanded={rating}
            aria-label={`Rate the ${rateable.length === 1 ? 'episode' : `${rateable.length} episodes`} of ${title}`}
            onClick={() => setRating((r) => !r)}
            className="text-muted-foreground aria-expanded:bg-accent aria-expanded:text-foreground mr-2 grid size-11 shrink-0 place-items-center rounded-full"
          >
            <Star className="size-5" aria-hidden />
          </button>
        )}
      </div>
      {rating && rate && (
        <ul aria-label={`Rate ${title}`} className="bg-muted/50 flex flex-col divide-y border-t">
          {rateable.map((e) => {
            const ep = { si: e.season - 1, e: e.episode };
            const name = `${shortCode(rate.show, ep)}${epTitle(rate.show, ep) ? ` · ${epTitle(rate.show, ep)}` : ''}`;
            return (
              <li key={`${e.season}:${e.episode}`} className="flex flex-col px-3 pt-2 pb-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:py-1.5">
                <span className="min-w-0 truncate text-sm font-medium sm:flex-1">{name}</span>
                <RateStars
                  value={myEpisodeStars(couch.episodeRatings, me, rate.show.id, e.season, e.episode)}
                  onChange={(stars) => onRateEpisode(rate.show.id, e.season, e.episode, stars)}
                  tone="episode"
                  label={`Your rating for ${title} ${name}`}
                />
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/* ---------- Watchlist ---------- */

function Watchlist({
  queued,
  toWatch,
  onOpenShow,
  onOpenMovie,
  onStartShow,
  onWatchedMovie,
  onAdd,
}: {
  queued: CouchShow[];
  toWatch: CouchMovie[];
  onOpenShow: (id: string) => void;
  onOpenMovie: (id: string) => void;
  onStartShow: (cs: CouchShow) => void;
  onWatchedMovie: (cm: CouchMovie) => void;
  onAdd: () => void;
}) {
  const empty = queued.length + toWatch.length === 0;
  return (
    <div className="flex flex-col gap-3">
      {empty && <p className="text-muted-foreground pt-2 text-center">Nothing waiting. Add shows and movies you want to watch later, and start them from here.</p>}
      <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5">
        {queued.map((cs) => (
          <WatchlistItem
            key={cs.show.id}
            poster={<Poster src={showPoster(cs.show.poster)} title={cs.show.title} size="fill" />}
            title={cs.show.title}
            detail={`TV · ${cs.show.seasons.length} ${cs.show.seasons.length === 1 ? 'season' : 'seasons'}`}
            onOpen={() => onOpenShow(cs.show.id)}
            action={
              <Button size="sm" variant="outline" className="min-h-11 w-full" onClick={() => onStartShow(cs)} aria-label={`Start watching ${cs.show.title}`}>
                <Play /> Start
              </Button>
            }
          />
        ))}
        {toWatch.map((cm) => (
          <WatchlistItem
            key={cm.movie.id}
            poster={<Poster src={moviePoster(cm.movie.poster)} title={cm.movie.title} size="fill" />}
            title={cm.movie.title}
            detail={['Movie', cm.movie.year].filter(Boolean).join(' · ')}
            onOpen={() => onOpenMovie(cm.movie.id)}
            action={
              <Button size="sm" variant="outline" className="min-h-11 w-full" onClick={() => onWatchedMovie(cm)} aria-label={`We watched ${cm.movie.title} today`}>
                <Check /> Watched
              </Button>
            }
          />
        ))}
        <li>
          <button
            type="button"
            onClick={onAdd}
            className="text-muted-foreground hover:text-foreground flex aspect-[2/3] w-full flex-col items-center justify-center gap-1.5 rounded-lg border-[1.5px] border-dashed text-sm font-semibold"
          >
            <Plus className="size-6" aria-hidden />
            Add
          </button>
        </li>
      </ul>
    </div>
  );
}

function WatchlistItem({ poster, title, detail, onOpen, action }: { poster: ReactNode; title: string; detail: string; onOpen: () => void; action: ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      <button type="button" onClick={onOpen} className="flex flex-1 flex-col gap-1.5 text-left">
        <span className="cl-shelf-poster relative block aspect-[2/3] w-full overflow-hidden rounded-lg">{poster}</span>
        <span className="line-clamp-2 text-sm leading-tight font-semibold">{title}</span>
        <span className="text-muted-foreground -mt-1 text-xs">{detail}</span>
      </button>
      {action}
    </li>
  );
}
