/** The front page: the three contests, how you're doing in each, and the All-Around. */
import { useUser } from '@webecke/sdk/react';
import { Button, Card, CardHeader, CardTitle, cn, Container } from '@webecke/ui';
import { ChevronRight, LogIn } from 'lucide-react';
import { CONTEST_IDS, CONTESTS, SEASON } from '../../shared/contests';
import { hasStarted } from '../../shared/scoring';
import type { ContestId } from '../../shared/types';
import { Rules } from '../components/Rules';
import { AllAroundStandings } from '../components/Standings';
import { kickoffText, useBoard } from '../data';
import { Link } from '../router';

const EMOJI: Record<ContestId, string> = { bowls: '🥣', cfp: '🏆', nfl: '🏟️' };

export function Home() {
  const { user, login } = useUser();
  const { overall } = useBoard();
  return (
    <>
      <div className="bg-primary text-primary-foreground yard-lines">
        <Container className="flex flex-col gap-2 py-6 sm:py-10">
          <p className="text-brand-accent text-sm font-bold tracking-widest uppercase">
            {SEASON}–{(SEASON + 1) % 100} season
          </p>
          <h2 className="text-3xl font-bold sm:text-4xl">Three contests. One family champ.</h2>
          <p className="opacity-90">Pick the winners and the margins. Win a contest, or win them all.</p>
          {!user && (
            <Button className="bg-brand-accent text-brand-accent-foreground hover:bg-brand-accent/90 mt-2 self-start" onClick={() => login()}>
              <LogIn /> Sign in to play
            </Button>
          )}
        </Container>
      </div>
      <Container className="flex flex-col gap-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6">
        <div className="grid gap-3 sm:grid-cols-3">
          {CONTEST_IDS.map((c) => (
            <ContestCard key={c} contest={c} />
          ))}
        </div>
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>All-Around</CardTitle>
          </CardHeader>
          <AllAroundStandings rows={overall} />
        </Card>
        <Rules />
      </Container>
    </>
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
  const needsPicks = !!board?.me && open.length > picked;

  return (
    <Link href={`/c/${contest}`} className="bg-card shadow-card hover:shadow-lifted group flex flex-col gap-3 rounded-xl border p-4 transition-shadow">
      <div className="flex items-center gap-3">
        <span className="bg-muted flex size-12 shrink-0 items-center justify-center rounded-full text-2xl" aria-hidden>
          {EMOJI[contest]}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-bold">{info.name}</span>
          <span className="text-muted-foreground block text-sm">{own.length ? `${own.length} games` : 'Coming soon'}</span>
        </span>
        <ChevronRight className="text-muted-foreground size-5 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
      {!own.length ? (
        <p className="text-muted-foreground text-sm">{info.waiting}</p>
      ) : (
        <>
          {board?.me && open.length > 0 && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-sm">
                <span>Your picks</span>
                <span className="font-semibold tabular-nums">
                  {picked} of {open.length} open
                </span>
              </div>
              <div className="bg-muted h-2 overflow-hidden rounded-full">
                <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${(picked / open.length) * 100}%` }} />
              </div>
            </div>
          )}
          <div className="flex items-end justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{next ? `Next: ${kickoffText(next.kickoff)}` : 'All games kicked off'}</span>
            {me && (
              <span className="text-right">
                <span className="block text-2xl leading-none font-bold tabular-nums">{me.points}</span>
                <span className="text-muted-foreground text-xs">pts · #{me.rank}</span>
              </span>
            )}
          </div>
          {needsPicks && (
            <span className={cn('bg-brand-accent text-brand-accent-foreground rounded-md px-3 py-2 text-center text-sm font-semibold')}>
              {open.length - picked} {open.length - picked === 1 ? 'game needs' : 'games need'} your pick
            </span>
          )}
        </>
      )}
    </Link>
  );
}
