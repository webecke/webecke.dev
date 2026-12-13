/**
 * Birdle's leader birds: who got each day's word in the fewest tries (then fastest), and
 * who's won the most days. Signed-in people only; names and pictures come from
 * usePeople(), as the boards store account ids only.
 *
 *   /birdle/leaderbird        today's word
 *   /birdle/leaderbird/wins   every day: most wins
 */
import { usePeople, useUser } from '@webecke/sdk/react';
import { Avatar, Button, Container, cn } from '@webecke/ui';
import { ArrowLeft, LoaderCircle, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TRIES } from '../../../shared/birdle';
import type { BirdleBoard, BirdleEntry } from '../../../shared/birdle-board';
import { api } from '../../api';
import { Link, navigate } from '../../router';
import { today } from '../waddle/levels';
import { Bird } from './Bird';
import { sendResults } from './sync';

export function BirdleLeaderPage({ board }: { board: 'today' | 'wins' }) {
  const { user, loading, login } = useUser();
  const day = today();
  const tabs = [
    { id: 'today', label: 'Today', href: '/birdle/leaderbird' },
    { id: 'wins', label: 'All time', href: '/birdle/leaderbird/wins' },
  ] as const;
  return (
    <Container className="flex flex-1 flex-col gap-4 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="Back to Birdle" onClick={() => navigate('/birdle')}>
          <ArrowLeft />
        </Button>
        <h2 className="flex-1 text-2xl font-bold">Leader birds</h2>
        <Trophy className="size-6 text-[#f59e0b]" aria-hidden />
      </div>

      <nav className="bg-muted grid grid-cols-2 gap-1 rounded-lg p-1" aria-label="Leader birds">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={board === t.id ? 'page' : undefined}
            className={cn(
              'flex h-11 items-center justify-center rounded-md font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              board === t.id ? 'bg-primary text-primary-foreground shadow-card' : 'text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-bold">{board === 'wins' ? 'Most days won' : 'Today’s word'}</h3>
        <p className="text-muted-foreground text-sm">
          {board === 'wins'
            ? 'Every day’s word, counted once each. A tie goes to fewer tries on average.'
            : 'Fewest tries wins; a tie goes to whoever was quicker, from their first letter to their last guess. Your first go at the day’s word is the one that counts.'}
        </p>
      </div>

      {loading ? (
        <Spinner />
      ) : !user ? (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <Bird className="size-24" />
          <p>Sign in to see who’s hatched it fastest, and to get on the leader birds yourself.</p>
          <Button onClick={() => login()}>
            <Trophy /> Sign in
          </Button>
        </div>
      ) : (
        <BoardList board={board === 'wins' ? 'wins' : `daily:${day}`} day={day} />
      )}
    </Container>
  );
}

/** Under a finished daily word: who did best on it, and where you are. */
export function DayLeaderbird({ day }: { day: string }) {
  const { user, loading, login } = useUser();
  return (
    <section className="flex w-full flex-col gap-3" aria-label="Leader bird">
      <div className="flex items-center gap-2">
        <Trophy className="size-5 shrink-0 text-[#f59e0b]" aria-hidden />
        <h3 className="min-w-0 flex-1 text-lg font-bold">Today’s leader bird</h3>
        <Link href="/birdle/leaderbird" className="text-primary -my-2 flex min-h-11 shrink-0 items-center text-sm font-semibold underline-offset-4 hover:underline">
          All leader birds
        </Link>
      </div>
      {loading ? (
        <Spinner />
      ) : !user ? (
        <div className="bg-card shadow-card flex flex-col items-center gap-3 rounded-xl border p-4 text-center">
          <p className="text-muted-foreground text-sm">Sign in to see the leader bird, and to get on it yourself. Today’s word still counts if you sign in later today.</p>
          <Button variant="outline" size="sm" onClick={() => login()}>
            <Trophy /> Sign in
          </Button>
        </div>
      ) : (
        <BoardList board={`daily:${day}`} day={day} />
      )}
    </section>
  );
}

/** Sends anything waiting on the phone first, so your own result is on the board it shows. */
function BoardList({ board, day }: { board: string; day: string }) {
  const [data, setData] = useState<BirdleBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    void sendResults(day)
      .then(() => api<BirdleBoard>(`/api/birdle/boards/${encodeURIComponent(board)}`))
      .then(
        (b) => live && setData(b),
        (e: Error) => live && setError(e.message),
      );
    return () => {
      live = false;
    };
  }, [board, day]);

  const rows = data ? [...data.entries, ...(data.me && !data.entries.some((e) => e.userId === data.me!.userId) ? [data.me] : [])] : [];
  const { people } = usePeople(rows.map((r) => r.userId));

  if (error) return <p className="text-destructive text-center">{error}</p>;
  if (!data) return <Spinner />;
  if (rows.length === 0) {
    return (
      <div className="text-muted-foreground flex flex-col items-center gap-2 py-6 text-center">
        <Bird className="size-16" />
        <p>{board === 'wins' ? 'Nobody’s finished a daily word yet.' : 'Nobody’s finished today’s word yet. Be the first!'}</p>
      </div>
    );
  }
  return (
    <ol className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <Row key={row.userId} row={row} name={people[row.userId]?.name ?? 'Someone'} picture={people[row.userId]?.picture} me={row.userId === data.me?.userId} gap={i === data.entries.length && i > 0} />
      ))}
    </ol>
  );
}

const MEDAL = ['bg-[#f5c542] text-[#3d2e00]', 'bg-[#cfd8e3] text-[#1f2a37]', 'bg-[#e3a272] text-[#3b1d06]'];

function Row({ row, name, picture, me, gap }: { row: BirdleEntry; name: string; picture?: string | null; me: boolean; gap: boolean }) {
  const wins = row.wins !== undefined;
  const main = wins ? `${row.wins} ${row.wins === 1 ? 'win' : 'wins'}` : row.won ? `${row.tries}/${TRIES}` : `X/${TRIES}`;
  const detail = wins ? `${row.played} played${row.average !== undefined ? ` · ${row.average} tries avg` : ''}` : row.seconds !== undefined ? clock(row.seconds) : row.won ? 'untimed' : 'didn’t get it';
  return (
    <li className={cn(gap && 'mt-3 border-t border-dashed pt-3')}>
      <div className={cn('shadow-card flex items-center gap-3 rounded-xl border px-3 py-2', me ? 'bg-highlight text-highlight-foreground border-transparent' : 'bg-card')}>
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums', MEDAL[row.rank - 1] ?? 'bg-muted')}>{row.rank}</span>
        <Avatar name={name} src={picture} className="size-9" />
        <span className="min-w-0 flex-1 truncate font-medium">
          {name}
          {me && <span className="font-normal opacity-70"> (you)</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end leading-tight">
          <span className="font-semibold tabular-nums">{main}</span>
          <span className="text-xs tabular-nums opacity-70">{detail}</span>
        </span>
      </div>
    </li>
  );
}

/** 75 → "1:15"; an hour or more → "1:02:03". */
export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function Spinner() {
  return (
    <p className="text-muted-foreground flex items-center justify-center gap-2 py-6">
      <LoaderCircle className="size-5 animate-spin" /> Loading…
    </p>
  );
}
