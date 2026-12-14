/** The front page: how you're doing, what's next, the three contests, and the All-Around. */
import { useUser } from '@webecke/sdk/react';
import { Button, Card, CardHeader, CardTitle, cn, Container } from '@webecke/ui';
import { ArrowRight, Check, ChevronLeft, ChevronRight, LogIn } from 'lucide-react';
import { useRef } from 'react';
import { CONTEST_IDS, CONTESTS, roundName, SEASON } from '../../shared/contests';
import { hasStarted, sideTeam } from '../../shared/scoring';
import type { ContestId, Game } from '../../shared/types';
import { BowlLogo, teamColors, TeamLogo } from '../components/bits';
import { Rules } from '../components/Rules';
import { AllAroundStandings, Podium } from '../components/Standings';
import { dayText, shortKickoffText, useBoard } from '../data';
import { Link } from '../router';

const EMOJI: Record<ContestId, string> = { bowls: '🥣', cfp: '🏆', nfl: '🏟️' };

/** "in 45 min", "in 5 hr", "in 3 days". */
function untilText(ms: number): string {
  if (ms < 3_600_000) return `in ${Math.max(1, Math.round(ms / 60_000))} min`;
  if (ms < 86_400_000) return `in ${Math.round(ms / 3_600_000)} hr`;
  const days = Math.round(ms / 86_400_000);
  return `in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export function Home() {
  const { overall } = useBoard();
  return (
    <>
      <Hero />
      <Container wide className="flex flex-col gap-6 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:gap-8">
        <UpNext />
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Contests</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {CONTEST_IDS.map((c) => (
              <ContestCard key={c} contest={c} />
            ))}
          </div>
        </section>
        <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>All-Around</CardTitle>
              <p className="text-muted-foreground text-sm">Every contest counts. Win one, or win them all.</p>
            </CardHeader>
            {overall.length >= 3 ? (
              <>
                <div className="border-b">
                  <Podium rows={overall.slice(0, 3)} />
                </div>
                <AllAroundStandings rows={overall.slice(3)} empty={null} />
              </>
            ) : (
              <AllAroundStandings rows={overall} />
            )}
          </Card>
          <Rules />
        </div>
      </Container>
    </>
  );
}

/** The green banner: a welcome, your standing, and the one thing to do next. */
function Hero() {
  const { user, login } = useUser();
  const { games, mine, overall, board, now, teams, gameMap } = useBoard();
  const t = now();
  /** "Indiana at BYU" when both teams are known, else the game's own name. */
  const gameTitle = (g: Game) => {
    const [a, b] = [sideTeam(g.a, gameMap), sideTeam(g.b, gameMap)].map((id) => (id ? teams[id]?.name : null));
    return a && b ? `${a} vs ${b}` : g.name;
  };
  const toPick = board?.me ? games.filter((g) => !hasStarted(g, t) && !mine[g.id]) : [];
  const soonest = [...toPick].sort((x, y) => x.kickoff.localeCompare(y.kickoff))[0];
  const me = overall.find((r) => r.player === board?.me?.id);
  const first = user?.name.split(/\s+/)[0];

  return (
    <div className="bg-header text-header-foreground yard-lines">
      <Container wide className="flex flex-col gap-3 py-6 sm:py-10">
        <p className="text-brand-accent text-sm font-bold tracking-widest uppercase">
          {SEASON}–{(SEASON + 1) % 100} season
        </p>
        {user ? (
          <>
            <h2 className="text-3xl font-bold sm:text-4xl">{first ? `Hi, ${first}.` : 'Welcome back.'}</h2>
            {me && (
              <div className="flex flex-wrap gap-2">
                <Stat value={`#${me.rank}`} label="All-Around" />
                <Stat value={String(me.total)} label="points" />
              </div>
            )}
            {soonest ? (
              <div className="mt-1 flex flex-col gap-2">
                <Link
                  href={`/play/${soonest.contest}`}
                  className="bg-brand-accent text-brand-accent-foreground shadow-lifted flex min-h-12 items-center justify-between gap-2 self-stretch rounded-lg px-4 py-3 text-lg font-bold transition-transform active:scale-[0.98] sm:self-start"
                >
                  {toPick.length} {toPick.length === 1 ? 'pick' : 'picks'} to make
                  <ArrowRight className="size-5" aria-hidden />
                </Link>
                <p className="text-sm opacity-90">
                  Next to lock: {gameTitle(soonest)}, {untilText(Date.parse(soonest.kickoff) - t)}.
                </p>
              </div>
            ) : (
              board?.me && <p className="opacity-90">You’re all picked. Sit back and watch.</p>
            )}
          </>
        ) : (
          <>
            <h2 className="text-3xl font-bold sm:text-4xl">Three contests. One family champ.</h2>
            <p className="max-w-xl opacity-90">Pick the winners and the margins. Win a contest, or win them all.</p>
            <Button className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 mt-1 self-start" onClick={() => login()}>
              <LogIn /> Sign in to play
            </Button>
          </>
        )}
      </Container>
    </div>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <span className="flex items-baseline gap-1.5 rounded-lg bg-white/12 px-3 py-1.5">
      <span className="text-xl font-bold tabular-nums">{value}</span>
      <span className="text-sm opacity-85">{label}</span>
    </span>
  );
}

