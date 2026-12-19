/** One contest: the bracket (or the games), with anyone's picks on it, and the standings. */
import { Avatar, Card, CardContent, CardHeader, CardTitle, cn, Container, NativeSelect, Sherryl } from '@webecke/ui';
import { ArrowLeft, ArrowRight, Pencil } from 'lucide-react';
import { CONTESTS, roundName } from '../../shared/contests';
import { hasStarted, sideSeed, sideTeam, type StandingRow } from '../../shared/scoring';
import type { ContestId, Game, Pick } from '../../shared/types';
import { CONTEST_EMOJI, StatusLine, BowlLogo, teamColors, TeamLogo } from '../components/bits';
import { Bracket, bracketShape, PickLine } from '../components/Bracket';
import { Rules } from '../components/Rules';
import { ContestStandings } from '../components/Standings';
import { dayText, kickoffText, useBoard, usePlayerNames } from '../data';
import { Link, navigate } from '../router';

export function ContestPage({ contest, player: asked }: { contest: ContestId; player: string | null }) {
  const { games, board, tables } = useBoard();
  const rows = tables[contest];
  const meId = board?.me?.id ?? null;
  const own = games.filter((g) => g.contest === contest);

  // Whose picks to show: the one asked for, else yours, else the leader's.
  // You're on the list even before your first pick, so you can see your own (empty) bracket.
  const players = [...(meId && !rows.some((r) => r.player === meId) ? [meId] : []), ...rows.map((r) => r.player)];
  const player = asked && players.includes(asked) ? asked : (meId ?? players[0] ?? null);
  const shape = bracketShape(games, contest);
  const pickem = shape.connected.length === 0;

  const standings = own.length > 0 && (
    <Card className="overflow-hidden">
      <CardHeader>
        <CardTitle>Standings</CardTitle>
      </CardHeader>
      <ContestStandings contest={contest} rows={rows} viewing={player} />
    </Card>
  );

  return (
    <>
      <Banner contest={contest} />
      <Container wide className="flex flex-col gap-6 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {!own.length ? (
          <>
            <Card>
              <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
                <Sherryl pose="sleeping" />
                <p className="font-semibold">{CONTESTS[contest].waiting ?? 'No games yet.'}</p>
              </CardContent>
            </Card>
            <Rules />
          </>
        ) : pickem ? (
          // Pick'em: the games, with the standings and rules beside them on a wide screen.
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-6">
              <WhosePicks contest={contest} players={players} player={player} />
              <GameList games={shape.loose} player={player} />
            </div>
            <div className="flex flex-col gap-6">
              {standings}
              <Rules />
            </div>
          </div>
        ) : (
          // Bracket: it needs the full width, so the standings go under it.
          <>
            <WhosePicks contest={contest} players={players} player={player} />
            <Bracket contest={contest} player={player} />
            {shape.loose.length > 0 && <GameList games={shape.loose} player={player} />}
            <div className="grid items-start gap-6 lg:grid-cols-2">
              {standings}
              <div className="flex flex-col gap-6">
                <Rounds contest={contest} />
                <Rules />
              </div>
            </div>
          </>
        )}
      </Container>
    </>
  );
}

