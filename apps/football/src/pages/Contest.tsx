/** One contest: the bracket (or the games), with anyone's picks on it, and the standings. */
import { Button, Card, CardContent, CardHeader, CardTitle, Container, Label, NativeSelect, Sherryl } from '@webecke/ui';
import { ArrowLeft, Pencil } from 'lucide-react';
import { CONTESTS } from '../../shared/contests';
import { hasStarted } from '../../shared/scoring';
import type { ContestId, Game } from '../../shared/types';
import { Bracket, bracketShape, GameBox } from '../components/Bracket';
import { ContestStandings } from '../components/Standings';
import { dayText, useBoard, usePlayerNames } from '../data';
import { Link, navigate } from '../router';

export function ContestPage({ contest, player: asked }: { contest: ContestId; player: string | null }) {
  const { games, board, tables, mine, now } = useBoard();
  const { nameOf } = usePlayerNames();
  const info = CONTESTS[contest];
  const rows = tables[contest];
  const meId = board?.me?.id ?? null;
  const own = games.filter((g) => g.contest === contest);
  const open = own.filter((g) => !hasStarted(g, now()));
  const left = open.filter((g) => !mine[g.id]).length;

  // Whose picks to show: the one asked for, else yours, else the leader's.
  // You're on the list even before your first pick, so you can see your own (empty) bracket.
  const players = [...(meId && !rows.some((r) => r.player === meId) ? [meId] : []), ...rows.map((r) => r.player)];
  const player = asked && players.includes(asked) ? asked : (meId ?? players[0] ?? null);
  const shape = bracketShape(games, contest);

  return (
    <Container className="flex flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:gap-6 sm:py-8">
      <div className="flex items-start gap-2">
        <Link href="/" aria-label="Home" className="hover:bg-accent -ml-2 flex size-11 shrink-0 items-center justify-center rounded-md">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold">{info.name}</h2>
          <p className="text-muted-foreground">{info.tagline}</p>
        </div>
      </div>

      {open.length > 0 && (
        <Button size="lg" className="w-full sm:w-auto sm:self-start" onClick={() => navigate(`/play/${contest}`)}>
          <Pencil /> {!meId ? 'Sign in to play' : left ? `Make your picks (${left} to go)` : 'Change my picks'}
        </Button>
      )}

      {!own.length ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <Sherryl pose="sleeping" />
            <p className="font-semibold">{info.waiting ?? 'No games yet.'}</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {players.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="whose">Showing picks for</Label>
              <NativeSelect id="whose" value={player ?? ''} onChange={(e) => navigate(`/c/${contest}?p=${encodeURIComponent(e.target.value)}`, true)}>
                {players.map((p) => (
                  <option key={p} value={p}>
                    {nameOf(p).name}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
          {shape.connected.length > 0 && <Bracket contest={contest} player={player} />}
          {shape.loose.length > 0 && <GameList games={shape.loose} player={player} />}
        </>
      )}

      {own.length > 0 && (
        <Card className="overflow-hidden">
          <CardHeader>
            <CardTitle>Standings</CardTitle>
          </CardHeader>
          <ContestStandings contest={contest} rows={rows} viewing={player} />
        </Card>
      )}
    </Container>
  );
}

/** Games on their own (bowls, wild-card games), by day. */
function GameList({ games, player }: { games: Game[]; player: string | null }) {
  const { board } = useBoard();
  const picks = (player && board?.picks[player]) || {};
  const sorted = [...games].sort((x, y) => x.kickoff.localeCompare(y.kickoff));
  const days = [...new Set(sorted.map((g) => dayText(g.kickoff)))];
  return (
    <div className="flex flex-col gap-4">
      {days.map((d) => (
        <section key={d} className="flex flex-col gap-2">
          <h3 className="text-muted-foreground text-sm font-semibold">{d}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {sorted
              .filter((g) => dayText(g.kickoff) === d)
              .map((g) => (
                <GameBox key={g.id} game={g} picks={picks} showPick={!!player} className="bg-card shadow-card min-h-[120px]" />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
