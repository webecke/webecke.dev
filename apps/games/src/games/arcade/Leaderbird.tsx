/**
 * The arcade games' leader birds: each person's best run today, and their best ever.
 * Signed-in people only; names and pictures come from usePeople(), as the boards store
 * account ids only.
 *
 *   /<game>/leaderbird        today
 *   /<game>/leaderbird/best   all time
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Avatar, Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ARCADE_NAMES, reachedLabel, type ArcadeBoard, type ArcadeEntry, type ArcadeGame } from '../../../shared/arcade';
import { api } from '../../api';
import { Link, navigate } from '../../router';
import { clock } from '../birdle/Leaderbird';
import { today } from '../waddle/levels';
import { sendRuns } from './sync';

export function ArcadeLeaderPage({ game, board }: { game: ArcadeGame; board: 'today' | 'best' }) {
  const { user, loading, login } = useUser();
  const tabs = [
    { id: 'today', label: 'Today', href: `/${game}/leaderbird` },
    { id: 'best', label: 'All time', href: `/${game}/leaderbird/best` },
  ] as const;
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label={`Back to ${ARCADE_NAMES[game]}`} onClick={() => navigate(`/${game}`)}>
          <ArrowLeft />
        </Button>
        <h2 className="flex-1 text-2xl font-bold">{ARCADE_NAMES[game]} leader birds</h2>
        <Trophy className="size-6 shrink-0 text-[#f59e0b]" aria-hidden />
      </div>

      <nav className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" aria-label="Leader birds">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={board === t.id ? 'page' : undefined}
            className={cn(
              'focus-visible:ring-ring flex h-11 items-center justify-center rounded-md font-semibold focus-visible:ring-2 focus-visible:outline-none',
              board === t.id ? 'bg-primary text-primary-foreground shadow-card' : 'text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <p className="text-muted-foreground text-sm">
        {board === 'best' ? 'Everyone’s best run ever.' : 'Everyone’s best run today. Play as many as you like: only your best counts.'} A tie goes to whoever got further, then whoever got there first.
      </p>

      {loading ? <Spinner /> : !user ? <SignInPrompt login={login} /> : <BoardList game={game} board={board === 'best' ? 'best' : `daily:${today()}`} />}
    </Container>
  );
}

/** Beside or under a game: today's leader bird, after sending anything waiting. */
export function TodayLeaderbird({ game, refresh }: { game: ArcadeGame; refresh?: number }) {
  const { user, loading, login } = useUser();
  return (
    <section className="flex w-full flex-col gap-3" aria-label="Today’s leader bird">
      <div className="flex items-center gap-2">
        <Trophy className="size-5 shrink-0 text-[#f59e0b]" aria-hidden />
        <h3 className="min-w-0 flex-1 text-lg font-bold md:text-base">Today’s leader bird</h3>
        <Link href={`/${game}/leaderbird`} className="text-primary -my-2 flex min-h-11 shrink-0 items-center text-sm font-semibold underline-offset-4 hover:underline">
          See all
        </Link>
      </div>
      {loading ? <Spinner /> : !user ? <SignInPrompt login={login} small /> : <BoardList game={game} board={`daily:${today()}`} refresh={refresh} limit={5} />}
    </section>
  );
}

function SignInPrompt({ login, small }: { login: () => void; small?: boolean }) {
  return (
    <div className={cn('bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border text-center', small ? 'p-4' : 'p-6')}>
      <p className={cn(small && 'text-muted-foreground text-sm')}>Sign in to see the leader birds, and to get on them yourself. Today’s runs still count if you sign in later today.</p>
      <Button variant={small ? 'outline' : 'default'} size={small ? 'sm' : 'default'} onClick={() => login()}>
        <Trophy /> Sign in
      </Button>
    </div>
  );
}

function BoardList({ game, board, refresh = 0, limit }: { game: ArcadeGame; board: string; refresh?: number; limit?: number }) {
  const [data, setData] = useState<ArcadeBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setError(null);
    void sendRuns(game)
      .then(() => api<ArcadeBoard>(`/api/arcade/boards/${game}/${encodeURIComponent(board)}`))
      .then(
        (b) => live && setData(b),
        (e: Error) => live && setError(e.message),
      );
    return () => {
      live = false;
    };
  }, [game, board, refresh]);

  const top = data ? data.entries.slice(0, limit ?? data.entries.length) : [];
  const rows = data ? [...top, ...(data.me && !top.some((e) => e.userId === data.me!.userId) ? [data.me] : [])] : [];
  const { people } = usePeople(rows.map((r) => r.userId));

  if (error) return <p className="text-destructive text-center">{error}</p>;
  if (!data) return <Spinner />;
  if (rows.length === 0) return <p className="text-muted-foreground py-4 text-center">{board === 'best' ? 'Nobody’s played yet.' : 'Nobody’s played today yet. Be the first!'}</p>;
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <Row key={row.userId} game={game} row={row} name={people[row.userId]?.name ?? 'Someone'} picture={people[row.userId]?.picture} me={row.userId === data.me?.userId} gap={i === top.length && i > 0} compact={limit !== undefined} />
      ))}
    </ol>
  );
}

const MEDAL = ['bg-[#f5c542] text-[#3d2e00]', 'bg-[#cfd8e3] text-[#1f2a37]', 'bg-[#e3a272] text-[#3b1d06]'];

/** `compact`: beside a game on a wide screen, where the column is narrow, the picture makes way for the name. */
function Row({ game, row, name, picture, me, gap, compact }: { game: ArcadeGame; row: ArcadeEntry; name: string; picture?: string | null; me: boolean; gap: boolean; compact: boolean }) {
  return (
    <li className={cn(gap && 'mt-3 border-t border-dashed pt-3')}>
      <div className={cn('shadow-card flex items-center gap-3 rounded-xl border px-3 py-2', me ? 'bg-highlight text-highlight-foreground border-transparent' : 'bg-card')}>
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums', MEDAL[row.rank - 1] ?? 'bg-muted')}>{row.rank}</span>
        <Avatar name={name} src={picture} className={cn('size-9', compact && 'md:hidden')} />
        <span className="min-w-0 flex-1 truncate font-medium">
          {name}
          {me && <span className="font-normal opacity-70"> (you)</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end leading-tight">
          <span className="font-semibold tabular-nums">{row.score.toLocaleString()}</span>
          <span className="text-xs tabular-nums opacity-70">
            {reachedLabel(game, row.reached)} · {clock(row.seconds)}
          </span>
        </span>
      </div>
    </li>
  );
}

function Spinner() {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-2 py-6">
      <LoaderCircle className="size-5 animate-spin" /> Loading…
    </p>
  );
}