/** The green banner: the contest, how you're doing in it, and the button to pick. */
function Banner({ contest }: { contest: ContestId }) {
  const { games, board, tables, mine, now } = useBoard();
  const info = CONTESTS[contest];
  const own = games.filter((g) => g.contest === contest);
  const open = own.filter((g) => !hasStarted(g, now()));
  const left = open.filter((g) => !mine[g.id]).length;
  const meId = board?.me?.id ?? null;
  const rows = tables[contest];
  const me = rows.find((r) => r.player === meId);
  const done = own.filter((g) => g.status === 'final').length;

  return (
    <div className="bg-header text-header-foreground yard-lines">
      <Container wide className="flex flex-col gap-4 py-5 sm:py-8">
        <div className="flex items-start gap-3">
          <Link
            href="/"
            aria-label="Home"
            className="-ml-2 flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-white/12 text-2xl" aria-hidden>
            {CONTEST_EMOJI[contest]}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl leading-tight font-bold sm:text-3xl">{info.name}</h2>
            <p className="max-w-xl text-sm opacity-90 sm:text-base">{info.tagline}</p>
          </div>
        </div>

        {own.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {me ? (
              <>
                <Stat value={String(me.points)} label="points" />
                <Stat value={`#${me.rank}`} label={`of ${rows.length}`} />
                {me.scored > 0 && <Stat value={`${me.right}/${me.scored}`} label="right" />}
              </>
            ) : (
              <>
                <Stat value={String(own.length)} label="games" />
                <Stat value={String(done)} label="played" />
              </>
            )}
          </div>
        )}

        {open.length > 0 &&
          (!meId ? (
            <CtaLink href={`/play/${contest}`}>Sign in to play</CtaLink>
          ) : left ? (
            <CtaLink href={`/play/${contest}`}>
              {left} {left === 1 ? 'pick' : 'picks'} to make
            </CtaLink>
          ) : (
            <Link
              href={`/play/${contest}`}
              className="flex min-h-11 items-center gap-2 self-start rounded-lg bg-white/12 px-4 py-2 font-semibold hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
            >
              <Pencil className="size-4" aria-hidden /> Change my picks
            </Link>
          ))}
      </Container>
    </div>
  );
}

function CtaLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="bg-brand-accent text-brand-accent-foreground shadow-lifted flex min-h-12 items-center justify-between gap-3 rounded-lg px-4 py-3 text-lg font-bold transition-transform focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:scale-[0.98] sm:self-start"
    >
      {children}
      <ArrowRight className="size-5" aria-hidden />
    </Link>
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

/** Whose picks are on the page: their picture, a native picker, and how they're doing. */
function WhosePicks({ contest, players, player }: { contest: ContestId; players: string[]; player: string | null }) {
  const { tables, board } = useBoard();
  const { nameOf } = usePlayerNames();
  if (!players.length || !player) return null;
  const who = nameOf(player);
  const row: StandingRow | undefined = tables[contest].find((r) => r.player === player);
  return (
    <div className="bg-card shadow-card flex w-full max-w-lg items-center gap-3 rounded-xl border p-3 sm:p-4">
      <Avatar name={who.name} src={who.picture} className="size-11" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor="whose" className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
          Showing picks for
        </label>
        <NativeSelect id="whose" value={player} onChange={(e) => navigate(`/c/${contest}?p=${encodeURIComponent(e.target.value)}`, true)}>
          {players.map((p) => (
            <option key={p} value={p}>
              {nameOf(p).name}
            </option>
          ))}
        </NativeSelect>
      </div>
      {row && player !== board?.me?.id && (
        <span className="shrink-0 text-right">
          <span className="block text-2xl leading-none font-bold tabular-nums">{row.points}</span>
          <span className="text-muted-foreground text-xs">#{row.rank}</span>
        </span>
      )}
    </div>
  );
}

/** Games on their own (bowls, wild-card games), in kickoff order; each card says its day. */
function GameList({ games, player }: { games: Game[]; player: string | null }) {
  const { board } = useBoard();
  const picks = (player && board?.picks[player]) || {};
  const sorted = [...games].sort((x, y) => x.kickoff.localeCompare(y.kickoff));
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {sorted.map((g) => (
        <GameCard key={g.id} game={g} pick={picks[g.id]} showPick={!!player} />
      ))}
    </div>
  );
}

