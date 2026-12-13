/**
 * Couch Log: track the shows you watch, alone or together.
 *
 * Anyone can sign in (the app is public; signed-out visitors see a short intro). Each
 * person has couches; a couch is a room of people sharing shows, movies and progress.
 * The catalogs are shared by everyone, so a show or movie only has to be typed in once.
 */
import type { WebeckeUser } from '@webecke/sdk';
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, Button, Container } from '@webecke/ui';
import { Clapperboard, LoaderCircle, LogIn, Tv } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import appJson from '../app.json';
import { code, epTitle, seasonLabel, stats, type Ep } from '../shared/progress';
import { inkOn, normalizeColor, textOn } from '../shared/color';
import { PALETTE, type CouchShow, type Member, type Show } from '../shared/types';
import { AddMovie } from './components/AddMovie';
import { AddShow } from './components/AddShow';
import { CouchBar, CouchDialog } from './components/CouchBar';
import { FindCouchesDialog, GroupCouches } from './components/FindCouches';
import { Credits } from './components/Credits';
import { Header, TvLogo } from './components/Header';
import { PosterShelf } from './components/PosterShelf';
import { ShowEditor } from './components/ShowEditor';
import { today } from './components/MoviesView';
import { RateEpisodePrompt, ShowRatings } from './components/EpisodeRatings';
import { RatingCard } from './components/RatingCard';
import { ShowView } from './components/ShowView';
import { CouchHome, type HomeTab } from './components/CouchHome';
import { MovieView } from './components/MovieView';
import { confetti, ToastProvider, useToast } from './lib/feedback';
import { myEpisodeStars } from './lib/ratings';
import { useCouchLog } from './lib/useCouchLog';
import { useFoundCouches } from './lib/useFoundCouches';
import { useMembers } from './lib/useMembers';
import { useTheme } from './lib/useTheme';

export function App() {
  const { user, loading } = useUser();
  const [theme, setTheme] = useTheme();
  return (
    <ToastProvider>
      <div className="flex min-h-svh flex-col">
        <Header appName={appJson.name} theme={theme} onTheme={setTheme} />
        <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-5 sm:py-8">
          {loading ? <Spinner text="Loading…" /> : user ? <CouchLog user={user} /> : <Landing />}
        </Container>
      </div>
    </ToastProvider>
  );
}

function Spinner({ text }: { text: string }) {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-2 py-16">
      <LoaderCircle className="size-5 animate-spin" /> {text}
    </p>
  );
}

function Landing() {
  const { login } = useUser();
  return (
    <section className="cl-hero cl-card bg-card shadow-card relative flex flex-col items-start gap-4 overflow-hidden rounded-xl border p-6 pt-8 sm:p-8 sm:pt-10">
      <TvLogo className="text-foreground h-14 w-16" />
      <h2 className="text-3xl font-bold text-balance sm:text-4xl">Keep track of every episode, together.</h2>
      <p className="text-muted-foreground max-w-prose text-lg">
        Tap episodes as you watch them, see what's up next, and make a plan to finish by a date. Start a couch with the people you watch with, and you all share the same progress.
      </p>
      <Button size="lg" onClick={() => login()}>
        <LogIn /> Sign in with Google
      </Button>
      <p className="text-muted-foreground text-sm">Free, with a webecke.dev account. Your first couch is private; people in your groups can ask to join the couches you start after it.</p>
    </section>
  );
}

/** Sets the open show's color on the whole page (the header TV, buttons, tiles, titles). */
function useShowColor(color: string | null) {
  useEffect(() => {
    const c = normalizeColor(color) ?? PALETTE[0].c;
    const style = document.documentElement.style;
    style.setProperty('--show', c);
    style.setProperty('--on-show', textOn(c));
    // As text: against a white card, and against the lightest of the themes' dark cards.
    style.setProperty('--show-ink-light', inkOn(c, '#FFFFFF'));
    style.setProperty('--show-ink-dark', inkOn(c, '#2C221D'));
  }, [color]);
}

/** What's open under the shelf: the home (stats, diary, watchlist), a show, a movie, adding, or editing a show. */
type View = { kind: 'show' } | { kind: 'home' } | { kind: 'movie'; id: string } | { kind: 'add'; what: 'show' | 'movie'; queued?: boolean } | { kind: 'edit'; show: Show };

const NO_ONE: Member[] = [];

