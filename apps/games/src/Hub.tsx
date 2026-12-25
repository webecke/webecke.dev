/**
 * games.webecke.dev's front page. From the top: the box to join any game by its code
 * (and, under it, Back to your party while you were in one this last hour, and Start a party),
 * Your games (your online games with other people, your move first), Favorites, Today
 * (the daily puzzles in a sideways row, the ones you haven't done yet first,
 * favorites leading each part), Popular games (this week's most played) and All games (search,
 * who's playing, and a section for each game type).
 *
 * Everything here comes from the games' own lists, so a new game shows up with no change
 * to this page: its entry in src/games/index.ts (name, hook, icon, players, `daily`),
 * its type in shared/games.ts, the seats every online game writes and where each is
 * (shared/seats.ts) and the play counts every game sends (src/plays.ts).
 */
import { useEffect, useMemo, useState } from 'react';
import { useUser, usePeople } from '@webecke/sdk/react';
import { Avatar, Container, cn } from '@webecke/ui';
import { CalendarCheck, Check, ChevronRight, Flame, LayoutGrid, PartyPopper, Search, Star, Undo2, Users, X, type LucideIcon } from 'lucide-react';
import { GAMES, TYPE_ICONS, gameOf, type Game } from './games';
import { GAME_TYPE_INFO, GAME_TYPE_OF, isGameId, type GameId } from '../shared/games';
import { seatPath, type YourSeat } from '../shared/seats';
import { WHO, WHO_LABEL, byType, playersLabel, suits, type Who } from './games/players';
import { JoinBar } from './components/CodeJoin';
import { useBackToParty } from './party/back';
import { TileStar } from './components/FavoriteStar';
import { TurnBell } from './components/TurnPings';
import { useFavorites } from './favorites';
import { api } from './api';
import { Link } from './router';

export function Hub() {
  return (
    <Container wide className="flex flex-1 flex-col gap-7 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-7 lg:order-1">
          <YourGames />
          <Today />
        </div>
        <div className="order-first flex flex-col gap-2 lg:order-2">
          <JoinBar />
          <BackToParty />
          <StartParty />
        </div>
      </div>
      <Favorites />
      <Popular />
      <AllGames />
      <p className="text-muted-foreground text-center text-sm">More games on the way. No ads, ever.</p>
    </Container>
  );
}