/** One game in the list: its bowl, both teams with records and scores, and the pick shown. */
function GameCard({ game, pick, showPick }: { game: Game; pick: Pick | undefined; showPick: boolean }) {
  const { teams, gameMap } = useBoard();
  const final = game.status === 'final';
  const picked = pick ? (pick.swapTeam ?? pick.team) : null;
  const title = game.name === roundName(game.contest, game.round) ? CONTESTS[game.contest].name : game.name;
  return (
    <article className="bg-card shadow-card flex flex-col gap-3 rounded-xl border p-4">
      <header className="flex items-center gap-2.5">
        <BowlLogo name={game.name} className="size-9 rounded-lg" />
        <div className="min-w-0 flex-1 leading-tight">
          <h4 className="truncate font-semibold">{title}</h4>
          <p className="text-muted-foreground text-xs">
            {game.status === 'scheduled' ? (
              kickoffText(game.kickoff)
            ) : (
              <>
                {dayText(game.kickoff)} · <StatusLine game={game} />
              </>
            )}
          </p>
        </div>
      </header>
      <div className="flex flex-col gap-1.5">
        {(['a', 'b'] as const).map((k) => {
          const id = sideTeam(game[k], gameMap);
          const team = id ? teams[id] : null;
          const score = k === 'a' ? game.aScore : game.bScore;
          const other = k === 'a' ? game.bScore : game.aScore;
          const won = final && score != null && other != null && score > other;
          const seed = sideSeed(game[k], gameMap);
          const isPick = !!team && picked === team.id;
          return (
            <div
              key={k}
              className={cn('flex min-h-12 items-center gap-3 rounded-lg px-3 py-1.5', !isPick && 'bg-muted/60', final && !won && 'opacity-55')}
              style={isPick ? teamColors(team) : undefined}
            >
              {team && isPick ? (
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-white p-0.5">
                  <TeamLogo team={team} light className="size-full" />
                </span>
              ) : (
                <TeamLogo team={team} className="size-8" />
              )}
              <span className="min-w-0 flex-1 leading-tight">
                <span className={cn('block truncate', won || isPick ? 'font-bold' : 'font-semibold')}>
                  {seed != null && <span className="mr-1 text-xs opacity-70">{seed}</span>}
                  {team?.name ?? 'To be decided'}
                </span>
                {team?.record && <span className={cn('block text-xs', isPick ? 'opacity-85' : 'text-muted-foreground')}>{team.record}</span>}
              </span>
              {score != null && game.status !== 'scheduled' && <span className={cn('text-xl tabular-nums', won ? 'font-bold' : 'font-semibold')}>{score}</span>}
            </div>
          );
        })}
      </div>
      {showPick && (
        <footer className="flex min-h-6 items-center gap-1.5 border-t pt-3 text-sm">
          <PickLine game={game} pick={pick} />
        </footer>
      )}
    </article>
  );
}

/** A bracket's rounds: when each is played and what its points count for. */
function Rounds({ contest }: { contest: ContestId }) {
  const { games } = useBoard();
  const info = CONTESTS[contest];
  const own = games.filter((g) => g.contest === contest);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Rounds</CardTitle>
        <p className="text-muted-foreground text-sm">Later rounds count for more, so each round is worth about the same.</p>
      </CardHeader>
      <CardContent>
        <ol className="divide-y">
          {Object.entries(info.rounds).map(([n, r]) => {
            const inRound = own.filter((g) => g.round === Number(n)).sort((x, y) => x.kickoff.localeCompare(y.kickoff));
            if (!inRound.length) return null;
            const first = dayText(inRound[0].kickoff);
            const last = dayText(inRound[inRound.length - 1].kickoff);
            return (
              <li key={n} className="flex min-h-12 items-center gap-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{r.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {inRound.length} {inRound.length === 1 ? 'game' : 'games'} · {first === last ? first : `${first} – ${last}`}
                  </span>
                </span>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-sm font-bold tabular-nums',
                    r.mult > 1 ? 'bg-brand-accent text-brand-accent-foreground' : 'bg-muted',
                  )}
                >
                  ×{r.mult}
                </span>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