function CouchLog({ user }: { user: WebeckeUser }) {
  const toast = useToast();
  const onError = useCallback((m: string) => toast(m), [toast]);
  const { couches, couch, sync, fatal, setCouchId, actions } = useCouchLog(onError);
  const [selected, setSelected] = useState<string | null>(null);
  const [stored, setView] = useState<View>({ kind: 'home' });
  const [homeTab, setHomeTab] = useState<HomeTab>('stats');
  const [peopleOpen, setPeopleOpen] = useState(false);
  const found = useFoundCouches(actions, toast);
  const [findOpen, setFindOpen] = useState(false);
  const openFind = () => {
    found.reload();
    found.markSeen();
    setFindOpen(true);
  };
  const [lastAction, setLastAction] = useState<(Ep & { showId: string }) | null>(null);
  const [openSeasons, setOpenSeasons] = useState<Record<string, Set<number>>>({});
  // The episode just marked, to offer its rating at the bottom of the screen.
  const [rateEp, setRateEp] = useState<(Ep & { showId: string }) | null>(null);
  const lastCouch = useRef<string | null>(null);

  // On opening a couch, start on the show it's watching now.
  useEffect(() => {
    if (!couch) return;
    if (lastCouch.current !== couch.id) {
      lastCouch.current = couch.id;
      setSelected(couch.currentShowId ?? couch.shows[0]?.show.id ?? null);
      setView({ kind: 'home' });
      setLastAction(null);
    } else if (selected && !couch.shows.some((s) => s.show.id === selected)) {
      setSelected(couch.currentShowId ?? couch.shows[0]?.show.id ?? null);
    } else if (!selected && couch.shows[0]) {
      setSelected(couch.currentShowId ?? couch.shows[0].show.id);
    }
  }, [couch, selected]);

  const members = useMembers(couch?.members ?? NO_ONE);
  const cs = couch?.shows.find((s) => s.show.id === selected) ?? null;
  // A show or movie that's gone (removed, or on another couch) goes back home.
  const view: View = (stored.kind === 'show' && !cs) || (stored.kind === 'movie' && !couch?.movies.some((m) => m.movie.id === stored.id)) ? { kind: 'home' } : stored;
  useShowColor(view.kind === 'show' && cs ? cs.color : null);
  const onCouch = useMemo(() => new Set(couch?.shows.map((s) => s.show.id) ?? []), [couch]);
  const moviesOnCouch = useMemo(() => new Set(couch?.movies.map((m) => m.movie.id) ?? []), [couch]);

  if (fatal)
    return (
      <Alert variant="destructive">
        <AlertDescription>{fatal}</AlertDescription>
      </Alert>
    );
  if (!couches || !couch) return <Spinner text="Finding your couch…" />;

  const isOwner = couch.role === 'owner';
  const empty = couch.shows.length === 0 && couch.movies.length === 0;

  /** Marks episodes, celebrating a finished season or show. */
  function mark(target: CouchShow, si: number, episodes: number[], watched: boolean, single: boolean) {
    const before = stats(target.show, target.watched).per[si]!;
    if (watched && target.queued) actions.setQueued(target.show.id, false);
    actions.setWatched(target.show.id, si + 1, episodes, watched);
    const set = new Set(target.watched['s' + (si + 1)] ?? []);
    episodes.forEach((e) => (watched ? set.add(e) : set.delete(e)));
    const after = { ...target.watched, ['s' + (si + 1)]: [...set] };
    const st = stats(target.show, after);
    const finishedSeason = watched && before.w !== before.n && st.per[si]!.w === st.per[si]!.n;
    if (single) setLastAction(watched ? { showId: target.show.id, si, e: episodes[0]! } : null);
    // One episode marked: ask for its stars. That card says what was marked, so no toast too.
    const prompt = single && watched;
    if (prompt) setRateEp({ showId: target.show.id, si, e: episodes[0]! });
    if (finishedSeason) {
      const all = st.next === null;
      toast(all ? `🎉 You finished ${target.show.title}!` : `🎉 ${seasonLabel(target.show, si)} complete!`);
      confetti(target.color, all);
    } else if (prompt) {
      // The rating card is the confirmation.
    } else if (single) {
      const ep = { si, e: episodes[0]! };
      const t = epTitle(target.show, ep);
      toast(`${watched ? '✓ ' : 'Unmarked '}${code(target.show, ep)}${t ? ` · ${t}` : ''}`);
    } else {
      toast(`${seasonLabel(target.show, si)} ${watched ? 'marked watched' : 'cleared'}`);
    }
    // Open the season that's up next.
    if (st.next) {
      const n = st.next.si;
      setOpenSeasons((o) => ({ ...o, [target.show.id]: new Set([...(o[target.show.id] ?? []), n]) }));
    }
  }

  const pick = (id: string) => {
    setRateEp(null);
    setSelected(id);
    setView({ kind: 'show' });
  };
  const goHome = (tab?: HomeTab) => {
    if (tab) setHomeTab(tab);
    setRateEp(null);
    setView({ kind: 'home' });
  };
  // The couch's shows and movies as a shelf of posters across the top.
  const shelf = !empty && (
    <PosterShelf
      couch={couch}
      picked={view.kind === 'show' && cs ? { kind: 'show', id: cs.show.id } : view.kind === 'movie' ? { kind: 'movie', id: view.id } : null}
      adding={view.kind === 'add'}
      onPick={(p) => (p.kind === 'show' ? pick(p.id) : setView({ kind: 'movie', id: p.id }))}
      onAdd={() => setView({ kind: 'add', what: 'show' })}
      onHome={view.kind === 'home' ? null : () => goHome()}
    />
  );

  /** Makes a show the couch's current one, taking it off the watchlist. */
  function makeCurrent(id: string) {
    const target = couch!.shows.find((s) => s.show.id === id);
    if (target?.queued) actions.setQueued(id, false);
    actions.setCurrent(id);
    toast(`Now watching ${target?.show.title}`);
    setSelected(id);
  }

  let body;
  if (view.kind === 'edit') {
    body = (
      <ShowEditor
        show={view.show}
        onCancel={() => setView({ kind: 'show' })}
        onSaved={async () => {
          await actions.refresh();
          toast('Show updated');
          setView({ kind: 'show' });
        }}
      />
    );
  } else if (view.kind === 'home' && !empty) {
    body = (
      <CouchHome
        couch={couch}
        members={members}
        me={user.id}
        onRateEpisode={(showId, season, episode, stars) => actions.setEpisodeRating(user.id, showId, season, episode, stars)}
        tab={homeTab}
        onTab={setHomeTab}
        onOpenShow={pick}
        onOpenMovie={(id) => setView({ kind: 'movie', id })}
        onStartShow={(s) => {
          makeCurrent(s.show.id);
          setView({ kind: 'show' });
        }}
        onWatchedMovie={(cm) => {
          actions.addWatch(cm.movie.id, today());
          toast(`✓ Watched ${cm.movie.title} today`);
        }}
        onAdd={() => setView({ kind: 'add', what: 'show', queued: true })}
      />
    );
  } else if (view.kind === 'movie') {
    const cm = couch.movies.find((m) => m.movie.id === view.id)!;
    body = (
      <MovieView
        key={cm.movie.id}
        cm={cm}
        isOwner={isOwner}
        actions={actions}
        toast={toast}
        onDone={() => {}}
        rating={
          <RatingCard
            kind="movie"
            id={cm.movie.id}
            title={cm.movie.title}
            ratings={couch.ratings}
            members={members}
            me={user.id}
            onRate={(stars) => actions.setRating(user.id, 'movie', cm.movie.id, stars)}
          />
        }
      />
    );
  } else if (view.kind === 'add' || view.kind === 'home' || !cs) {
    const what = view.kind === 'add' ? view.what : 'show';
    const queued = view.kind === 'add' && !!view.queued;
    const onCancel = empty ? undefined : () => goHome();
    body = (
      <div className="flex flex-col gap-3">
        <AddSwitch what={what} onPick={(w) => setView({ kind: 'add', what: w, queued })} />
        {what === 'show' ? (
          <AddShow
            key={couch.id}
            first={empty}
            queued={queued}
            onCouch={onCouch}
            showCount={couch.shows.length}
            actions={actions}
            toast={toast}
            onCancel={onCancel}
            onAdded={(id) => {
              if (queued) return goHome('watchlist');
              setSelected(id);
              setView({ kind: 'show' });
            }}
          />
        ) : (
          <AddMovie
            key={couch.id}
            first={empty}
            onCouch={moviesOnCouch}
            actions={actions}
            toast={toast}
            onCancel={onCancel}
            // A new movie waits on the watchlist (and the shelf) until it's watched.
            onAdded={() => goHome('watchlist')}
          />
        )}
      </div>
    );
  } else {
    const st = stats(cs.show, cs.watched);
    const open = openSeasons[cs.show.id] ?? new Set(st.next ? [st.next.si] : []);
    body = (
      <ShowView
        key={cs.show.id}
        cs={cs}
        isCurrent={cs.show.id === couch.currentShowId}
        isOwner={isOwner}
        nextChoices={couch.shows.filter((s) => s.show.id !== cs.show.id && stats(s.show, s.watched).next)}
        lastAction={lastAction}
        open={open}
        onToggleSeason={(si) => {
          const next = new Set(open);
          if (next.has(si)) next.delete(si);
          else next.add(si);
          setOpenSeasons((o) => ({ ...o, [cs.show.id]: next }));
        }}
        onEpisode={(ep, w) => mark(cs, ep.si, [ep.e], w, true)}
        onSeason={(si, w) =>
          mark(
            cs,
            si,
            Array.from({ length: cs.show.seasons[si]!.episodes.length }, (_, i) => i + 1),
            w,
            false,
          )
        }
        onWatchNext={() => st.next && mark(cs, st.next.si, [st.next.e], true, true)}
        onUndo={() => lastAction && (mark(cs, lastAction.si, [lastAction.e], false, true), setLastAction(null))}
        onMakeCurrent={makeCurrent}
        onColor={(c) => actions.setColor(cs.show.id, c)}
        onEditShow={() => setView({ kind: 'edit', show: cs.show })}
        extra={<ShowRatings cs={cs} couch={couch} members={members} me={user.id} onRateShow={(stars) => actions.setRating(user.id, 'show', cs.show.id, stars)} />}
        onRemove={async () => {
          if (!(await actions.removeShow(cs.show.id))) return;
          toast(`${cs.show.title} removed`);
          goHome();
        }}
        plan={{
          save: (p) => actions.setPlan(cs.show.id, p),
          toggle: (ep, w) => mark(cs, ep.si, [ep.e], w, true),
          toast,
        }}
      />
    );
  }

  // Only while that episode's show is open and the episode is still marked.
  const rating = view.kind === 'show' && cs && rateEp?.showId === cs.show.id && (cs.watched['s' + (rateEp.si + 1)] ?? []).includes(rateEp.e) ? rateEp : null;
  const ratePrompt = rating && cs && (
    <>
      {/* Room at the bottom of the page, so the card never covers its end. */}
      <div className="h-32" aria-hidden />
      <RateEpisodePrompt
        key={`${rating.si}:${rating.e}`}
        cs={cs}
        ep={rating}
        value={myEpisodeStars(couch.episodeRatings, user.id, cs.show.id, rating.si + 1, rating.e)}
        onRate={(stars) => actions.setEpisodeRating(user.id, cs.show.id, rating.si + 1, rating.e, stars)}
        onClose={() => setRateEp(null)}
      />
    </>
  );

  return (
    <>
      <CouchBar
        couches={couches}
        couch={couch}
        sync={sync}
        onOpen={() => setPeopleOpen(true)}
        onPick={(id) => {
          setCouchId(id);
          setView({ kind: 'home' });
        }}
        newCouches={found.unseen}
        onFind={openFind}
      />
      {shelf}
      {view.kind === 'home' && <GroupCouches found={found} onSeeAll={openFind} />}
      {body}
      <Credits />
      {ratePrompt}
      <CouchDialog open={peopleOpen} onClose={() => setPeopleOpen(false)} user={user} couch={couch} actions={actions} toast={toast} />
      <FindCouchesDialog open={findOpen} onClose={() => setFindOpen(false)} found={found} />
    </>
  );
}

/** On the Add screen: a TV show or a movie. */
function AddSwitch({ what, onPick }: { what: 'show' | 'movie'; onPick: (w: 'show' | 'movie') => void }) {
  const opt = (w: 'show' | 'movie', label: string, Icon: typeof Tv) => (
    <button
      type="button"
      aria-pressed={what === w}
      onClick={() => onPick(w)}
      className="text-muted-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-card flex min-h-11 flex-1 items-center justify-center gap-2 rounded-md text-sm font-semibold sm:flex-none sm:px-5"
    >
      <Icon className="size-4" aria-hidden /> {label}
    </button>
  );
  return (
    <div role="group" aria-label="What to add" className="bg-muted flex gap-1 self-stretch rounded-lg p-1 sm:self-start">
      {opt('show', 'TV show', Tv)}
      {opt('movie', 'Movie', Clapperboard)}
    </div>
  );
}
