/**
 * Play stats, for admins only (/stats): how many plays and people each game had in a day,
 * week or month, most people first, with every game's together on top.
 *
 *   /stats                       this week
 *   /stats/<day|week|month>      this day, week or month
 *   /stats/<period>/<2026-12-20> the one that day is in
 *
 * The counts come from GET /api/plays/stats (worker/plays.ts), which says no to anyone
 * else; this page only hides itself so nobody sees a broken one.
 */
import { useUser } from '@webecke/sdk/react';
import { Alert, AlertDescription, ButtonLink, Card, Container, NativeSelect, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, cn } from '@webecke/ui';
import { ArrowDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { GAME_IDS, type GameId } from '../shared/games';
import { periodLabel, periodRange, playDay, shiftPeriod, type Period, type PlayCounts, type PlayStats } from '../shared/plays';
import { api } from './api';
import { BoardTabs } from './components/Leaderboard';
import { GAMES } from './games';
import { Link } from './router';

const COLUMNS: { key: keyof PlayCounts; label: string }[] = [
  { key: 'users', label: 'Users' },
  { key: 'registeredUsers', label: 'Registered users' },
  { key: 'plays', label: 'Plays' },
  { key: 'registeredPlays', label: 'Registered plays' },
];

export function StatsPage({ period, day }: { period: Period; day: string | null }) {
  const { user, loading } = useUser();
  if (loading) return <p className="text-muted-foreground flex-1 py-10 text-center">Loading…</p>;
  if (user?.role !== 'admin')
    return (
      <Container className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
        <p className="text-lg">There’s no page here.</p>
        <ButtonLink href="/">All games</ButtonLink>
      </Container>
    );
  return <Stats period={period} day={day ?? playDay(new Date())} />;
}

function Stats({ period, day }: { period: Period; day: string }) {
  const [stats, setStats] = useState<PlayStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<keyof PlayCounts>('users');

  useEffect(() => {
    let live = true;
    setStats(null);
    setError(null);
    api<PlayStats>(`/api/plays/stats?period=${period}&day=${day}`)
      .then((s) => live && setStats(s))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [period, day]);

  const today = playDay(new Date());
  const { from } = periodRange(period, day);
  const next = shiftPeriod(period, day, 1);
  const isNow = periodRange(period, today).from === from;

  // The games played, by the column picked, then the others; and the games nobody played.
  const [rows, unplayed] = useMemo(() => {
    const counts = new Map<GameId, PlayCounts>(stats?.games.map(({ game, ...c }) => [game, c]));
    const order = [sort, ...COLUMNS.map((c) => c.key).filter((k) => k !== sort)];
    const played = GAME_IDS.flatMap((id) => {
      const c = counts.get(id);
      return c && c.plays > 0 ? [{ id, ...c }] : [];
    }).sort((a, b) => {
      for (const k of order) if (a[k] !== b[k]) return b[k] - a[k];
      return 0;
    });
    return [played, GAME_IDS.filter((id) => !counts.get(id)?.plays)];
  }, [stats, sort]);
  const top = Math.max(1, ...rows.map((r) => r[sort]));
  const gameOf = (id: GameId) => GAMES.find((g) => g.id === id)!;

  const tabs = (['day', 'week', 'month'] as const).map((p) => ({ id: p, label: p[0]!.toUpperCase() + p.slice(1), href: `/stats/${p}/${day}` }));

  return (
    <Container wide className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div>
        <h1 className="font-heading text-2xl font-bold">Play stats</h1>
        <p className="text-muted-foreground text-sm">A play is one go at a game: a level, a run, a match. Only you can see this page.</p>
      </div>

      <BoardTabs tabs={tabs} current={period} label="Period" />

      <nav className="flex items-center gap-2" aria-label="Pick the period">
        <Link
          href={`/stats/${period}/${shiftPeriod(period, day, -1)}`}
          aria-label={`The ${period} before`}
          className="hover:bg-muted focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-none"
        >
          <ChevronLeft className="size-5" />
        </Link>
        <p className="flex-1 text-center font-semibold">{periodLabel(period, day)}</p>
        {isNow ? (
          <span className="size-11 shrink-0" />
        ) : (
          <Link
            href={`/stats/${period}/${next}`}
            aria-label={`The ${period} after`}
            className="hover:bg-muted focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-none"
          >
            <ChevronRight className="size-5" />
          </Link>
        )}
      </nav>
      {!isNow && (
        <Link href={`/stats/${period}`} className="text-muted-foreground -mt-2 self-center text-sm underline">
          Back to this {period}
        </Link>
      )}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {COLUMNS.map((c) => (
              <Card key={c.key} className="gap-1 p-4 sm:gap-1 sm:p-5">
                <p className="text-muted-foreground text-sm">{c.label}</p>
                <p className="font-heading text-3xl font-bold tabular-nums">{stats ? stats.all[c.key].toLocaleString() : '…'}</p>
              </Card>
            ))}
          </div>
          <p className="text-muted-foreground -mt-1 text-xs">
            Users are different people: each signed-in person once, and each signed-out phone once. All games together counts someone who played three games once.
          </p>

          {/* On a phone the table shows one number, picked here; from sm up, all four, sorted by their headers. */}
          <label className="flex items-center gap-3 sm:hidden">
            <span className="font-medium">Rank by</span>
            <NativeSelect className="flex-1" value={sort} onChange={(e) => setSort(e.target.value as keyof PlayCounts)}>
              {COLUMNS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </NativeSelect>
          </label>

          {!stats ? (
            <p className="text-muted-foreground py-10 text-center">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="text-muted-foreground py-10 text-center">Nobody played anything this {period}.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-full">Game</TableHead>
                  {COLUMNS.map((c) => (
                    <TableHead key={c.key} aria-sort={sort === c.key ? 'descending' : 'none'} className={cn('text-right', sort !== c.key && 'hidden sm:table-cell')}>
                      <button
                        type="button"
                        onClick={() => setSort(c.key)}
                        className={cn(
                          'focus-visible:ring-ring -mx-2 inline-flex min-h-11 items-center justify-end gap-1 rounded-md px-2 text-right whitespace-nowrap focus-visible:ring-2 focus-visible:outline-none',
                          sort === c.key && 'text-foreground font-semibold',
                        )}
                      >
                        {c.label}
                        <ArrowDown className={cn('size-3.5', sort !== c.key && 'invisible')} aria-hidden />
                      </button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const game = gameOf(r.id);
                  return (
                    <TableRow key={r.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <game.Icon className="size-8 shrink-0" />
                          <div className="flex min-w-0 flex-1 flex-col gap-1">
                            <span className="truncate font-medium">{game.name}</span>
                            <span className="bg-muted h-1.5 max-w-xs overflow-hidden rounded-full" aria-hidden>
                              <span className="bg-primary block h-full rounded-full" style={{ width: `${(r[sort] / top) * 100}%` }} />
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      {COLUMNS.map((c) => (
                        <TableCell key={c.key} className={cn('text-right text-base tabular-nums', sort !== c.key && 'hidden sm:table-cell', sort === c.key && 'font-semibold')}>
                          {r[c.key].toLocaleString()}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          {stats && unplayed.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="text-muted-foreground text-sm font-semibold">
                Not played this {period} ({unplayed.length})
              </h2>
              <ul className="flex flex-wrap gap-2">
                {unplayed.map((id) => {
                  const game = gameOf(id);
                  return (
                    <li key={id} className="bg-muted text-muted-foreground flex items-center gap-2 rounded-full py-1 pr-3 pl-1 text-sm">
                      <game.Icon className="size-6 shrink-0" />
                      {game.name}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </Container>
  );
}