/** The party room you were in this last hour, while it's still going (src/party/back.ts). */
function BackToParty() {
  const code = useBackToParty();
  if (!code) return null;
  return (
    <Link
      href={`/party/${code}`}
      className="group bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-ring flex min-h-12 items-center gap-3 rounded-2xl py-1.5 pr-3 pl-1.5 shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      <span className="bg-primary-foreground/15 grid size-9 shrink-0 place-items-center rounded-xl">
        <Undo2 aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1 truncate font-bold">
        Back to your party <span className="font-mono tracking-[0.15em]">{code}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Webecke Party, under the join bar: one room for the evening, game after game (src/party/). */
function StartParty() {
  return (
    <Link
      href="/party"
      className="group bg-card hover:border-primary/40 hover:bg-primary/5 focus-visible:ring-ring flex min-h-12 items-center gap-3 rounded-2xl border py-1.5 pr-3 pl-1.5 shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
    >
      <span className="bg-primary text-primary-foreground grid size-9 shrink-0 place-items-center rounded-xl shadow-xs">
        <PartyPopper aria-hidden className="size-5" />
      </span>
      <span className="min-w-0 flex-1 truncate font-bold">Start a party</span>
      <ChevronRight aria-hidden className="text-muted-foreground group-hover:text-primary size-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function SectionTitle({ icon: Icon, id, children, extra }: { icon: LucideIcon; id: string; children: string; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 px-1">
      <Icon aria-hidden className="text-primary size-5 shrink-0" strokeWidth={2.25} />
      <h2 id={id} className="text-lg font-bold">
        {children}
      </h2>
      {extra && <span className="ml-auto">{extra}</span>}
    </div>
  );
}

/**
 * A row that scrolls sideways on its own, out to the page's edges on a phone. Up and down is
 * off on purpose: with only overflow-x set, browsers let the row scroll that way too.
 */
const SIDEWAYS = '-mx-4 flex gap-3 overflow-x-auto overflow-y-hidden px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden';

// ---------- Your games ----------

function useSeats(): YourSeat[] | null {
  const { user, offline } = useUser();
  const [seats, setSeats] = useState<YourSeat[] | null>(null);
  useEffect(() => {
    if (!user || offline) return setSeats(null);
    let live = true;
    const load = () =>
      api<YourSeat[]>('/api/seats').then(
        (s) => live && setSeats(s.filter((x) => isGameId(x.game))),
        () => live && setSeats((s) => s ?? []),
      );
    void load();
    // Coming back to the page: someone may have moved since.
    const back = () => document.visibilityState === 'visible' && void load();
    document.addEventListener('visibilitychange', back);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', back);
    };
  }, [user?.id, offline]);
  return seats;
}

function YourGames() {
  const seats = useSeats();
  const ids = useMemo(() => [...new Set((seats ?? []).flatMap((s) => s.others))], [seats]);
  const { people } = usePeople(ids);
  if (!seats?.length) return null;
  const mine = seats.filter((s) => s.yourMove).length;
  return (
    <section aria-labelledby="yours-heading" className="flex flex-col gap-3">
      <SectionTitle
        icon={Users}
        id="yours-heading"
        extra={
          <span className="-my-2 flex items-center gap-1">
            {mine > 0 && <span className="bg-primary text-primary-foreground rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap">{mine} your turn</span>}
            <TurnBell />
          </span>
        }
      >
        Your games
      </SectionTitle>
      <ul className={cn(SIDEWAYS, 'gap-2.5 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0')}>
        {seats.map((s) => (
          <SeatCard key={`${s.game}:${s.ref}`} seat={s} people={people} />
        ))}
      </ul>
    </section>
  );
}

function SeatCard({ seat, people }: { seat: YourSeat; people: Record<string, { name: string; picture: string | null }> }) {
  const { Icon, name } = gameOf(seat.game);
  const others = seat.others.map((id) => people[id] ?? { name: 'Someone', picture: null });
  const computers = seat.players - seat.others.length - 1;
  const who =
    seat.phase === 'waiting' && others.length === 0
      ? 'Waiting for players'
      : `with ${listNames([...others.map((p) => p.name.split(' ')[0]!), ...(computers > 0 ? ['the computer'] : [])])}`;
  return (
    <li className="flex w-40 shrink-0 md:w-auto">
      <Link
        href={seatPath(seat.game, seat.ref)}
        className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex min-w-0 flex-1 flex-col gap-2 rounded-2xl border p-2.5 focus-visible:ring-2 focus-visible:outline-none"
      >
        <span className="flex items-center gap-2">
          <span className="relative shrink-0">
            <Icon className="size-9" />
            {others[0] && <Avatar name={others[0].name} src={others[0].picture} className="ring-card absolute -right-1.5 -bottom-1.5 size-5 ring-2" aria-hidden />}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm leading-tight font-bold">{name}</span>
            <span className="text-muted-foreground truncate text-xs">{who}</span>
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          {seat.yourMove ? (
            <span className="bg-primary text-primary-foreground shrink-0 rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap">Your turn</span>
          ) : (
            <span className="bg-muted shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap">{seat.phase === 'waiting' ? 'Not started' : 'Their turn'}</span>
          )}
          <span className="text-muted-foreground min-w-0 truncate text-xs">{ago(seat.updatedAt)}</span>
        </span>
      </Link>
    </li>
  );
}

const listNames = (names: string[]) => (names.length <= 2 ? names.join(' and ') : `${names[0]}, ${names[1]} and ${names.length - 2} more`);

function ago(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d}d ago`;
}

// ---------- Favorites ----------

function Favorites() {
  const { ids } = useFavorites();
  return (
    <section aria-labelledby="favorites-heading" className="flex flex-col gap-3">
      <SectionTitle icon={Star} id="favorites-heading">
        Favorites
      </SectionTitle>
      {ids.length ? (
        <ul className={SIDEWAYS}>
          {ids.map((id) => {
            const { slug, name, Icon } = gameOf(id);
            return (
              <li key={id} className="shrink-0">
                <Link href={`/${slug}`} aria-label={name} title={name} className="focus-visible:ring-ring block rounded-2xl focus-visible:ring-2 focus-visible:outline-none">
                  <Icon className="size-16 sm:size-[4.5rem]" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-muted-foreground flex items-center gap-2.5 rounded-2xl border-2 border-dashed p-4 text-sm">
          <Star aria-hidden className="size-5 shrink-0" />
          Tap the star on any game to keep it here.
        </p>
      )}
    </section>
  );
}

// ---------- Today ----------

function Today() {
  const dailies = useMemo(() => GAMES.filter((g): g is Game & { daily: NonNullable<Game['daily']> } => !!g.daily), []);
  const [done, setDone] = useState<Partial<Record<GameId, boolean>> | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all(
      dailies.map((g) =>
        g.daily.done().then(
          (d) => [g.id, d] as const,
          () => [g.id, false] as const,
        ),
      ),
    ).then((r) => live && setDone(Object.fromEntries(r)));
    return () => {
      live = false;
    };
  }, [dailies]);
  const { ids: favorites } = useFavorites();
  // Still to do first; in each part, favorites first, then the app's order (sort keeps ties in place).
  const rank = (id: GameId) => (done?.[id] ? 2 : 0) + (favorites.includes(id) ? 0 : 1);
  const tiles = [...dailies].sort((a, b) => rank(a.id) - rank(b.id));
  return (
    <section aria-labelledby="today-heading" className="flex flex-col gap-3">
      <SectionTitle icon={CalendarCheck} id="today-heading" extra={<span className="text-muted-foreground text-xs">New at midnight</span>}>
        Today
      </SectionTitle>
      {/* Hidden, with its space kept, until we know what's done, so tiles don't move under a finger.
          On a phone three tiles and part of the fourth fit, whatever its width, so you can see the row scrolls. */}
      <ul className={cn(SIDEWAYS, '-mt-1 gap-2 pt-1 sm:gap-3', !done && 'invisible')} aria-busy={!done}>
        {tiles.map(({ id, name, Icon, daily }) => (
          <li key={id} className="flex w-[min(8rem,calc((100vw-2.5rem)/3.4))] shrink-0">
            <Link
              href={daily.href}
              className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl border px-1 py-3 text-center focus-visible:ring-2 focus-visible:outline-none"
            >
              <Icon className="size-12 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <span className="text-sm leading-tight font-bold">{name}</span>
                <span className="text-muted-foreground text-xs">{daily.label}</span>
                {done?.[id] ? (
                  <span className="mt-auto inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                    <Check aria-hidden className="size-3.5" strokeWidth={3} />
                    Done
                  </span>
                ) : (
                  <span className="bg-primary text-primary-foreground mt-auto rounded-full px-2.5 py-0.5 text-xs font-bold">Play</span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- Popular games ----------

function usePopular(): GameId[] | null {
  const [ids, setIds] = useState<GameId[] | null>(null);
  useEffect(() => {
    let live = true;
    api<unknown[]>('/api/plays/popular').then(
      (r) => live && setIds(r.filter(isGameId)),
      () => live && setIds([]),
    );
    return () => {
      live = false;
    };
  }, []);
  return ids;
}

function Popular() {
  const ids = usePopular();
  if (ids && ids.length === 0) return null; // No signal: nothing to rank by.
  const [top, ...rest] = (ids ?? []).map(gameOf);
  return (
    <section aria-labelledby="popular-heading" className="flex flex-col gap-3">
      <SectionTitle icon={Flame} id="popular-heading">
        Popular games
      </SectionTitle>
      <ol className="grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-6" aria-busy={!ids}>
        {top ? (
          <>
            <li className="relative col-span-2 flex">
              <Link
                href={`/${top.slug}`}
                className="bg-header text-header-foreground focus-visible:ring-ring flex flex-1 items-center gap-3 rounded-2xl p-3 shadow-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:gap-4 sm:p-4"
              >
                <top.Icon className="size-[4.5rem] shrink-0 sm:size-24" />
                <span className="flex min-w-0 flex-col gap-1 pr-6">
                  <span className="bg-brand-accent text-brand-accent-foreground self-start rounded-full px-2 py-0.5 text-xs font-extrabold tracking-wider whitespace-nowrap">
                    #1
                  </span>
                  <span className="font-heading text-lg leading-tight font-bold sm:text-xl">{top.name}</span>
                  <span className="text-sm leading-snug opacity-90">{top.hook}</span>
                </span>
              </Link>
              <TileStar game={top.id} onDark className="absolute top-0.5 right-0.5" />
            </li>
            {rest.map((g, i) => (
              <GameTile key={g.id} game={g} rank={i + 2} />
            ))}
          </>
        ) : (
          Array.from({ length: 5 }, (_, i) => <li key={i} className={cn('bg-muted h-40 animate-pulse rounded-2xl', i === 0 && 'col-span-2')} />)
        )}
      </ol>
    </section>
  );
}

// ---------- All games ----------

function matches(g: Game, q: string): boolean {
  if (!q) return true;
  const text = `${g.name} ${g.hook} ${g.tagline} ${GAME_TYPE_INFO[GAME_TYPE_OF[g.id]].name}`.toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => text.includes(w));
}

function AllGames() {
  const [q, setQ] = useState('');
  const [who, setWho] = useState<Who>('any');
  const found = GAMES.filter((g) => matches(g, q.trim()));
  const sections = byType(found.filter((g) => suits(g.players, who)));
  return (
    <section aria-labelledby="all-heading" className="flex flex-col gap-3">
      <SectionTitle icon={LayoutGrid} id="all-heading">
        All games
      </SectionTitle>
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative flex items-center md:w-80 md:shrink-0">
          <Search aria-hidden className="text-muted-foreground pointer-events-none absolute left-3.5 size-5" />
          <label htmlFor="game-search" className="sr-only">
            Search games
          </label>
          <input
            id="game-search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Search games"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQ('')}
            className="bg-card border-input focus-visible:ring-ring h-12 w-full rounded-xl border pr-11 pl-11 text-base focus-visible:ring-2 focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQ('')}
              className="focus-visible:ring-ring absolute right-0.5 flex size-11 items-center justify-center rounded-lg focus-visible:ring-2 focus-visible:outline-none"
            >
              <X className="text-muted-foreground size-5" />
            </button>
          )}
        </div>
        <div role="radiogroup" aria-label="Who’s playing?" className="bg-muted grid flex-1 grid-cols-4 gap-1 rounded-2xl p-1">
          {WHO.map((w) => {
            const on = who === w;
            const n = found.filter((g) => suits(g.players, w)).length;
            return (
              <button
                key={w}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setWho(w)}
                className={cn(
                  'focus-visible:ring-ring flex min-h-[3.25rem] flex-col items-center justify-center rounded-xl px-1 focus-visible:ring-2 focus-visible:outline-none',
                  on ? 'bg-primary text-primary-foreground shadow-sm' : 'hover:bg-card/60',
                )}
              >
                <span className="text-sm leading-tight font-bold">{WHO_LABEL[w]}</span>
                <span className={cn('text-[0.6875rem]', on ? 'opacity-85' : 'text-muted-foreground')}>
                  {n} {n === 1 ? 'game' : 'games'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {sections.length === 0 && (
        <p className="text-muted-foreground rounded-2xl border-2 border-dashed px-4 py-6 text-center text-sm">
          No games match. Try another word, or set Who’s playing back to Any.
        </p>
      )}
      {sections.map(({ type, games }) => {
        const Icon = TYPE_ICONS[type];
        return (
          <section key={type} id={type} aria-labelledby={`${type}-heading`} className="flex scroll-mt-[calc(env(safe-area-inset-top)+4.75rem)] flex-col gap-2.5 pt-2">
            <div className="flex flex-wrap items-baseline gap-x-2 px-1">
              <h3 id={`${type}-heading`} className="flex items-center gap-1.5 self-center text-base font-bold">
                <Icon aria-hidden className="text-primary size-4.5" strokeWidth={2.25} />
                {GAME_TYPE_INFO[type].name}
              </h3>
              <p className="text-muted-foreground text-xs">{GAME_TYPE_INFO[type].blurb}</p>
            </div>
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 md:grid-cols-6">
              {games.map((g) => (
                <GameTile key={g.id} game={g} />
              ))}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

function GameTile({ game: { id, slug, name, hook, Icon, players }, rank }: { game: Game; rank?: number }) {
  return (
    <li className="relative flex">
      <Link
        href={`/${slug}`}
        className="bg-card shadow-card focus-visible:ring-ring active:bg-muted flex flex-1 flex-col items-center gap-1.5 rounded-2xl border px-1.5 pt-4 pb-3 text-center focus-visible:ring-2 focus-visible:outline-none"
      >
        <Icon className="size-14 sm:size-16" />
        <span className="text-sm leading-tight font-bold">{name}</span>
        <span className="text-muted-foreground text-xs leading-snug">{hook}</span>
        <span className="text-muted-foreground mt-auto inline-flex items-center gap-1 pt-0.5 text-[0.6875rem] font-semibold">
          <Users aria-hidden className="size-3" />
          {playersLabel(players)}
          {players.computer && <span className="sr-only">, computer players can join in</span>}
        </span>
      </Link>
      {rank && (
        <span
          aria-label={`Number ${rank}`}
          className="bg-brand-accent text-brand-accent-foreground absolute top-2 left-2 flex size-6 items-center justify-center rounded-full text-xs font-extrabold"
        >
          {rank}
        </span>
      )}
      <TileStar game={id} className="absolute top-0 right-0" />
    </li>
  );
}