/** Games on now and coming up, across every contest, to swipe through. */
function UpNext() {
  const { games, gameMap, now } = useBoard();
  const t = now();
  const known = (g: Game) => !!sideTeam(g.a, gameMap) && !!sideTeam(g.b, gameMap);
  const live = games.filter((g) => g.status === 'live');
  const soon = games
    .filter((g) => g.status === 'scheduled' && !hasStarted(g, t) && known(g))
    .sort((x, y) => x.kickoff.localeCompare(y.kickoff))
    .slice(0, 10 - live.length);
  const shown = [...live, ...soon];
  const strip = useRef<HTMLUListElement>(null);
  if (!shown.length) return null;
  const scroll = (dir: 1 | -1) => strip.current?.scrollBy({ left: dir * 272, behavior: 'smooth' });
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{live.length ? 'On now & up next' : 'Up next'}</h2>
        {shown.length > 1 && (
          <span className="flex gap-1">
            <Button variant="outline" size="icon" aria-label="Earlier games" onClick={() => scroll(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="outline" size="icon" aria-label="Later games" onClick={() => scroll(1)}>
              <ChevronRight />
            </Button>
          </span>
        )}
      </div>
      <ul
        ref={strip}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      >
        {shown.map((g) => (
          <li key={g.id} className="w-[min(78vw,260px)] shrink-0 snap-start">
            <GameCard game={g} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function GameCard({ game }: { game: Game }) {
  const { teams, gameMap, mine, board } = useBoard();
  const pick = mine[game.id];
  const picked = pick ? (pick.swapTeam ?? pick.team) : null;
  const live = game.status === 'live';
  const title = game.name === roundName(game.contest, game.round) ? `${CONTESTS[game.contest].name}: ${game.name}` : game.name;
  return (
    <Link href={`/c/${game.contest}`} className="bg-card shadow-card flex h-full flex-col gap-2 rounded-xl border p-3">
      <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <BowlLogo name={game.name} className="size-5 rounded-sm p-px" />
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
      </div>
      {(['a', 'b'] as const).map((k) => {
        const id = sideTeam(game[k], gameMap);
        const team = id ? teams[id] : null;
        if (!team) return null;
        const score = k === 'a' ? game.aScore : game.bScore;
        const mineHere = picked === team.id;
        return (
          <div
            key={k}
            className={cn('flex min-h-10 items-center gap-2 rounded-lg px-2', !mineHere && 'bg-muted/60')}
            style={mineHere ? teamColors(team) : undefined}
          >
            {mineHere ? (
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                <TeamLogo team={team} light className="size-full" />
              </span>
            ) : (
              <TeamLogo team={team} className="size-7" />
            )}
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate font-semibold">{team.name}</span>
              {team.record && <span className={cn('block text-xs', mineHere ? 'opacity-85' : 'text-muted-foreground')}>{team.record}</span>}
            </span>
            {live && score != null ? (
              <span className="text-lg font-bold tabular-nums">{score}</span>
            ) : (
              mineHere && <Check className="size-5 shrink-0" aria-label="Your pick" />
            )}
          </div>
        );
      })}
      <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
        {live ? (
          <span className="text-miss inline-flex items-center gap-1 font-semibold">
            <span className="bg-miss size-1.5 animate-pulse rounded-full" aria-hidden />
            LIVE{game.clock ? ` · ${game.clock}` : ''}
          </span>
        ) : (
          <span className="text-muted-foreground">{shortKickoffText(game.kickoff)}</span>
        )}
        {board?.me && !live && !pick && <span className="bg-brand-accent text-brand-accent-foreground rounded-full px-2 py-0.5 font-semibold">Pick it</span>}
      </div>
    </Link>
  );
}

function ContestCard({ contest }: { contest: ContestId }) {
  const { games, mine, tables, board, now } = useBoard();
  const info = CONTESTS[contest];
  const own = games.filter((g) => g.contest === contest);
  const open = own.filter((g) => !hasStarted(g, now()));
  const picked = open.filter((g) => mine[g.id]).length;
  const me = tables[contest].find((r) => r.player === board?.me?.id);
  const next = [...open].sort((x, y) => x.kickoff.localeCompare(y.kickoff))[0];
  const left = board?.me ? open.length - picked : 0;

  return (
    <Link href={`/c/${contest}`} className="bg-card shadow-card hover:shadow-lifted group flex flex-col gap-3 rounded-xl border p-4 transition-shadow">
      <div className="flex items-center gap-3">
        <span className="bg-primary/10 flex size-12 shrink-0 items-center justify-center rounded-xl text-2xl" aria-hidden>
          {EMOJI[contest]}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="text-lg font-bold">{info.name}</span>
            {left > 0 && <span className="bg-brand-accent text-brand-accent-foreground rounded-full px-2 py-0.5 text-xs font-bold">{left} to pick</span>}
          </span>
          <span className="text-muted-foreground block text-sm">
            {!own.length ? 'Coming soon' : next ? `${own.length} games · next ${dayText(next.kickoff)}` : `${own.length} games · all kicked off`}
          </span>
        </span>
        {me ? (
          <span className="text-right">
            <span className="block text-2xl leading-none font-bold tabular-nums">{me.points}</span>
            <span className="text-muted-foreground text-xs">#{me.rank}</span>
          </span>
        ) : (
          <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-0.5" aria-hidden />
        )}
      </div>
      {!own.length ? (
        <p className="text-muted-foreground text-sm">{info.waiting}</p>
      ) : (
        board?.me &&
        open.length > 0 && (
          <div className="flex items-center gap-2">
            <div className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
              <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${(picked / open.length) * 100}%` }} />
            </div>
            <span className="text-muted-foreground text-xs tabular-nums">
              {picked}/{open.length} picked
            </span>
          </div>
        )
      )}
    </Link>
  );
}
